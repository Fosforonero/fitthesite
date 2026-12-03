/**
 * Polar AccessLink: costanti del contratto APP/backend (v1, vedi
 * POLAR-RICHIESTA-CONTRATTO-BACKEND-27OTT.md).
 *
 * Gli URL di Polar vengono dal kit ufficiale polarofficial/accesslink-example-python
 * (MIT, commit 1bc8b890ce3d86dc9310939323dbef156cff5617): vedi
 * docs/third-party/polar-accesslink-example-python.LICENSE.txt.
 */
export const CONTRACT_VERSION = 1;
export const HEADER_CONTRATTO = "x-fitmesh-polar-contract";

/** Polar AccessLink v3 (kit ufficiale: accesslink.py). */
export const POLAR_AUTHORIZATION_URL = "https://flow.polar.com/oauth2/authorization";
export const POLAR_ACCESS_TOKEN_URL = "https://polarremote.com/v2/oauth2/token";
export const POLAR_ACCESSLINK_URL = "https://www.polaraccesslink.com/v3";
export const POLAR_SCOPE = "accesslink.read_all";

/**
 * Redirect registrato nel pannello Polar (E1, operazione esterna): la callback
 * BACKEND del contratto 6.4. Fisso: nessun parametro della richiesta lo cambia.
 */
export const POLAR_REDIRECT_URI =
  "https://www.fitmesh.fit/api/v1/oauth/polar/callback";

/** Schema FISSO verso cui la pagina di callback rimanda l'app. */
export const SCHEMA_RITORNO_APP = "fitmeshsync://polar/callback";

/** Vita della transazione di collegamento (Polar: codice valido 10 minuti). */
export const SCADENZA_TRANSAZIONE_MS = 10 * 60 * 1000;

/** Scollegamento in corso oltre questo limite = incerto. */
export const LIMITE_SCOLLEGAMENTO_MS = 60 * 1000;

/** Finestra massima per richiesta di lettura. */
export const FINESTRA_MASSIMA_GIORNI = 28;

export const STATI_CONNESSIONE = [
  "non_disponibile",
  "non_collegato",
  "in_corso",
  "collegato",
  "permessi_parziali",
  "scaduto",
  "scollegamento_in_corso",
  "scollegamento_incerto",
  "revocato",
] as const;
export type StatoConnessione = (typeof STATI_CONNESSIONE)[number];

/** state e ritorno: 32 byte in base64url senza padding = 43 caratteri. */
export const FORMA_TOKEN_OPACO = /^[A-Za-z0-9_-]{43}$/;

/**
 * Stati in cui un account Polar e' "attivo" per un proprietario: lo STESSO
 * elenco del predicato dell'indice unico parziale polar_connessioni_account_attivo
 * (migration 20261110130000). Revisione R12: il controllo applicativo usa
 * questo elenco, cosi' il planner puo' usare l'indice.
 */
export const STATI_ACCOUNT_ATTIVO = [
  "collegato",
  "permessi_parziali",
  "scaduto",
  "scollegamento_in_corso",
  "scollegamento_incerto",
] as const satisfies readonly StatoConnessione[];
