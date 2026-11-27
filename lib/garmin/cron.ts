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
 *  - RINNOVO PROGRAMMATO (`/api/cron/garmin-cancellazioni`, una volta al
 *    giorno; il nome del percorso e' rimasto quello di prima per non cambiare
 *    vercel.json): SOLO a `GARMIN_DIRECT_ENABLED=true`, rinnova i refresh
 *    token in scadenza entro `POLITICA.sogliaRinnovoRefreshS` (OAuth2 PKCE 2.0
 *    §3: il refresh scade dopo tre mesi). Senza, dopo 90 giorni senza chiamate
 *    il «Disconnetti» non potrebbe piu' fare il DELETE registration (§6).
 *    28/11/2026 (decisione di Matteo, GARMIN-POLAR.md §8.11.3): questo cron
 *    NON lavora piu' le cancellazioni dell'account. Le fa solo la coda delle
 *    revoche (`/api/cron/garmin-revoche`, ogni ora, anche a flag spento; vedi
 *    lib/garmin/revoche.ts e revoca-subentro.test.ts).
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
import { avvisoGarmin, logGarmin } from "./registro";
import type { DepositoGarmin, DepositoGarminCompleto, StatoCodaRevoche } from "./deposito";
import {
  POLITICA_REVOCHE, accodaCancellazioniInSospeso, chiudiRevocheScadute, nuovoControllo, svuotaRevochePendenti,
  type ContiCancellazioni, type ContiCoda, type DipendenzeRevoca,
} from "./revoche";
import {
  rinnovaGarminInScadenza, type ContiRinnovoProgrammato, type DipendenzeServizio, type ScadenzaCron,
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
  // Revisione I2 (27/11): UNA scadenza per tutta la richiesta, presa per prima cosa.
  const adessoMs = d.adessoMs ?? (() => performance.now());
  const scadenza: ScadenzaCron = { adessoMs, fineMs: adessoMs() + POLITICA.budgetCronMs };
  const env = d.env ?? process.env;
  if (!cronAutorizzato(req, env)) return json(401, { error: "unauthorized" });
  const cfg = readGarminConfig({ ...env, GARMIN_DIRECT_ENABLED: "true" });
  if (!cfg.enabled || !cfg.completa) return json(503, { error: "garmin_configurazione_incompleta" });
  // 28/11/2026: niente piu' cancellazioni qui (le fa la coda oraria). A flag
  // spento nessun database e nessuna chiamata a Garmin.
  if (!readGarminConfig(env).enabled) return json(200, { rinnovi: "spento" });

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
  let rinnovi: ContiRinnovoProgrammato | "errore_interno";
  try {
    rinnovi = await rinnovaGarminInScadenza(servizio, { scadenza });
  } catch {
    logGarmin("rinnovo_programmato", { esito: "errore_interno" });
    rinnovi = "errore_interno";
  }
  return json(200, { rinnovi });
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
  /** Attesa della lease occupata (revisione M2). In produzione `setTimeout`; nei test l'orologio finto. */
  attendi?: (ms: number) => Promise<void>;
};

/**
 * GET /api/cron/garmin-revoche (ogni ora). Dal 28/11/2026 e' l'UNICO cron che
 * lavora le cancellazioni dell'account (il giornaliero `garmin-cancellazioni`
 * fa solo il rinnovo programmato). NON dipende da GARMIN_DIRECT_ENABLED: le
 * revoche vanno fatte anche a collegamento spento.
 * Fasi, dentro un budget unico di `POLITICA.budgetCronMs`, ciascuna protetta
 * (revisione M1, 27/11 sera: un errore in una fase non ferma le altre):
 *  1. SEMPRE, anche senza credenziali: righe scadute cancellate, avviso
 *     `revoche_garmin_esaurite` (se la pulizia fallisce: avviso
 *     `revoche_garmin_pulizia_fallita`); poi le revoche perse nella cascata
 *     non ancora segnalate, avviso `revoche_garmin_perse_in_cascata`;
 *  2. senza credenziali ci si ferma qui: nessuna chiamata, 503 con il
 *     conteggio dedicato `senza_credenziali` (avviso
 *     `revoche_garmin_senza_credenziali`);
 *  3. richieste di cancellazione dal sito non ancora passate dalla route:
 *     passaggio alla coda e primo tentativo;
 *  4. coda: le righe dovute, con backoff;
 *  5. stato della coda (solo numeri).
 * Risposta e log: solo conteggi. `allarme` c'e' solo se qualcosa e' scaduto.
 * Una fase in errore: 500 con `fasi_in_errore` e i conteggi delle altre.
 */
