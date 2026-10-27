/**
 * POST /api/v1/garmin/webhook/activities
 *
 * GARMIN-01: ricezione NON attiva. Risponde 503 senza leggere il corpo (vedi
 * lib/garmin/webhook.ts). La ricezione reale arriva con l'Incremento B, dopo
 * la prova del meccanismo di autenticita' del mittente.
 */
import { verificaRicezioneGarmin } from "@/lib/garmin/webhook";

export const dynamic = "force-dynamic";

// Il parametro c'e' solo per la firma Next.js: la richiesta non viene letta.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function POST(_req?: Request): Promise<Response> {
  return verificaRicezioneGarmin("activities");
}
