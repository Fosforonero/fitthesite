/**
 * GET /api/cron/garmin-cancellazioni: una volta al giorno alle 03:15 UTC
 * (vercel.json). Dal 28/11/2026 fa SOLO il rinnovo programmato dei refresh
 * token Garmin che scadono entro 14 giorni (OAuth2 PKCE 2.0 §3), e solo a
 * GARMIN_DIRECT_ENABLED=true. Il nome del percorso e' rimasto quello di prima
 * per non cambiare vercel.json.
 *
 * Le cancellazioni dell'account NON passano piu' da qui: le fa la coda delle
 * revoche, cron orario /api/cron/garmin-revoche (lib/garmin/revoche.ts), anche
 * a integrazione spenta (decisione di Matteo, GARMIN-POLAR.md §8.11.3).
 *
 * Auth: `Authorization: Bearer <CRON_SECRET>`; altrimenti 401. Senza
 * GARMIN_CLIENT_ID, GARMIN_CLIENT_SECRET o GARMIN_TOKEN_ENC_KEY: 503
 * `garmin_configurazione_incompleta`, senza database ne' rete. A flag spento:
 * 200 `{ rinnovi: "spento" }`, senza database ne' rete.
 */
import { gestisciCronCancellazioni } from "@/lib/garmin/cron";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request): Promise<Response> {
  return gestisciCronCancellazioni(req, { creaAdmin: () => createAdminClient() });
}
