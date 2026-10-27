/**
 * Cancello di produzione dei webhook Garmin (Health/Activity push).
 *
 * GARMIN-01: a flag spento `garmin_non_disponibile`.
 * GARMIN-02: a flag acceso la richiesta passa dal nucleo di ricezione, ma con
 * il verificatore di produzione, che oggi e' `NESSUN_VERIFICATORE`: rifiuta
 * con 503 `ingestione_non_attiva` PRIMA di leggere il corpo. Nessun flag o
 * variabile d'ambiente lo cambia (vedi ingestione/verificatore.ts).
 *
 * Doppio cancello voluto: anche il deposito dell'ingestione NON e' cablato in
 * produzione. Il giorno in cui Garmin confermera' un meccanismo di
 * autenticita', verificatore e deposito si aggiungono insieme, con i test.
 *
 * Il corpo NON viene letto: niente dati salute in memoria, nei log o negli
 * errori.
 */
import { readGarminConfig } from "./config";
import { rispostaErrore } from "./http";
import { riceviNotifica, type DipendenzeRicezione } from "./ingestione/ricezione";
import { verificatoreDiProduzione } from "./ingestione/verificatore";
import { logGarmin } from "./registro";

export type TipoWebhookPubblico = "dailies" | "sleeps" | "activities";

function dipendenzeRicezioneProduzione(): DipendenzeRicezione {
  return {
    verificatore: verificatoreDiProduzione(),
    deposito: () => {
      throw new Error("deposito_ingestione_non_cablato");
    },
    ora: () => new Date(),
  };
}

export async function verificaRicezioneGarmin(tipo: TipoWebhookPubblico, req?: Request): Promise<Response> {
  const cfg = readGarminConfig();
  if (!cfg.enabled) {
    logGarmin("webhook_rifiutato", { tipo, motivo: "garmin_non_disponibile" });
    return rispostaErrore("garmin_non_disponibile");
  }
  if (!req) {
    logGarmin("webhook_rifiutato", { tipo, motivo: "ingestione_non_attiva" });
    return rispostaErrore("ingestione_non_attiva");
  }
  return riceviNotifica(tipo, req, dipendenzeRicezioneProduzione());
}
