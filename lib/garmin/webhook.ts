/**
 * Cancello di produzione dei webhook Garmin (Health/Activity push ed eventi
 * d'account).
 *
 * GARMIN-01: a flag spento `garmin_non_disponibile`.
 * GARMIN-02 (27/10): a flag acceso la richiesta passava dal nucleo con
 * `NESSUN_VERIFICATORE` (503 prima di leggere il corpo) e senza deposito.
 *
 * 193 (23/11/2026):
 *   - il deposito dell'ingestione E' cablato (service_role, funzioni
 *     `garmin_ing_*`), ma la fabbrica viene chiamata dal nucleo SOLO dopo una
 *     verifica del mittente riuscita: un mittente rifiutato non crea nemmeno
 *     il client del database (webhook-cablaggio.test.ts);
 *   - il verificatore di produzione e' quello per rete di provenienza
 *     pubblicata da Garmin nelle specifiche 2.1 (ingestione/verificatore.ts),
 *     con il client ID della configurazione;
 *   - ordine dei cancelli, tutti PRIMA di leggere il corpo:
 *     GARMIN_DIRECT_ENABLED -> GARMIN_INGESTIONE_ENABLED -> credenziali
 *     complete -> verificatore. Il secondo interruttore e' separato per
 *     collaudare il collegamento senza ricevere dati.
 *
 * 194 (3/12/2026 notte, decisione 2 di Matteo): `GARMIN_INGESTIONE_ENABLED`
 * ferma SOLO i webhook dei dati salute (dailies, sleeps, activities: 503
 * `ingestione_non_attiva` prima del corpo). Gli eventi d'account
 * (deregistrations, userPermissionsChange) non portano dati salute
 * (ingestione/normalizza.ts `normalizzaVoce`) e restano attivi con gli altri
 * cancelli: durante il collaudo con i dati spenti una revoca o un permesso
 * tolto in Garmin Connect arriva comunque. Elenco chiuso: un tipo nuovo e'
 * fermato finche' non lo si aggiunge qui.
 *
 * Il corpo NON viene letto prima della verifica: niente dati salute in
 * memoria, nei log o negli errori.
 */
import { readGarminConfig, ricezioneGarminAbilitata } from "./config";
import { DepositoSql, esecutoreSupabase } from "./deposito";
import { rispostaErrore } from "./http";
import { DepositoIngestioneSql, type DepositoIngestione } from "./ingestione/deposito-ingestione";
import { riceviNotifica, type DipendenzeRicezione } from "./ingestione/ricezione";
import { verificatoreDiProduzione } from "./ingestione/verificatore";
import { logGarmin } from "./registro";

export type TipoWebhookPubblico =
  | "dailies"
  | "sleeps"
  | "activities"
  | "deregistrations"
  | "userPermissionsChange";

type ClientRpc = Parameters<typeof esecutoreSupabase>[0];

/** 194: i soli webhook che restano attivi a ricezione spenta (nessun dato salute). */
export const EVENTI_ACCOUNT_GARMIN: ReadonlySet<TipoWebhookPubblico> = new Set<TipoWebhookPubblico>([
  "deregistrations",
  "userPermissionsChange",
]);

/** Deposito SQL dell'ingestione sul client service_role passato dalla route. */
export function depositoIngestioneProduzione(creaAdmin: () => unknown): DepositoIngestione {
  return new DepositoIngestioneSql(esecutoreSupabase(creaAdmin() as ClientRpc));
}

/**
 * Dipendenze di produzione del nucleo. Il verificatore NON e' un parametro:
 * e' sempre `verificatoreDiProduzione(clientId)`.
 */
export function dipendenzeRicezioneProduzione(creaAdmin: () => unknown, clientId: string | null): DipendenzeRicezione {
  // Un solo client per richiesta, creato al primo uso (dopo la verifica del mittente).
  let admin: unknown;
  const unico = () => (admin ??= creaAdmin());
  return {
    verificatore: verificatoreDiProduzione(clientId),
    deposito: () => depositoIngestioneProduzione(unico),
    ora: () => new Date(),
    // 27/11/2026: una deregistrazione chiude le revoche pendenti di quell'utente Garmin.
    chiudiRevoche: (ids, ora) => new DepositoSql(esecutoreSupabase(unico() as ClientRpc)).revocheDeregistrate(ids, ora),
  };
}

export async function verificaRicezioneGarmin(
  tipo: TipoWebhookPubblico,
  req: Request | undefined,
  creaAdmin: () => unknown,
): Promise<Response> {
  const cfg = readGarminConfig();
  if (!cfg.enabled) {
    logGarmin("webhook_rifiutato", { tipo: tipo.toLowerCase(), motivo: "garmin_non_disponibile" });
    return rispostaErrore("garmin_non_disponibile");
  }
  if (!req) {
    logGarmin("webhook_rifiutato", { tipo: tipo.toLowerCase(), motivo: "ingestione_non_attiva" });
    return rispostaErrore("ingestione_non_attiva");
  }
  if (!EVENTI_ACCOUNT_GARMIN.has(tipo) && !ricezioneGarminAbilitata()) {
    logGarmin("webhook_rifiutato", { tipo: tipo.toLowerCase(), motivo: "ingestione_non_attiva" });
    return rispostaErrore("ingestione_non_attiva");
  }
  if (!cfg.completa) {
    logGarmin("webhook_rifiutato", { tipo: tipo.toLowerCase(), motivo: "garmin_configurazione_incompleta" });
    return rispostaErrore("garmin_configurazione_incompleta");
  }
  return riceviNotifica(tipo, req, dipendenzeRicezioneProduzione(creaAdmin, cfg.clientId));
}
