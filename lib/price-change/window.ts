/**
 * Quando l'avviso sul cambio prezzi smette di comparire: le 00:00 del
 * 15 gennaio 2027 ora di Roma (CET, UTC+1), cioe' il momento in cui i nuovi
 * importi entrano in vigore. Modulo senza dipendenze: lo importa anche il
 * componente client, che cosi' non si porta dietro i testi delle 15 lingue.
 */
export const PRICE_CHANGE_AT = "2027-01-15T00:00:00+01:00";
export const PRICE_CHANGE_AT_MS = Date.parse(PRICE_CHANGE_AT);

export function isPriceChangeNoticeActive(nowMs: number = Date.now()): boolean {
  return nowMs < PRICE_CHANGE_AT_MS;
}
