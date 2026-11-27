/**
 * GET /api/cron/garmin-revoche: revoche Garmin alla cancellazione dell'account
 * (193, 27/11/2026). Ogni ora. Dal 28/11/2026 e' l'UNICO cron che lavora le
 * cancellazioni (il giornaliero garmin-cancellazioni fa solo il rinnovo
 * programmato): passaggio alla coda delle richieste fatte dal sito,
 * tentativi con backoff sulle revoche pendenti, chiusura delle scadute con
 * avviso, avviso per le revoche perse nella cascata. Vedi lib/garmin/revoche.ts.
 *
 * Piano: un cron orario richiede Vercel Pro («Usage & Pricing for Cron Jobs»,
 * aggiornata 2026-07-15: Hobby «Once per day», un'espressione piu' frequente
 * «will fail during deployment»; Pro «Once per minute»).
 *
 * Auth: `Authorization: Bearer <CRON_SECRET>`; altrimenti 401.
 * NON dipende da GARMIN_DIRECT_ENABLED. Il database (service role) serve
 * sempre: anche senza le credenziali Garmin il cron pulisce le righe scadute e
 * conta, senza chiamare Garmin, e risponde 503 `garmin_configurazione_incompleta`
 * col conteggio `senza_credenziali` (con 0/0 nessun avviso). Con
 * GARMIN_CLIENT_ID, GARMIN_CLIENT_SECRET e GARMIN_TOKEN_ENC_KEY: 200.
 * Senza service role: 503 senza rete.
 */
import { gestisciCronRevoche } from "@/lib/garmin/cron";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request): Promise<Response> {
  return gestisciCronRevoche(req, { creaAdmin: () => createAdminClient() });
}
