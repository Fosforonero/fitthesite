/**
 * GARMIN-01: chiamate a Garmin (token, identita', permessi, revoca).
 *
 * OAuth2 PKCE 2.0: §2 scambio, §3 rinnovo, §5 user id, §6 delete registration,
 * §8 permessi. Tutto solo backend: il client secret non esce da qui.
 *
 * Ogni risposta viene VALIDATA. Una risposta incompleta e' un errore: niente
 * scadenze di ripiego, niente refresh token «riciclati». Gli errori portano
 * solo una categoria e lo status HTTP (per la classificazione interna), mai il
 * corpo di Garmin.
 */
import {
  GARMIN_PERMISSIONS_URL,
  GARMIN_REDIRECT_URI,
  GARMIN_REGISTRATION_URL,
  GARMIN_TOKEN_URL,
  GARMIN_USER_ID_URL,
  type GarminTokenAuthMethod,
} from "./config";
import { RE_VERIFIER } from "./cripto";
import { ErroreTrasporto, type TrasportoGarmin } from "./trasporto";

export type CategoriaGuasto = "http" | "risposta_non_valida" | "timeout" | "rete";

/**
 * Codici di errore del token endpoint registrati da RFC 6749 §5.2
 * (https://www.rfc-editor.org/rfc/rfc6749#section-5.2). Garmin non documenta i
 * propri errori (OAuth2 PKCE 2.0, privata e pubblica: nessuna sezione sugli
 * errori): si segue lo standard. Un altro valore diventa "altro", un corpo
 * senza `error` stringa "illeggibile". Mai `error_description`.
 */
const CODICI_OAUTH = [
  "invalid_request", "invalid_client", "invalid_grant", "unauthorized_client", "unsupported_grant_type",
  "invalid_scope",
] as const;
export type CodiceOAuth = (typeof CODICI_OAUTH)[number] | "altro" | "illeggibile";

export function codiceErroreOAuth(testo: string): CodiceOAuth {
  let j: unknown;
  try {
    j = JSON.parse(testo);
  } catch {
    return "illeggibile";
  }
  const e = j && typeof j === "object" ? (j as { error?: unknown }).error : undefined;
  if (typeof e !== "string") return "illeggibile";
  return (CODICI_OAUTH as readonly string[]).includes(e) ? (e as CodiceOAuth) : "altro";
}

export class ErroreUpstream extends Error {
  constructor(
    public readonly categoria: CategoriaGuasto,
    public readonly status: number | null = null,
    /** Solo per il token endpoint: il codice `error` normalizzato, mai la descrizione. */
    public readonly codiceOAuth: CodiceOAuth | null = null,
  ) {
    super(`garmin_${categoria}`);
    this.name = "ErroreUpstream";
  }
}

/**
 * Cosa vuol dire un rinnovo fallito (27/11/2026, revisione I1):
 * - `refresh_rifiutato`: 400 con `error=invalid_grant` (RFC 6749 §5.2: «refresh
 *   token is invalid, expired, revoked»). E' l'UNICO caso che autorizza a
 *   revocare la connessione e distruggere i token;
 * - `client_rifiutato`: 401 (§5.2: autenticazione del client fallita, «MUST
 *   respond with an HTTP 401» se il client usa l'header Authorization) oppure
 *   un 4xx con `invalid_client`, `unauthorized_client`, `invalid_request`,
 *   `unsupported_grant_type`, `invalid_scope`: il problema e' la nostra
 *   configurazione o la nostra richiesta, non il refresh dell'utente;
 * - `conferma_persa` (revisione R2 m2): un 2xx il cui corpo non si legge o non
 *   e' valido (lettura interrotta, JSON troncato o incompleto). Garmin ha GIA'
 *   emesso un refresh nuovo (OAuth2 PKCE 2.0 §3: «We return a new refresh token
 *   every time you get a new access token») e noi non l'abbiamo: e' lo stesso
 *   caso del salvataggio fallito dopo il 200, non un guasto qualsiasi. Niente
 *   viene distrutto; si conta e si registra a parte;
 * - `transitorio`: tutto il resto (5xx, 429, rete, timeout, 4xx con corpo
 *   illeggibile o codice sconosciuto, errori locali): non si sa, quindi non si
 *   distrugge niente e si riprova.
 */
