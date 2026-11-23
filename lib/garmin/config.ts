/**
 * GARMIN-01: configurazione e costanti del collegamento diretto Garmin.
 *
 * Fonti (riservate, citate per sezione): OAuth2 PKCE 2.0 §1-§9.
 *
 * Il flag `GARMIN_DIRECT_ENABLED` vale solo se e' esattamente la stringa
 * "true". Qualsiasi altro valore, assenza compresa, tiene tutto spento.
 * Le route controllano il flag PRIMA di verificare il JWT: a flag spento non
 * parte nessuna chiamata, ne' verso Garmin ne' verso Supabase.
 */

export const GARMIN_CONTRACT_VERSION = 1 as const;
export const GARMIN_CONTRACT_HEADER = "x-fitmesh-garmin-contract";

export const GARMIN_AUTHORIZE_URL = "https://connect.garmin.com/oauth2Confirm";
export const GARMIN_TOKEN_URL =
  "https://diauth.garmin.com/di-oauth2-service/oauth/token";
export const GARMIN_USER_ID_URL =
  "https://apis.garmin.com/partner-gateway/rest/user/id";
export const GARMIN_PERMISSIONS_URL =
  "https://apis.garmin.com/partner-gateway/rest/user/permissions";
export const GARMIN_REGISTRATION_URL =
  "https://apis.garmin.com/partner-gateway/rest/user/registration";

/** Gli unici URL che il trasporto accetta di chiamare. */
export const GARMIN_URL_AMMESSI: ReadonlySet<string> = new Set([
  GARMIN_TOKEN_URL,
  GARMIN_USER_ID_URL,
  GARMIN_PERMISSIONS_URL,
  GARMIN_REGISTRATION_URL,
]);

/** Redirect registrato nel portale Garmin. Costante: mai dal client. */
export const GARMIN_REDIRECT_URI =
  "https://www.fitmesh.fit/api/v1/oauth/garmin/callback";

/** Destinazione FISSA del ritorno all'app. Nessun parametro la modifica. */
export const GARMIN_APP_RETURN_URI = "fitmeshsync://garmin/callback";

/** Politiche esplicite (secondi). */
export const POLITICA = {
  /** Validita' di una transazione per arrivare alla callback. */
  transazioneTtlS: 600,
  /** Validita' dell'handle `ritorno` dopo la callback. */
  ritornoTtlS: 300,
  /** Lease di rinnovo: piu' lunga del timeout HTTP verso Garmin. */
  leaseRinnovoS: 60,
  /** Uno scollegamento «in corso» piu' vecchio di cosi' e' incerto. */
  stalloScollegamentoS: 60,
  /** Timeout di ogni chiamata a Garmin. */
  timeoutHttpMs: 15_000,
  /** Margine di rinnovo pieno (raccomandazione di OAuth2 PKCE 2.0 §2). */
  margineRinnovoS: 600,
} as const;

/**
 * Margine di rinnovo per una durata effettiva: 600 s se la durata e' almeno
 * il doppio, altrimenti meta' della durata. Cosi' una durata breve non nasce
 * gia' «da rinnovare».
 */
export function margineRinnovoS(durataS: number): number {
  if (durataS >= POLITICA.margineRinnovoS * 2) return POLITICA.margineRinnovoS;
  return Math.floor(durataS / 2);
}

export type GarminTokenAuthMethod = "body" | "basic";

export type GarminConfig =
  | { enabled: false }
  | { enabled: true; completa: false }
  | {
      enabled: true;
      completa: true;
      clientId: string;
      clientSecret: string;
      chiave: Buffer;
      chiaveId: string;
      tokenAuthMethod: GarminTokenAuthMethod;
    };

type Env = Record<string, string | undefined>;

/**
 * Legge la configurazione. `GARMIN_TOKEN_ENC_KEY` = 32 byte in base64;
 * `GARMIN_TOKEN_AUTH_METHOD` = "body" (default: client_id/client_secret come
 * parametri, come nella tabella di OAuth2 PKCE 2.0 §2) oppure "basic" (come
 * negli esempi curl). Un solo metodo per volta: da confermare al primo test
 * reale.
 */
export function readGarminConfig(env: Env = process.env): GarminConfig {
  if (env.GARMIN_DIRECT_ENABLED !== "true") return { enabled: false };

  const clientId = env.GARMIN_CLIENT_ID?.trim();
  const clientSecret = env.GARMIN_CLIENT_SECRET?.trim();
  const chiaveB64 = env.GARMIN_TOKEN_ENC_KEY?.trim();
  const chiaveId = (env.GARMIN_TOKEN_ENC_KEY_ID ?? "k1").trim();
  const metodo = (env.GARMIN_TOKEN_AUTH_METHOD ?? "body").trim();

  if (!clientId || !clientSecret || !chiaveB64) {
    return { enabled: true, completa: false };
  }
  const chiave = Buffer.from(chiaveB64, "base64");
  if (chiave.length !== 32 || !/^[a-z0-9]{1,16}$/.test(chiaveId)) {
    return { enabled: true, completa: false };
  }
  if (metodo !== "body" && metodo !== "basic") {
    return { enabled: true, completa: false };
  }
  return {
    enabled: true,
    completa: true,
    clientId,
    clientSecret,
    chiave,
    chiaveId,
    tokenAuthMethod: metodo,
  };
}

/**
 * 193: interruttore SEPARATO della ricezione push (webhook). Vale solo
 * "true", come il flag del collegamento, e conta solo se anche
 * GARMIN_DIRECT_ENABLED e' "true". Permette di collaudare OAuth e
 * scollegamento senza accettare dati, e di spegnere la ricezione senza
 * spegnere il collegamento. Non sceglie il verificatore.
 */
export function ricezioneGarminAbilitata(env: Env = process.env): boolean {
  return env.GARMIN_INGESTIONE_ENABLED === "true";
}