export async function gestisciCronRevoche(req: Request, d: DipendenzeCronRevoche): Promise<Response> {
  const adessoMs = d.adessoMs ?? (() => performance.now());
  const scadenza: ScadenzaCron = { adessoMs, fineMs: adessoMs() + POLITICA.budgetCronMs };
  const env = d.env ?? process.env;
  if (!cronAutorizzato(req, env)) return json(401, { error: "unauthorized" });
  const cfg = readGarminConfig({ ...env, GARMIN_DIRECT_ENABLED: "true" });
  const credenziali = cfg.enabled && cfg.completa ? cfg : null;

  // Revisione M1 (27/11 sera): il database serve anche senza le credenziali
  // di Garmin (pulizia e conteggi). Solo le credenziali di Supabase.
  let deposito: DepositoGarminCompleto;
  try {
    deposito = d.creaDeposito ? d.creaDeposito() : new DepositoSql(esecutoreSupabase(d.creaAdmin() as ClientRpc));
  } catch {
    logGarmin("cron_revoche", { esito: "database_non_configurato" });
    return json(503, { error: "garmin_configurazione_incompleta" });
  }
  const ora = d.ora ?? (() => new Date());
  const corpo: Record<string, unknown> = {};
  const fasiInErrore: string[] = [];

  // Fase 1, SEMPRE e protetta (revisione M1): righe scadute cancellate
  // (token cifrati e ID Garmin) e avviso. Non dipende dalle credenziali ne'
  // dalle altre fasi.
  try {
    const esaurite = await chiudiRevocheScadute({ deposito, ora });
    corpo.pulizia = { esaurite };
    if (esaurite > 0) corpo.allarme = "revoche_esaurite";
  } catch {
    fasiInErrore.push("pulizia");
    corpo.pulizia = "errore_interno";
    // Revisione R2 m4 (28/11): se la pulizia fallisce le righe scadute (token
    // cifrati e ID Garmin) restano oltre la scadenza (e oltre i 7 giorni dichiarati): avviso filtrabile.
    avvisoGarmin("revoche_garmin_pulizia_fallita");
  }

  // Revisione R2 m4 (28/11): revoche perse nella cascata (account cancellato
  // prima del passaggio alla coda) non ancora segnalate: un avviso per
  // perdita. Anche senza credenziali; protetta come le altre fasi.
  try {
    const nuove = await deposito.revochePerseDaSegnalare(ora());
    if (nuove > 0) {
      corpo.perse_in_cascata = nuove;
      avvisoGarmin("revoche_garmin_perse_in_cascata", { nuove });
    }
  } catch {
    fasiInErrore.push("perse_in_cascata");
  }

  if (!credenziali) {
    // Revisione I1: senza credenziali nessuna chiamata a Garmin. Le righe
    // restano fino alla loro scadenza (la fase 1 le chiude); le richieste dal
    // sito restano `scollegamento_incerto` coi token fino alla cascata. Si
    // contano a parte, con un avviso.
    const senza: Record<string, number | "errore_interno"> = {};
    try {
      senza.righe_in_coda = (await deposito.revocheStato(ora())).pendenti;
    } catch {
      senza.righe_in_coda = "errore_interno";
    }
    try {
      senza.cancellazioni_in_sospeso = (await deposito.cancellazioniDaRevocare(POLITICA_REVOCHE.cancellazioniPerCron)).length;
    } catch {
      senza.cancellazioni_in_sospeso = "errore_interno";
    }
    const n = Object.values(senza).reduce<number>((a, v) => a + (typeof v === "number" ? v : 0), 0);
    if (n > 0) avvisoGarmin("revoche_garmin_senza_credenziali", senza);
    logGarmin("cron_revoche", { esito: "senza_credenziali", ...senza, fasi_in_errore: fasiInErrore.join(",") });
    return json(503, { error: "garmin_configurazione_incompleta", ...corpo, senza_credenziali: senza });
  }

  const servizio: DipendenzeRevoca = {
    config: credenziali, deposito, trasporto: d.trasporto ?? trasportoReale, ora,
    casuale: casuale43, uuid: () => crypto.randomUUID(), attendi: d.attendi,
  };
  const cc = nuovoControllo(scadenza);
  // Fasi 2 e 3, ciascuna protetta: un errore nell'una non ferma l'altra.
  let cancellazioni: ContiCancellazioni | null = null;
  try {
    cancellazioni = await accodaCancellazioniInSospeso(servizio, cc);
    corpo.cancellazioni = cancellazioni;
  } catch {
    fasiInErrore.push("cancellazioni");
  }
  let coda: ContiCoda | null = null;
  try {
    coda = await svuotaRevochePendenti(servizio, cc);
    corpo.coda = coda;
  } catch {
    fasiInErrore.push("coda");
  }
  let stato: StatoCodaRevoche | "errore_interno";
  try {
    stato = await deposito.revocheStato(ora());
  } catch {
    stato = "errore_interno";
  }
  corpo.interruzione = cc.interruzione;
  corpo.stato = stato;
  logGarmin("cron_revoche", {
    esito: fasiInErrore.length ? "errore_interno" : "ok", interruzione: cc.interruzione,
    fasi_in_errore: fasiInErrore.join(","),
    ...(cancellazioni ? prefissa("canc", cancellazioni) : {}), ...(coda ? prefissa("coda", coda) : {}),
  });
  if (fasiInErrore.length) return json(500, { error: "errore_interno", fasi_in_errore: fasiInErrore, ...corpo });
  return json(200, corpo);
}

function prefissa(p: string, o: Record<string, number>): Record<string, number> {
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [`${p}_${k}`, v]));
}
