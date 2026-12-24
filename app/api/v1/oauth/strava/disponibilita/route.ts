/**
 * GET /api/v1/oauth/strava/disponibilita — se QUESTO account puo' aprire un
 * nuovo collegamento Strava (194, 9/12: Strava ai soli tester, deciso dal
 * server; vedi lib/oauth/strava-disponibilita.ts).
 *
 * Autenticazione: `Authorization: Bearer <JWT Supabase dell'utente>`.
 * Risposte:
 *   200 { disponibile: boolean }   mai l'elenco, mai altri uid
 *   401                            senza JWT o JWT non valido
 *   429 { error: "rate_limit_exceeded" }
 *
 * Non chiama Strava e non legge il database: solo il JWT e due variabili.
 */
export const dynamic = "force-dynamic";

import { requireUser } from "@/lib/api/auth-helpers";
import { checkRateLimit, extractIp } from "@/lib/oauth/strava-backend";
import { leggiDisponibilitaStrava, stravaAmmesso } from "@/lib/oauth/strava-disponibilita";

export async function GET(req: Request): Promise<Response> {
  if (!checkRateLimit(`strava-disponibilita:${extractIp(req)}`)) {
    return json(429, { error: "rate_limit_exceeded" });
  }
  const auth = await requireUser(req);
  if (auth instanceof Response) return auth;
  return json(200, { disponibile: stravaAmmesso(leggiDisponibilitaStrava(), auth.userId) });
}

function json(status: number, body: object): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}
