/**
 * GET    /api/v1/garmin/connection  disponibilita' + stato (contratto GARMIN-01 v1 §5.1)
 * DELETE /api/v1/garmin/connection  scollegamento con revoca remota (§5.7)
 *
 * JWT FitMesh obbligatorio a flag acceso; a flag spento GET risponde
 * `non_disponibile` senza JWT e DELETE `garmin_non_disponibile`.
 * 193 (24/11): a integrazione spenta (flag o configurazione), con un JWT
 * valido e una connessione esistente, GET la mostra (`disponibile:false`) e
 * DELETE la chiude (mai 503): vedi `lib/garmin/http.ts`.
 */
import { dipendenzeGarmin } from "@/lib/garmin/dipendenze";
import { gestisciScollegamento, gestisciStato } from "@/lib/garmin/http";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const deps = () => dipendenzeGarmin(() => createAdminClient());

export async function GET(req: Request): Promise<Response> {
  return gestisciStato(req, deps());
}

export async function DELETE(req: Request): Promise<Response> {
  return gestisciScollegamento(req, deps());
}
