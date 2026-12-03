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

/**
 * 194 (3/12/2026 notte, decisione 1 di Matteo): versione dell'informativa
 * Garmin mostrata dall'app prima di «Connetti». La 193 (tag v3.12.0+193)
 * mostra la vecchia e non manda l'intestazione: POST /start le risponde 426
 * `aggiorna_app` e GET /connection non le offre il collegamento (lib/garmin/http.ts).
 * Contratto con l'app: stato-lavoro/194/provider-6/garmin-sito/CONTRATTO-INFORMATIVA.md.
 * Per pretendere un'informativa nuova si alza questo numero, insieme all'app.
 */
export const GARMIN_INFORMATIVA_HEADER = "x-fitmesh-garmin-informativa";
export const GARMIN_INFORMATIVA_VERSIONE = "2";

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
  /**
   * 27/11/2026, rinnovo PROGRAMMATO (OAuth2 PKCE 2.0 §3: il refresh scade dopo
   * tre mesi e va rinnovato per mantenere l'accesso). Il cron giornaliero
   * `garmin-cancellazioni` rinnova chi ha il refresh entro 14 giorni dalla
   * scadenza: circa 14 tentativi prima dei 90 giorni (`refresh_token_expires_in`
   * 7775998 nell'esempio di §2-§3).
   */
  sogliaRinnovoRefreshS: 14 * 86_400,
  /** Connessioni rinnovate al massimo per esecuzione del cron. */
  rinnoviPerCron: 25,
  /**
   * 27/11/2026, revisione I2: BUDGET UNICO di un'esecuzione del cron
   * `garmin-cancellazioni` (dal 28/11/2026 solo rinnovi) e del cron orario
   * `garmin-revoche` (coda delle cancellazioni), contato dall'inizio
   * della richiesta. La route ha `maxDuration = 60`: Vercel termina la
   * funzione oltre quel tempo e non ritenta il cron («Functions Limits» >
   * «Max duration»; «Managing Cron Jobs» > «Cron job error handling»).
   * 45 s lasciano 15 s per avvio, risposta e log.
   */
  budgetCronMs: 45_000,
  /**
   * Tempo riservato alle scritture nel database di un'operazione (lease,
   * conferma del nuovo token, esito). Un'operazione che chiama Garmin N volte
   * parte solo se il residuo del budget e' almeno N x `timeoutHttpMs` + questo.
   */
  margineSalvataggioMs: 5_000,
  /**
   * 27/11/2026, revisione I1: rifiuti del CLIENT consecutivi (401,
   * invalid_client, ...: RFC 6749 §5.2) dopo i quali il rinnovo programmato
   * smette di chiamare Garmin in quella esecuzione. Due e non uno: una
   * risposta anomala isolata non blocca il resto del lotto.
   */
  rifiutiClientPerFermare: 2,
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

export type GarminConfigCompleta = Extract<GarminConfig, { completa: true }>;

/**
 * 193 (24/11): credenziali del client lette IGNORANDO `GARMIN_DIRECT_ENABLED`.
 * Servono SOLO allo scollegamento a integrazione spenta (rinnovo del token e
 * deregistrazione presso Garmin, best effort): nessun'altra route le usa.
 * `null` se mancano o non sono valide (stesse regole di `readGarminConfig`).
 */
export function readGarminCredenziali(env: Env = process.env): GarminConfigCompleta | null {
  const c = readGarminConfig({ ...env, GARMIN_DIRECT_ENABLED: "true" });
  return c.enabled && c.completa ? c : null;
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

// ── 193, scelta A: disponibilita' per account, decisa dal server ────────────

/**
 * Chi puo' usare Garmin, oltre al flag e alla configurazione completa.
 *
 * - `GARMIN_TESTER_USER_IDS`: UUID degli account FitMesh (`auth.users.id`)
 *   separati da virgole, spazi o a capo. Le voci che non sono UUID si
 *   ignorano (contate in `vociScartate`, mai stampate).
 * - `GARMIN_APERTURA_PUBBLICA`: vale solo la stringa esatta "true".
 *
 * Default sicuro: elenco vuoto e apertura spenta = nessuno disponibile.
 * Solo variabili del server (mai `NEXT_PUBLIC_*`): l'elenco non arriva mai al
 * client, e nessuna risposta dice se un altro account e' nell'elenco.
 * Cambiarle richiede un Redeploy del sito su Vercel, non una nuova build
 * dell'app ne' una migrazione.
 */
export type DisponibilitaGarmin = {
  pubblica: boolean;
  tester: ReadonlySet<string>;
  vociScartate?: number;
};

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function leggiDisponibilitaGarmin(env: Env = process.env): DisponibilitaGarmin {
  const tester = new Set<string>();
  let vociScartate = 0;
  for (const voce of (env.GARMIN_TESTER_USER_IDS ?? "").split(/[\s,]+/)) {
    if (voce === "") continue;
    const v = voce.toLowerCase();
    if (RE_UUID.test(v)) tester.add(v);
    else vociScartate += 1;
  }
  return { pubblica: env.GARMIN_APERTURA_PUBBLICA === "true", tester, vociScartate };
}

export function utenteGarminAmmesso(d: DisponibilitaGarmin, userId: string): boolean {
  return d.pubblica || d.tester.has(userId.toLowerCase());
}

/** Almeno un account potrebbe usare Garmin (serve alla callback, che non ha JWT). */
export function qualcunoGarminAmmesso(d: DisponibilitaGarmin): boolean {
  return d.pubblica || d.tester.size > 0;
}
