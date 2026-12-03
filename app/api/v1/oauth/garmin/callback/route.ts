/**
 * GET /api/v1/oauth/garmin/callback: redirect registrato nel portale Garmin
 * (contratto GARMIN-01 v1 §5.4).
 *
 * La apre il browser di sistema, senza JWT: e' legata alla transazione solo
 * dallo `state`. Risponde con una pagina che apre lo schema FISSO
 * `fitmeshsync://garmin/callback?esito=...` (piu' l'handle monouso `ritorno`
 * se autorizzata). Nessun parametro della richiesta decide la destinazione.
 * Il codice di autorizzazione resta nel backend, cifrato, e viene scambiato
 * solo quando il proprietario presenta `ritorno` con il proprio JWT.
 */
import { dipendenzeGarmin } from "@/lib/garmin/dipendenze";
import { gestisciCallbackGarmin } from "@/lib/garmin/http";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<Response> {
  return gestisciCallbackGarmin(req, dipendenzeGarmin(() => createAdminClient()));
}
