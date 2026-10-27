/**
 * POST /api/v1/garmin/webhook/activities
 *
 * Ricezione NON attiva. Risponde 503 senza leggere il corpo (vedi
 * lib/garmin/webhook.ts). Il nucleo dell'Incremento B esiste ed e' provato in
 * locale, ma resta irraggiungibile finche' il meccanismo di autenticita' del
 * mittente non e' confermato da Garmin e implementato.
 */
import { verificaRicezioneGarmin } from "@/lib/garmin/webhook";

export const dynamic = "force-dynamic";

// La richiesta arriva al nucleo, ma il verificatore di produzione la rifiuta
// prima di leggere il corpo (GARMIN-02, lib/garmin/ingestione/verificatore.ts).
export async function POST(req?: Request): Promise<Response> {
  return verificaRicezioneGarmin("activities", req);
}