export type ClasseErroreRinnovo = "refresh_rifiutato" | "client_rifiutato" | "conferma_persa" | "transitorio";

const CODICI_DEL_CLIENT: ReadonlySet<CodiceOAuth> = new Set<CodiceOAuth>([
  "invalid_client", "unauthorized_client", "invalid_request", "unsupported_grant_type", "invalid_scope",
]);

export function classificaErroreRinnovo(e: unknown): ClasseErroreRinnovo {
  if (e instanceof ErroreUpstream && e.categoria === "risposta_non_valida" && e.status !== null &&
      e.status >= 200 && e.status < 300) {
    return "conferma_persa";
  }
  if (!(e instanceof ErroreUpstream) || e.categoria !== "http" || e.status === null) return "transitorio";
  if (e.status === 401) return "client_rifiutato";
  if (e.status === 400 && e.codiceOAuth === "invalid_grant") return "refresh_rifiutato";
  if (e.status >= 400 && e.status < 500 && e.codiceOAuth !== null && CODICI_DEL_CLIENT.has(e.codiceOAuth)) {
    return "client_rifiutato";
  }
  return "transitorio";
}

export type InsiemeToken = {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  refreshExpiresIn: number;
};

export type CredenzialiClient = {
  clientId: string;
  clientSecret: string;
  metodo: GarminTokenAuthMethod;
};

/** Limite superiore di buon senso: dieci anni. Oltre e' un dato corrotto. */
const MAX_DURATA_S = 10 * 365 * 24 * 3600;

function interoPositivo(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v > 0 && v <= MAX_DURATA_S;
}

function stringaToken(v: unknown): v is string {
  return typeof v === "string" && v.length > 0 && v.length <= 4096 && !/\s/.test(v);
}

/**
 * `status` (revisione R2 m2): lo status della risposta da validare, conservato
 * nell'errore. Il trasporto reale restituisce testo vuoto se la lettura del
 * corpo si interrompe dopo gli header: con lo status 2xx nell'errore il
 * chiamante sa che Garmin ha risposto con successo.
 */
export function validaRispostaToken(testo: string, status: number | null = null): InsiemeToken {
  let j: unknown;
  try {
    j = JSON.parse(testo);
  } catch {
    throw new ErroreUpstream("risposta_non_valida", status);
  }
  if (!j || typeof j !== "object") throw new ErroreUpstream("risposta_non_valida", status);
  const o = j as Record<string, unknown>;
  if (
    !stringaToken(o.access_token) ||
    !stringaToken(o.refresh_token) ||
    typeof o.token_type !== "string" ||
    o.token_type.toLowerCase() !== "bearer" ||
    !interoPositivo(o.expires_in) ||
    !interoPositivo(o.refresh_token_expires_in)
  ) {
    throw new ErroreUpstream("risposta_non_valida", status);
  }
  return {
    accessToken: o.access_token,
    refreshToken: o.refresh_token,
    expiresIn: o.expires_in,
    refreshExpiresIn: o.refresh_token_expires_in,
  };
}

async function chiama(t: TrasportoGarmin, ...a: Parameters<TrasportoGarmin>) {
  try {
    return await t(...a);
  } catch (e) {
    if (e instanceof ErroreTrasporto && e.tipo === "timeout") throw new ErroreUpstream("timeout");
    throw new ErroreUpstream("rete");
  }
}

function richiestaToken(cred: CredenzialiClient, campi: Record<string, string>) {
  const form = new URLSearchParams(campi);
  const headers: Record<string, string> = {
    "content-type": "application/x-www-form-urlencoded",
    accept: "application/json",
  };
  if (cred.metodo === "basic") {
    headers.authorization =
      "Basic " + Buffer.from(`${cred.clientId}:${cred.clientSecret}`, "utf8").toString("base64");
  } else {
    form.set("client_id", cred.clientId);
    form.set("client_secret", cred.clientSecret);
  }
  return { method: "POST" as const, url: GARMIN_TOKEN_URL, headers, body: form.toString() };
}

