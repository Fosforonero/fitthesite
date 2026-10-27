/**
 * GET /api/v1/garmin/data?dal=AAAA-MM-GG&al=AAAA-MM-GG: dati Garmin diretti
 * del proprietario del JWT (contratto GARMIN-02 v1.1, aggiunta compatibile).
 * A flag spento `garmin_non_disponibile` senza alcuna chiamata esterna.
 * Finche' la ricezione pubblica e' spenta non esiste alcun dato da leggere.
 */
import { dipendenzeGarmin } from "@/lib/garmin/dipendenze";
import { gestisciDati } from "@/lib/garmin/http";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<Response> {
  return gestisciDati(req, dipendenzeGarmin(() => createAdminClient()));
}
