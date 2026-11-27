/**
 * 193 (23/11/2026): i due lavori pianificati del collegamento diretto Garmin.
 *
 *  - INGESTIONE (`/api/cron/garmin-ingestione`): turni del worker a lease
 *    (retry con ritardi crescenti, voci esaurite dopo `maxTentativi`,
 *    deduplica e regole di versione nel database) e poi la pulizia secondo
 *    `POLITICA_CONSERVAZIONE`. Gira solo con `GARMIN_DIRECT_ENABLED=true`.
 *    Finche' la ricezione pubblica e' spenta (`GARMIN_INGESTIONE_ENABLED`
 *    assente) o il verificatore di rete Garmin rifiuta il mittente, la coda
 *    e' vuota e il turno prende zero voci.
 *  - CANCELLAZIONI (`/api/cron/garmin-cancellazioni`): revoca la registrazione
 *    Garmin degli utenti che hanno chiesto la cancellazione dell'account
 *    PRIMA che `gdpr_process_deletions` cancelli auth.users (la cascata
 *    cancellerebbe i token e la revoca remota non sarebbe piu' possibile).
 *    Come per Polar NON dipende dal flag: le revoche vanno fatte anche dopo
 *    che il collegamento e' stato spento. Servono solo le credenziali.
 *    27/11/2026: DOPO le revoche, e SOLO a `GARMIN_DIRECT_ENABLED=true`, il
 *    rinnovo PROGRAMMATO dei refresh token in scadenza entro
 *    `POLITICA.sogliaRinnovoRefreshS` (OAuth2 PKCE 2.0 §3: il refresh scade
 *    dopo tre mesi). Senza, dopo 90 giorni senza chiamate il «Disconnetti» non
 *    potrebbe piu' fare il DELETE registration (§6). Stesso cron giornaliero:
 *    nessun cron nuovo in vercel.json.
 *
 * Autorizzazione: `Authorization: Bearer <CRON_SECRET>` (come Vercel Cron),
 * confronto a tempo costante. Senza CRON_SECRET: 401, nient'altro.
 * Ogni controllo avviene PRIMA di creare il client del database.
 *
 * Log e risposte: solo conteggi e codici. Mai token, ID Garmin o corpi.
 */
import crypto from "node:crypto";

import { POLITICA, readGarminConfig } from "./config";
import { casuale43 } from "./cripto";
import { DepositoSql, esecutoreSupabase } from "./deposito";
import { depositoIngestioneProduzione } from "./webhook";
import type { DepositoIngestione } from "./ingestione/deposito-ingestione";
import { eseguiTurno, pulisciIngestione, type ContiTurno } from "./ingestione/worker";
import { logGarmin } from "./registro";
import type { DepositoGarmin, DepositoGarminCompleto, StatoCodaRevoche } from "./deposito";
import {
  accodaCancellazioniInSospeso, nuovoControllo, svuotaRevochePendenti, type DipendenzeRevoca,
} from "./revoche";
import {
  revocaGarminPerCancellazioniInSospeso, rinnovaGarminInScadenza, type ContiRinnovoProgrammato, type DipendenzeServizio,
  type ScadenzaCron,
} from "./servizio";
import { trasportoReale, type TrasportoGarmin } from "./trasporto";

type Env = Record<string, string | undefined>;
type ClientRpc = Parameters<typeof esecutoreSupabase>[0];

/** Tetto di turni per invocazione: resta sotto maxDuration della route. */
export const TURNI_MAX_PER_CRON = 8;

function json(status: number, corpo: Record<string, unknown>): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

export function cronAutorizzato(req: Request, env: Env = process.env): boolean {
  const segreto = env.CRON_SECRET;
  if (!segreto) return false;
  const atteso = Buffer.from(`Bearer ${segreto}`);
  const ricevuto = Buffer.from(req.headers.get("authorization") ?? "");
  // timingSafeEqual vuole lunghezze uguali: si confronta comunque un valore
  // della stessa lunghezza per non rivelarla con un'uscita anticipata.
  if (ricevuto.length !== atteso.length) {
    crypto.timingSafeEqual(atteso, atteso);
    return false;
  }
  return crypto.timingSafeEqual(ricevuto, atteso);
}

