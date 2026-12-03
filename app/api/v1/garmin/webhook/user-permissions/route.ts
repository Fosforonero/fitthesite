/**
 * POST /api/v1/garmin/webhook/user-permissions
 *
 * Evento d'account Garmin: cambio dei permessi concessi dall'utente (userPermissionsChange). All'elaborazione si aggiornano i permessi; i dati di un tipo non piu' permesso si scartano.
 *
 * Cancelli, tutti prima del corpo (vedi lib/garmin/webhook.ts): flag del
 * collegamento, credenziali complete (194, 3/12/2026: evento d'account senza
 * dati salute, NON fermato da `GARMIN_INGESTIONE_ENABLED`), verificatore per rete pubblicata da Garmin (HA/AA
 * 2.1 §4: `x-forwarded-for`, sovrascritto da Vercel, uguale a
 * `x-vercel-forwarded-for` e dentro GARMIN_PUSH_CIDR). Con un cancello
 * chiuso la risposta e' 503 o 401, senza leggere il corpo e senza creare il
 * client del database. `NESSUN_VERIFICATORE` resta solo senza client ID.
 * Il client service_role e' passato qui perche' il suo uso resti visibile in
 * route.ts (scripts/check-mobile-routes.mjs, ADMIN_ALLOWLIST); il nucleo lo
 * crea solo dopo una verifica del mittente riuscita.
 */
import { verificaRicezioneGarmin } from "@/lib/garmin/webhook";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  return verificaRicezioneGarmin("userPermissionsChange", req, () => createAdminClient());
}
