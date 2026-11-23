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
 *
 * Autorizzazione: `Authorization: Bearer <CRON_SECRET>` (come Vercel Cron),
 * confronto a tempo costante. Senza CRON_SECRET: 401, nient'altro.
 * Ogni controllo avviene PRIMA di creare il client del database.
 *
 * Log e risposte: solo conteggi e codici. Mai token, ID Garmin o corpi.
 */
import crypto from "node:crypto";

import { readGarminConfig } from "./config";
import { casuale43 } from "./cripto";
import { DepositoSql, esecutoreSupabase } from "./deposito";
import { depositoIngestioneProduzione } from "./webhook";
import type { DepositoIngestione } from "./ingestione/deposito-ingestione";
import { eseguiTurno, pulisciIngestione, type ContiTurno } from "./ingestione/worker";
import { logGarmin } from "./registro";
import { revocaGarminPerCancellazioniInSospeso, type DipendenzeServizio } from "./servizio";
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
};

export async function gestisciCronCancellazioni(req: Request, d: DipendenzeCronCancellazioni): Promise<Response> {
  const env = d.env ?? process.env;
  if (!cronAutorizzato(req, env)) return json(401, { error: "unauthorized" });
  // Indipendente dal flag: si leggono le sole credenziali.
  const cfg = readGarminConfig({ ...env, GARMIN_DIRECT_ENABLED: "true" });
  if (!cfg.enabled || !cfg.completa) return json(503, { error: "garmin_configurazione_incompleta" });

  let servizio: DipendenzeServizio;
  try {
    servizio = {
      config: cfg,
      deposito: new DepositoSql(esecutoreSupabase(d.creaAdmin() as ClientRpc)),
      trasporto: d.trasporto ?? trasportoReale,
      ora: d.ora ?? (() => new Date()),
      casuale: casuale43,
      uuid: () => crypto.randomUUID(),
    };
  } catch {
    return json(503, { error: "garmin_configurazione_incompleta" });
  }
  try {
    const conti = await revocaGarminPerCancellazioniInSospeso(servizio);
    return json(200, { ...conti });
  } catch {
    logGarmin("cron_cancellazioni", { esito: "errore_interno" });
    return json(500, { error: "errore_interno" });
  }
}

/** Fabbrica di produzione del deposito dell'ingestione per la route cron. */
export function depositoCronIngestione(creaAdmin: () => unknown): () => DepositoIngestione {
  return () => depositoIngestioneProduzione(creaAdmin);
}
