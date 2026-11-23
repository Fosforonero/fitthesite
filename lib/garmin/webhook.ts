/**
 * Cancello di produzione dei webhook Garmin (Health/Activity push ed eventi
 * d'account).
 *
 * GARMIN-01: a flag spento `garmin_non_disponibile`.
 * GARMIN-02: a flag acceso la richiesta passa dal nucleo di ricezione, ma con
 * il verificatore di produzione, che oggi e' `NESSUN_VERIFICATORE`: rifiuta
 * con 503 `ingestione_non_attiva` PRIMA di leggere il corpo. Nessun flag o
 * variabile d'ambiente lo cambia (vedi ingestione/verificatore.ts).
 *
 * 193 (23/11/2026): il deposito dell'ingestione E' cablato (service_role,
 * funzioni `garmin_ing_*`), ma la fabbrica viene chiamata dal nucleo SOLO
 * dopo una verifica del mittente riuscita. Con `NESSUN_VERIFICATORE` il
 * client del database non viene nemmeno creato: lo provano
 * `webhook-cablaggio.test.ts` (fabbrica mai chiamata, corpo non letto) e
 * `confini.test.ts`. Il cancello resta uno solo e sta nel codice: il giorno
 * in cui Garmin confermera' un meccanismo di autenticita', si sostituisce
 * `verificatoreDiProduzione()` con i suoi test e la ricezione si accende.
 *
 * Il corpo NON viene letto prima della verifica: niente dati salute in
 * memoria, nei log o negli errori.
 */
import { readGarminConfig } from "./config";
import { esecutoreSupabase } from "./deposito";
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

/** Deposito SQL dell'ingestione sul client service_role passato dalla route. */
export function depositoIngestioneProduzione(creaAdmin: () => unknown): DepositoIngestione {
  return new DepositoIngestioneSql(esecutoreSupabase(creaAdmin() as ClientRpc));
}

/**
 * Dipendenze di produzione del nucleo. Il verificatore NON e' un parametro:
 * e' sempre `verificatoreDiProduzione()`.
 */
export function dipendenzeRicezioneProduzione(creaAdmin: () => unknown): DipendenzeRicezione {
  return {
    verificatore: verificatoreDiProduzione(),
    deposito: () => depositoIngestioneProduzione(creaAdmin),
    ora: () => new Date(),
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
  return riceviNotifica(tipo, req, dipendenzeRicezioneProduzione(creaAdmin));
}
