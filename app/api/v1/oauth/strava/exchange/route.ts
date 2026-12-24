/**
 * POST /api/v1/oauth/strava/exchange — token exchange server-side.
 *
 * L'app Flutter manda il `code` ricevuto dal browser Strava; noi usiamo
 * STRAVA_CLIENT_SECRET (env Vercel) per chiamare Strava server-side e
 * ritornare access_token + refresh_token all'app.
 *
 * Il secret NON è mai nel binary Flutter — vedi lib/oauth/strava-backend.ts
 * Fix audit: secret era estraibile con `strings` su release AAB (v88 e precedenti).
 *
 * Autenticazione e cancello (194, 9/12: Strava ai soli tester, deciso dal
 * server): `Authorization: Bearer <JWT Supabase dell'utente>` obbligatorio, e
 * l'account deve essere in STRAVA_TESTER_USER_IDS oppure
 * STRAVA_APERTURA_PUBBLICA="true" (lib/oauth/strava-disponibilita.ts). Fuori
 * elenco questa rotta non chiama Strava. Il consenso dato nel browser puo' gia'
 * esistere (app fino alla 3.10, che non mandano il JWT): si toglie da
 * strava.com/settings/apps. Rinnovo e revoca non hanno questo cancello.
 *
 * Body (JSON):
 *   { code: string, redirect_uri: string, code_verifier?: string }
 *
 * Risposte:
 *   200 { access_token, refresh_token, expires_at }: solo cio' che l'app usa
 *       (tokenPerApp). L'oggetto `athlete` che Strava manda con lo scambio
 *       (nome, citta', sesso, foto) e `token_type` non tornano piu' all'app
 *       (3/12, 194).
 *   400 missing_fields | invalid_body
 *   401 missing_bearer_token | invalid_or_expired_token (requireUser)
 *   403 non_disponibile: account fuori elenco e apertura spenta
 *   429 rate_limit_exceeded
 *   502 strava_api_error, details { stravaStatus }: solo lo stato HTTP di
 *       Strava, mai il suo corpo.
 *   500 server_error | server_misconfigured
 *
 * Log: solo il tipo di un errore imprevisto, mai corpo, codice o token.
 */
export const dynamic = "force-dynamic";

import { z } from "zod";

import { requireUser } from "@/lib/api/auth-helpers";
import {
  StravaApiError,
  checkRateLimit,
  exchangeStravaCode,
  extractIp,
  tipoErrore,
  tokenPerApp,
} from "@/lib/oauth/strava-backend";
import { leggiDisponibilitaStrava, stravaAmmesso } from "@/lib/oauth/strava-disponibilita";

const bodySchema = z.object({
  code: z.string().min(1),
  redirect_uri: z.string().url(),
  // code_verifier è opzionale (Strava non supporta PKCE ufficialmente,
  // ma lo passiamo se presente per compatibilità futura).
  code_verifier: z.string().optional(),
});

export async function POST(req: Request): Promise<Response> {
  // Rate limit per IP
  const ip = extractIp(req);
  if (!checkRateLimit(ip)) {
    return jsonError(429, "rate_limit_exceeded", {
      message: "Troppi tentativi, riprova tra un minuto",
    });
  }

  // Chi e' l'utente e se puo' aprire un collegamento: prima di leggere il
  // corpo e prima di Strava.
  const auth = await requireUser(req);
  if (auth instanceof Response) return auth;
  if (!stravaAmmesso(leggiDisponibilitaStrava(), auth.userId)) {
    return jsonError(403, "non_disponibile");
  }

  // Parse + validazione body
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return jsonError(400, "invalid_body", { message: "JSON non valido" });
  }

  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError(400, "missing_fields", {
      issues: parsed.error.flatten().fieldErrors,
    });
  }

  const { code, redirect_uri } = parsed.data;

  try {
    const stravaResp = await exchangeStravaCode(code, redirect_uri);
    return jsonOk(tokenPerApp(stravaResp));
  } catch (err) {
    if (err instanceof StravaApiError) {
      console.warn("[strava/exchange] rifiutato", `stato=${err.stravaStatus}`);
      return jsonError(502, "strava_api_error", {
        stravaStatus: err.stravaStatus,
      });
    }
    if (err instanceof Error && err.message.includes("env Vercel")) {
      return jsonError(500, "server_misconfigured", {
        message: err.message,
      });
    }
    console.error("[strava/exchange] unexpected error:", tipoErrore(err));
    return jsonError(500, "server_error");
  }
}

function jsonError(status: number, code: string, details?: unknown): Response {
  return new Response(
    JSON.stringify({ error: code, ...(details ? { details } : {}) }),
    { status, headers: { "content-type": "application/json" } }
  );
}

function jsonOk(body: object): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}
