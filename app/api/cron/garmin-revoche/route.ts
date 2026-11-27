/**
 * GET /api/cron/garmin-revoche: revoche Garmin alla cancellazione dell'account
 * (193, 27/11/2026). Ogni ora, SEPARATO dal cron giornaliero
 * garmin-cancellazioni: passaggio alla coda delle richieste fatte dal sito,
 * tentativi con backoff sulle revoche pendenti, chiusura delle scadute con
 * avviso. Vedi lib/garmin/revoche.ts.
 *
 * Piano: un cron orario richiede Vercel Pro («Usage & Pricing for Cron Jobs»,
 * aggiornata 2026-07-15: Hobby «Once per day», un'espressione piu' frequente
 * «will fail during deployment»; Pro «Once per minute»).
 *
 * Auth: `Authorization: Bearer <CRON_SECRET>`; altrimenti 401.
 * NON dipende da GARMIN_DIRECT_ENABLED: servono GARMIN_CLIENT_ID,
 * GARMIN_CLIENT_SECRET, GARMIN_TOKEN_ENC_KEY e la service role; se mancano,
 * 503 `garmin_configurazione_incompleta` senza database ne' rete.
 */
import { gestisciCronRevoche } from "@/lib/garmin/cron";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request): Promise<Response> {
  return gestisciCronRevoche(req, { creaAdmin: () => createAdminClient() });
}
