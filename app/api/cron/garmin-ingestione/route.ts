/**
 * GET /api/cron/garmin-ingestione: turni del worker dell'ingestione Garmin
 * (lease, retry, deduplica e regole di versione nel database) e pulizia a
 * scadenza. Vedi lib/garmin/cron.ts e lib/garmin/ingestione/worker.ts.
 *
 * Auth: `Authorization: Bearer <CRON_SECRET>`; altrimenti 401.
 * A `GARMIN_DIRECT_ENABLED` diverso da "true": 503 senza toccare il database.
 * Registrato in vercel.json ogni 10 minuti (piano Pro). A flag spento ogni
 * esecuzione risponde 503 senza database: e' cosi' che resta spento.
 */
import { depositoCronIngestione, gestisciCronIngestione } from "@/lib/garmin/cron";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request): Promise<Response> {
  return gestisciCronIngestione(req, { deposito: depositoCronIngestione(() => createAdminClient()) });
}