export type DipendenzeCronIngestione = {
  env?: Env;
  deposito: () => DepositoIngestione;
  ora?: () => Date;
  uuid?: () => string;
};

export async function gestisciCronIngestione(req: Request, d: DipendenzeCronIngestione): Promise<Response> {
  const env = d.env ?? process.env;
  if (!cronAutorizzato(req, env)) return json(401, { error: "unauthorized" });
  if (!readGarminConfig(env).enabled) return json(503, { error: "garmin_non_disponibile" });

  let deposito: DepositoIngestione;
  try {
    deposito = d.deposito();
  } catch {
    logGarmin("cron_ingestione", { esito: "configurazione_incompleta" });
    return json(503, { error: "garmin_configurazione_incompleta" });
  }
  const dip = { deposito, ora: d.ora ?? (() => new Date()), uuid: d.uuid ?? (() => crypto.randomUUID()) };
  const totale = { turni: 0, prese: 0, esaurite: 0, applicate: 0, elaborate: 0, scartate: 0,
    rinviate: 0, lease_perse: 0, errori: 0 };
  try {
    for (let i = 0; i < TURNI_MAX_PER_CRON; i += 1) {
      const t: ContiTurno = await eseguiTurno(dip);
      totale.turni += 1;
      for (const k of ["prese", "esaurite", "applicate", "elaborate", "scartate", "rinviate", "lease_perse", "errori"] as const) {
        totale[k] += t[k];
      }
      if (t.prese === 0) break;
    }
    const pulizia = await pulisciIngestione(dip);
    logGarmin("cron_ingestione", { esito: "ok", ...totale });
    return json(200, { ...totale, pulizia });
  } catch {
    logGarmin("cron_ingestione", { esito: "errore_interno", ...totale });
    return json(500, { error: "errore_interno" });
  }
}

export type DipendenzeCronCancellazioni = {
  env?: Env;
  creaAdmin: () => unknown;
  trasporto?: TrasportoGarmin;
  ora?: () => Date;
  /**
   * Orologio del budget in millisecondi. In produzione `performance.now()`
   * (monotono: non salta se l'ora di sistema cambia); nei test un orologio finto.
   */
  adessoMs?: () => number;
  /** Solo test, MAI in produzione (la route non lo passa): deposito al posto di quello SQL. */
  creaDeposito?: () => DepositoGarmin;
};

export async function gestisciCronCancellazioni(req: Request, d: DipendenzeCronCancellazioni): Promise<Response> {
  // Revisione I2 (27/11): UNA scadenza per tutta la richiesta, presa per prima
  // cosa. Cancellazioni e rinnovi la consumano in quest'ordine.
  const adessoMs = d.adessoMs ?? (() => performance.now());
  const scadenza: ScadenzaCron = { adessoMs, fineMs: adessoMs() + POLITICA.budgetCronMs };
  const env = d.env ?? process.env;
  if (!cronAutorizzato(req, env)) return json(401, { error: "unauthorized" });
  // Indipendente dal flag: si leggono le sole credenziali.
  const cfg = readGarminConfig({ ...env, GARMIN_DIRECT_ENABLED: "true" });
  if (!cfg.enabled || !cfg.completa) return json(503, { error: "garmin_configurazione_incompleta" });

  let servizio: DipendenzeServizio;
  try {
    servizio = {
      config: cfg,
      deposito: d.creaDeposito ? d.creaDeposito() : new DepositoSql(esecutoreSupabase(d.creaAdmin() as ClientRpc)),
      trasporto: d.trasporto ?? trasportoReale,
      ora: d.ora ?? (() => new Date()),
      casuale: casuale43,
      uuid: () => crypto.randomUUID(),
    };
  } catch {
    return json(503, { error: "garmin_configurazione_incompleta" });
  }
  let conti: Awaited<ReturnType<typeof revocaGarminPerCancellazioniInSospeso>>;
  try {
    conti = await revocaGarminPerCancellazioniInSospeso(servizio, undefined, scadenza);
  } catch {
    logGarmin("cron_cancellazioni", { esito: "errore_interno" });
    return json(500, { error: "errore_interno" });
  }
  // Rinnovo programmato: solo a collegamento acceso. A flag spento nessuna
  // lettura dell'elenco e nessuna chiamata a Garmin.
  let rinnovi: ContiRinnovoProgrammato | "spento" | "errore_interno" = "spento";
  if (readGarminConfig(env).enabled) {
    try {
      rinnovi = await rinnovaGarminInScadenza(servizio, { scadenza });
    } catch {
      logGarmin("rinnovo_programmato", { esito: "errore_interno" });
      rinnovi = "errore_interno";
    }
  }
  return json(200, { ...conti, rinnovi });
}

