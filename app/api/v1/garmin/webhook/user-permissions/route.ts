/**
 * POST /api/v1/garmin/webhook/user-permissions
 *
 * Evento d'account Garmin: cambio dei permessi concessi dall'utente (userPermissionsChange). All'elaborazione si aggiornano i permessi; i dati di un tipo non piu' permesso si scartano.
 *
 * Ricezione NON attiva finche' il verificatore di produzione e'
 * `NESSUN_VERIFICATORE`: risponde 503 `ingestione_non_attiva` senza leggere il
 * corpo e senza creare il client del database (vedi lib/garmin/webhook.ts).
 * Il client service_role e' passato qui perche' il suo uso resti visibile in
 * route.ts (scripts/check-mobile-routes.mjs, ADMIN_ALLOWLIST); il nucleo lo
 * crea solo dopo una verifica del mittente riuscita.
 */
import { verificaRicezioneGarmin } from "@/lib/garmin/webhook";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function POST(req?: Request): Promise<Response> {
  return verificaRicezioneGarmin("userPermissionsChange", req, () => createAdminClient());
}
