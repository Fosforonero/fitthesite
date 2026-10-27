/**
 * GARMIN-01: cancello dei webhook Garmin (Health/Activity push).
 *
 * L'Incremento B (ricezione durevole, idempotenza, payload) NON e'
 * implementato e le fonti lette non documentano alcuna firma del mittente
 * (l'header `garmin-client-id` e' pubblico e non autentica nulla). Quindi la
 * verifica, oggi, rifiuta sempre: a flag spento `garmin_non_disponibile`, a
 * flag acceso `ingestione_non_attiva`. Entrambi 503, cosi' Garmin ritenta
 * invece di consegnare dati che verrebbero accettati e persi.
 *
 * Il corpo NON viene letto: niente dati salute in memoria, nei log o negli
 * errori.
 */
import { readGarminConfig } from "./config";
import { rispostaErrore } from "./http";
import { logGarmin } from "./registro";

export function verificaRicezioneGarmin(tipo: "dailies" | "sleeps" | "activities"): Response {
  const cfg = readGarminConfig();
  const codice = cfg.enabled ? "ingestione_non_attiva" : "garmin_non_disponibile";
  logGarmin("webhook_rifiutato", { tipo, motivo: codice });
  return rispostaErrore(codice);
}
