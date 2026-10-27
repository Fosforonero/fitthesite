/**
 * GARMIN-01: log a codici e conteggi.
 *
 * Mai token, codici OAuth, state, verifier, ID Garmin, URL o corpi. I valori
 * stringa sono ammessi solo se sono codici minuscoli (lettere e trattino
 * basso, max 64): qualunque altra stringa viene sostituita da "redatto",
 * cosi' un errore di chiamata non diventa una fuga.
 */
type ValoreLog = number | boolean | string | null;

const RE_CODICE = /^[a-z_]{1,64}$/;

export function sanifica(campi: Record<string, ValoreLog>): Record<string, ValoreLog> {
  const out: Record<string, ValoreLog> = {};
  for (const [k, v] of Object.entries(campi)) {
    if (!RE_CODICE.test(k)) continue;
    if (typeof v === "string") out[k] = RE_CODICE.test(v) ? v : "redatto";
    else if (typeof v === "number") out[k] = Number.isFinite(v) ? v : null;
    else out[k] = v;
  }
  return out;
}

export function logGarmin(evento: string, campi: Record<string, ValoreLog> = {}): void {
  const e = RE_CODICE.test(evento) ? evento : "evento_redatto";
  console.info(JSON.stringify({ garmin: e, ...sanifica(campi) }));
}
