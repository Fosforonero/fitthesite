/**
 * POST /api/v1/oauth/garmin/exchange: RITIRATA (GARMIN-01).
 *
 * La versione precedente era pubblica (nessun JWT FitMesh), accettava un
 * verifier PKCE opzionale e restituiva al chiamante il corpo delle risposte
 * Garmin. Scambio e rinnovo ora avvengono solo dentro il backend
 * (lib/garmin/servizio.ts), dietro le route autenticate /api/v1/garmin/connection/*.
 * Questa route non legge il corpo e non chiama nessuno.
 */
import { rispostaErrore } from "@/lib/garmin/http";

export const dynamic = "force-dynamic";

export async function POST(): Promise<Response> {
  return rispostaErrore("endpoint_ritirato");
}