export async function scambiaCodice(
  t: TrasportoGarmin,
  cred: CredenzialiClient,
  codice: string,
  verifier: string,
): Promise<InsiemeToken> {
  // PKCE obbligatorio: senza verifier valido non si parte nemmeno.
  if (!RE_VERIFIER.test(verifier)) throw new Error("verifier_non_valido");
  if (!codice) throw new Error("codice_mancante");
  const r = await chiama(
    t,
    richiestaToken(cred, {
      grant_type: "authorization_code",
      code: codice,
      code_verifier: verifier,
      redirect_uri: GARMIN_REDIRECT_URI,
    }),
  );
  if (r.status < 200 || r.status >= 300) throw new ErroreUpstream("http", r.status);
  return validaRispostaToken(r.testo);
}

export async function rinnovaToken(
  t: TrasportoGarmin,
  cred: CredenzialiClient,
  refreshToken: string,
): Promise<InsiemeToken> {
  const r = await chiama(
    t,
    richiestaToken(cred, { grant_type: "refresh_token", refresh_token: refreshToken }),
  );
  if (r.status < 200 || r.status >= 300) throw new ErroreUpstream("http", r.status, codiceErroreOAuth(r.testo));
  return validaRispostaToken(r.testo, r.status);
}

function bearer(access: string) {
  return { authorization: `Bearer ${access}`, accept: "application/json" };
}

export async function leggiUserId(t: TrasportoGarmin, access: string): Promise<string> {
  const r = await chiama(t, { method: "GET", url: GARMIN_USER_ID_URL, headers: bearer(access) });
  if (r.status !== 200) throw new ErroreUpstream("http", r.status);
  let j: unknown;
  try {
    j = JSON.parse(r.testo);
  } catch {
    throw new ErroreUpstream("risposta_non_valida");
  }
  const id = (j as { userId?: unknown } | null)?.userId;
  if (typeof id !== "string" || !/^[A-Za-z0-9-]{1,128}$/.test(id)) {
    throw new ErroreUpstream("risposta_non_valida");
  }
  return id;
}

export async function leggiPermessi(t: TrasportoGarmin, access: string): Promise<string[]> {
  const r = await chiama(t, { method: "GET", url: GARMIN_PERMISSIONS_URL, headers: bearer(access) });
  if (r.status !== 200) throw new ErroreUpstream("http", r.status);
  let j: unknown;
  try {
    j = JSON.parse(r.testo);
  } catch {
    throw new ErroreUpstream("risposta_non_valida");
  }
  const p = (j as { permissions?: unknown } | null)?.permissions;
  if (!Array.isArray(p) || p.length > 64 || !p.every((x) => typeof x === "string" && /^[A-Z_]{1,64}$/.test(x))) {
    throw new ErroreUpstream("risposta_non_valida");
  }
  return Array.from(new Set(p as string[])).sort();
}

export type EsitoRevocaRemota = "confermata" | "non_confermabile" | "incerta";

/** DELETE registration: 2xx confermata; 401/403/404 non confermabile; il resto incerto. */
export async function revocaRegistrazione(
  t: TrasportoGarmin,
  access: string,
): Promise<EsitoRevocaRemota> {
  return (await revocaRegistrazioneDettagliata(t, access)).esito;
}

/**
 * Come `revocaRegistrazione`, con lo status HTTP (null = nessuna risposta).
 * 27/11 sera, revisione M4: la coda delle revoche distingue il 401 (l'access
 * puo' essere stato invalidato) dal 404. Garmin non documenta le risposte di
 * DELETE /registration: la classificazione 2xx / 401-403-404 / resto e' la
 * nostra lettura, da verificare al collaudo.
 */
export async function revocaRegistrazioneDettagliata(
  t: TrasportoGarmin,
  access: string,
): Promise<{ esito: EsitoRevocaRemota; status: number | null }> {
  let r;
  try {
    r = await chiama(t, { method: "DELETE", url: GARMIN_REGISTRATION_URL, headers: bearer(access) });
  } catch {
    return { esito: "incerta", status: null };
  }
  if (r.status >= 200 && r.status < 300) return { esito: "confermata", status: r.status };
  if (r.status === 401 || r.status === 403 || r.status === 404) return { esito: "non_confermabile", status: r.status };
  return { esito: "incerta", status: r.status };
}
