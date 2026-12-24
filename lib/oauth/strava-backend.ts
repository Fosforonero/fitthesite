/**
 * Strava OAuth backend helpers — usati dalle route /api/v1/oauth/strava/*.
 *
 * STRAVA_CLIENT_SECRET vive SOLO qui (env Vercel), MAI nel binary Flutter.
 * STRAVA_CLIENT_ID è semi-pubblico (nell'auth URL) ma teniamo anche lui
 * lato server per non duplicare configurazione.
 */

// Rate limit + extractIp sono condivisi tra tutti i provider OAuth.
// Re-export per non cambiare gli import delle route esistenti.
export { checkRateLimit, extractIp } from "./shared";

const STRAVA_TOKEN_URL = "https://www.strava.com/api/v3/oauth/token";

/** Legge env vars obbligatorie; lancia se mancanti (fail-fast a runtime). */
function getStravaEnv(): { clientId: string; clientSecret: string } {
  const clientId = process.env.STRAVA_CLIENT_ID;
  const clientSecret = process.env.STRAVA_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error(
      "STRAVA_CLIENT_ID e STRAVA_CLIENT_SECRET devono essere configurati come env Vercel"
    );
  }
  return { clientId, clientSecret };
}

export type StravaTokenResponse = {
  access_token: string;
  refresh_token: string;
  expires_at: number; // Unix epoch seconds
  token_type: string;
  athlete?: Record<string, unknown>;
};

/**
 * Scambia un authorization code per access_token + refresh_token.
 * Chiama Strava server-side — il client_secret non lascia mai il server.
 */
export async function exchangeStravaCode(
  code: string,
  redirectUri: string
): Promise<StravaTokenResponse> {
  const { clientId, clientSecret } = getStravaEnv();

  const res = await fetch(STRAVA_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      grant_type: "authorization_code",
      redirect_uri: redirectUri,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new StravaApiError(res.status, body);
  }

  return (await res.json()) as StravaTokenResponse;
}

/**
 * Usa un refresh_token per ottenere un nuovo access_token.
 * Chiama Strava server-side — il client_secret non lascia mai il server.
 */
export async function refreshStravaToken(
  refreshToken: string
): Promise<StravaTokenResponse> {
  const { clientId, clientSecret } = getStravaEnv();

  const res = await fetch(STRAVA_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new StravaApiError(res.status, body);
  }

  return (await res.json()) as StravaTokenResponse;
}

const STRAVA_REVOKE_URL = "https://www.strava.com/oauth/revoke";

/** Oltre questo tempo la revoca non e' confermata: l'app lo dice all'utente. */
export const STRAVA_REVOKE_TIMEOUT_MS = 8_000;

/**
 * Gli esiti della revoca che vanno all'app: solo codici nostri, mai cio' che
 * Strava ha risposto.
 *
 * - `revocata`: Strava ha risposto 200. ATTENZIONE, dalla documentazione
 *   (https://developers.strava.com/docs/authentication/, «Revocation returns
 *   200 whether or not the token was found»): 200 vuol dire che Strava ha
 *   accettato la richiesta, non che il token esistesse. Un refresh token gia'
 *   sostituito da un rinnovo in volo da' 200 e lascia viva l'autorizzazione
 *   col token nuovo: e' l'app che, finito il rinnovo, revoca anche quello.
 * - `gia_revocata`: riservato. Strava non distingue un token gia' revocato da
 *   uno appena revocato (sempre 200), quindi oggi il sito non lo emette mai.
 * - `non_confermata`: ogni altra risposta di Strava (400 token mancante, 401
 *   credenziali dell'app, 503 «safe to retry», qualunque altro stato), rete
 *   caduta, tempo scaduto, configurazione mancante. FitMesh potrebbe restare
 *   autorizzata: l'app mostra «Revoca non confermata» col link
 *   https://www.strava.com/settings/apps.
 * - `errore`: la richiesta dell'app non e' valida (corpo o autenticazione).
 */
