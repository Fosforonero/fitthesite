/**
 * POST /api/v1/garmin/connection/cancel: annullamento delle transazioni aperte (§5.3).
 * Contratto GARMIN-01 v1. JWT FitMesh obbligatorio; a flag spento
 * `garmin_non_disponibile` senza alcuna chiamata esterna.
 */
import { dipendenzeGarmin } from "@/lib/garmin/dipendenze";
import { gestisciAnnullamento } from "@/lib/garmin/http";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  return gestisciAnnullamento(req, dipendenzeGarmin(() => createAdminClient()));
}
