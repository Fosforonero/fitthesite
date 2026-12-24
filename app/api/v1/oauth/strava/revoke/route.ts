/**
 * POST /api/v1/oauth/strava/revoke — revoca dell'autorizzazione Strava.
 *
 * 194, decisione R1-B di Matteo (3/12): la revoca passa da /oauth/revoke di
 * Strava (https://developers.strava.com/docs/authentication/, Basic Auth con
 * client_id:client_secret, che restano qui), SENZA rinnovo preliminare: l'app
 * manda il token che ha (il refresh token di preferenza; Strava accetta
 * anche l'access token) e il sito lo inoltra.
 *
 * Autenticazione: `Authorization: Bearer <JWT Supabase dell'utente>`
 * (requireUser, come exchange, /api/v1/sync e le altre rotte dell'app): la
 * rotta usa le credenziali dell'app FitMesh su Strava e la puo' chiamare solo
 * chi ha un account FitMesh. Il solo refresh non autentica l'utente (le app
 * gia' pubblicate non mandano il JWT). Limite di frequenza per IP come le
 * rotte vicine. Nessun cancello tester: chi e' collegato si scollega sempre.
 *
 * Body (JSON):
 *   { token: string, token_type_hint?: "access_token" | "refresh_token" }
 *
 * Risposte: sempre e solo `{ esito }` (vedi EsitoRevoca in
 * lib/oauth/strava-backend.ts). L'app decide dal solo campo `esito`; tutto
 * cio' che non e' `revocata` e' «Revoca non confermata».
 *   200 { esito: "revocata" }        Strava ha risposto 200 (che per
 *                                    documentazione arriva anche per un token
 *                                    non trovato: vedi EsitoRevoca)
 *   502 { esito: "non_confermata" }  Strava ha risposto altro, rete, tempo
 *   500 { esito: "non_confermata" }  configurazione mancante o imprevisto
 *   429 { esito: "non_confermata" }  troppe richieste da questo IP
 *   400 { esito: "errore" }          corpo non valido
 *   401 { esito: "errore" }          senza JWT o JWT non valido
 *
 * Log: una riga per esito non confermato, con lo stato HTTP di Strava o il
 * tipo d'errore. Mai il token, mai il corpo, mai il JWT.
 */
export const dynamic = "force-dynamic";

import { z } from "zod";

import { requireUser } from "@/lib/api/auth-helpers";
import {
  type EsitoRevoca,
  checkRateLimit,
  extractIp,
  revokeStravaToken,
  tipoErrore,
} from "@/lib/oauth/strava-backend";

const bodySchema = z.object({
  token: z.string().min(1),
  token_type_hint: z.enum(["access_token", "refresh_token"]).optional(),
});

export async function POST(req: Request): Promise<Response> {
  if (!checkRateLimit(`strava-revoke:${extractIp(req)}`)) {
    return esito(429, "non_confermata");
  }

  const auth = await requireUser(req);
  if (auth instanceof Response) {
    return auth.status === 401 ? esito(401, "errore") : esito(500, "non_confermata");
  }

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return esito(400, "errore");
  }
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) {
    return esito(400, "errore");
  }

  try {
    const r = await revokeStravaToken(parsed.data.token, parsed.data.token_type_hint);
    if (r.esito === "revocata") return esito(200, "revocata");
    console.warn(
      "[strava/revoke] non_confermata",
      r.stravaStatus !== undefined ? `stato=${r.stravaStatus}` : `motivo=${r.motivo ?? "sconosciuto"}`,
    );
    return esito(502, "non_confermata");
  } catch (err) {
    console.error("[strava/revoke] non_confermata, errore imprevisto:", tipoErrore(err));
    return esito(500, "non_confermata");
  }
}

function esito(status: number, valore: EsitoRevoca): Response {
  return new Response(JSON.stringify({ esito: valore }), {
    status,
    headers: { "content-type": "application/json" },
  });
}