export type EsitoRevoca = "revocata" | "gia_revocata" | "non_confermata" | "errore";

/**
 * Revoca un token (accesso o rinnovo) con POST /oauth/revoke: Basic Auth
 * client_id:client_secret, corpo form `token` e, se c'e', `token_type_hint`.
 * Nessun rinnovo preliminare: si revoca il token che l'app ha.
 *
 * Non lancia per le risposte di Strava ne' per la rete: ritorna l'esito e,
 * per il log, lo stato HTTP o il tipo d'errore (mai il token, mai il corpo).
 * Lancia solo se mancano le variabili d'ambiente (come scambio e rinnovo).
 */
export async function revokeStravaToken(
  token: string,
  tokenTypeHint?: "access_token" | "refresh_token"
): Promise<{ esito: EsitoRevoca; stravaStatus?: number; motivo?: string }> {
  const { clientId, clientSecret } = getStravaEnv();
  const basic = Buffer.from(`${clientId}:${clientSecret}`, "utf8").toString("base64");
  const corpo = new URLSearchParams({ token });
  if (tokenTypeHint) corpo.set("token_type_hint", tokenTypeHint);

  const controllo = new AbortController();
  const timer = setTimeout(() => controllo.abort(), STRAVA_REVOKE_TIMEOUT_MS);
  try {
    const res = await fetch(STRAVA_REVOKE_URL, {
      method: "POST",
      headers: {
        Authorization: `Basic ${basic}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: corpo.toString(),
      signal: controllo.signal,
    });
    // Il corpo non serve (200 e' vuoto per documentazione) e non si legge.
    if (res.status === 200) return { esito: "revocata", stravaStatus: 200 };
    return { esito: "non_confermata", stravaStatus: res.status };
  } catch (err) {
    return {
      esito: "non_confermata",
      motivo: controllo.signal.aborted ? "timeout" : tipoErrore(err),
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * I soli campi del token che tornano all'app (3/12, 194, minimizzazione).
 *
 * L'app (oauth_token.dart, OAuthToken.fromJson) legge access_token,
 * refresh_token e la scadenza `expires_at` in secondi. Non legge mai
 * `athlete` (nome, cognome, citta', regione, paese, sesso, foto del profilo:
 * Strava lo manda con lo scambio) e non usa `token_type` (ripiega su
 * "Bearer"). Si sceglie cosa passa, non cosa togliere: un campo nuovo di
 * Strava non arriva all'app finche' qualcuno non lo aggiunge qui.
 */
export function tokenPerApp(resp: StravaTokenResponse): {
  access_token: string;
  refresh_token: string;
  expires_at: number;
} {
  return {
    access_token: resp.access_token,
    refresh_token: resp.refresh_token,
    expires_at: resp.expires_at,
  };
}

/**
 * Cosa di un errore imprevisto puo' andare nel log: solo il tipo. Il
 * messaggio no: quello di un JSON non valido riporta l'inizio del corpo di
 * Strava (che puo' essere un token), quello di un errore di rete puo'
 * riportare l'indirizzo chiamato.
 */
export function tipoErrore(err: unknown): string {
  return err instanceof Error ? err.name : typeof err;
}

/** Errore HTTP proveniente da Strava, con status code originale. */
export class StravaApiError extends Error {
  constructor(
    public readonly stravaStatus: number,
    public readonly stravaBody: string
  ) {
    super(`Strava API error ${stravaStatus}: ${stravaBody}`);
    this.name = "StravaApiError";
  }

  /**
   * Vero se Strava rifiuta l'app (errore sulla risorsa «Application») e non il
   * token dell'utente. Corpo assente o di altra forma: falso.
   */
  get credenzialiAppRifiutate(): boolean {
    try {
      const corpo = JSON.parse(this.stravaBody) as { errors?: unknown };
      return (
        Array.isArray(corpo?.errors) &&
        corpo.errors.some((e) => (e as { resource?: unknown } | null)?.resource === "Application")
      );
    } catch {
      return false;
    }
  }
}