/** Fabbrica di produzione del deposito dell'ingestione per la route cron. */
export function depositoCronIngestione(creaAdmin: () => unknown): () => DepositoIngestione {
  return () => depositoIngestioneProduzione(creaAdmin);
}

// ── 27/11/2026: cron ORARIO delle revoche alla cancellazione dell'account ───

export type DipendenzeCronRevoche = {
  env?: Env;
  creaAdmin: () => unknown;
  trasporto?: TrasportoGarmin;
  ora?: () => Date;
  /** Orologio del budget (ms). In produzione `performance.now()`. */
  adessoMs?: () => number;
  /** Solo test, MAI in produzione (la route non lo passa). */
  creaDeposito?: () => DepositoGarminCompleto;
};

/**
 * GET /api/cron/garmin-revoche (ogni ora, separato dal giornaliero
 * `garmin-cancellazioni`). Come le cancellazioni NON dipende da
 * GARMIN_DIRECT_ENABLED: le revoche vanno fatte anche a collegamento spento.
 * Passi, dentro un budget unico di `POLITICA.budgetCronMs`:
 *  1. richieste di cancellazione dal sito non ancora passate dalla route:
 *     passaggio alla coda e primo tentativo;
 *  2. coda: scadute chiuse (avviso `revoche_garmin_esaurite`), poi le righe
 *     dovute, con backoff;
 *  3. stato della coda (solo numeri).
 * Risposta e log: solo conteggi. `allarme` c'e' solo se qualcosa e' scaduto.
 */
export async function gestisciCronRevoche(req: Request, d: DipendenzeCronRevoche): Promise<Response> {
  const adessoMs = d.adessoMs ?? (() => performance.now());
  const scadenza: ScadenzaCron = { adessoMs, fineMs: adessoMs() + POLITICA.budgetCronMs };
  const env = d.env ?? process.env;
  if (!cronAutorizzato(req, env)) return json(401, { error: "unauthorized" });
  const cfg = readGarminConfig({ ...env, GARMIN_DIRECT_ENABLED: "true" });
  if (!cfg.enabled || !cfg.completa) return json(503, { error: "garmin_configurazione_incompleta" });

  let servizio: DipendenzeRevoca;
  try {
    servizio = {
      config: cfg,
      deposito: d.creaDeposito ? d.creaDeposito() : new DepositoSql(esecutoreSupabase(d.creaAdmin() as ClientRpc)),
      trasporto: d.trasporto ?? trasportoReale,
      ora: d.ora ?? (() => new Date()),
      casuale: casuale43,
      uuid: () => crypto.randomUUID(),
    };
  } catch {
    return json(503, { error: "garmin_configurazione_incompleta" });
  }
  const cc = nuovoControllo(scadenza);
  try {
    const cancellazioni = await accodaCancellazioniInSospeso(servizio, cc);
    const coda = await svuotaRevochePendenti(servizio, cc);
    let stato: StatoCodaRevoche | "errore_interno";
    try {
      stato = await servizio.deposito.revocheStato(servizio.ora());
    } catch {
      stato = "errore_interno";
    }
    const corpo: Record<string, unknown> = { cancellazioni, coda, interruzione: cc.interruzione, stato };
    if (coda.esaurite > 0) corpo.allarme = "revoche_esaurite";
    logGarmin("cron_revoche", {
      esito: "ok", interruzione: cc.interruzione, ...prefissa("canc", cancellazioni), ...prefissa("coda", coda),
    });
    return json(200, corpo);
  } catch {
    logGarmin("cron_revoche", { esito: "errore_interno", interruzione: cc.interruzione });
    return json(500, { error: "errore_interno" });
  }
}

function prefissa(p: string, o: Record<string, number>): Record<string, number> {
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [`${p}_${k}`, v]));
}
