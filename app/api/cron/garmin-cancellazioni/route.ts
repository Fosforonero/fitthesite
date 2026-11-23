/**
 * GET /api/cron/garmin-cancellazioni: revoca la registrazione Garmin degli
 * utenti con cancellazione dell'account richiesta, PRIMA che
 * gdpr_process_deletions cancelli auth.users (vedi
 * garmin_cancellazioni_da_revocare nella migrazione 20261027100000).
 *
 * Auth: `Authorization: Bearer <CRON_SECRET>`; altrimenti 401.
 * NON dipende da GARMIN_DIRECT_ENABLED (come polar-revoche): servono solo
 * GARMIN_CLIENT_ID, GARMIN_CLIENT_SECRET, GARMIN_TOKEN_ENC_KEY e la service
 * role; se mancano, 503 `garmin_configurazione_incompleta` senza database ne'
 * rete. Registrato in vercel.json una volta al giorno alle 03:15 UTC (piano Pro;
 * runbook GARMIN-RUNBOOK-ATTIVAZIONE.md, limite delle 24 ore).
 */
import { gestisciCronCancellazioni } from "@/lib/garmin/cron";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request): Promise<Response> {
  return gestisciCronCancellazioni(req, { creaAdmin: () => createAdminClient() });
}
