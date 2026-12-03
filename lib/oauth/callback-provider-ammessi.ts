/**
 * Provider per cui la pagina di ripiego `/oauth/<provider>/callback` inoltra
 * un `code` OAuth allo schema dell'app (`fitmeshsync://<provider>?code=...`).
 *
 * Polar NON c'e' (11/11/2026): il vecchio exchange e' ritirato (410) e il
 * backend nuovo riceve il ritorno su `/api/v1/oauth/polar/callback`, dove il
 * codice resta cifrato sul server. Inoltrare un code Polar a uno schema custom,
 * che su Android qualunque app puo' registrare, non serve a nessun flusso e
 * lo esporrebbe (revisione Polar del 10/11, R1 punto b). La 191 non avvia mai
 * Polar (riga «in arrivo»), la 192 usa il backend nuovo.
 */
export const PROVIDER_CALLBACK_AMMESSI: ReadonlySet<string> = new Set([
  "fitbit",
  "withings",
  "oura",
]);
