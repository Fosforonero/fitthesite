/**
 * POST /api/v1/garmin/webhook/activities: CHIUSO (404).
 *
 * Correzione di produzione del 10/12/2026, separata dalla 194. Lo stub
 * precedente leggeva il corpo e, con GARMIN_WEBHOOK_SECRET impostato e una
 * credenziale valida, ne scriveva i primi 200 caratteri nei log di Vercel.
 * I dati Garmin (riepiloghi, sonno, allenamenti) non passano da Vercel: questa
 * route risponde 404 subito, come nella Fase 1 della 194.
 *
 * Il gestore non ha parametri: il corpo della richiesta non e' raggiungibile.
 * Nessun log, nessun database, nessuna variabile d'ambiente. La route resta
 * esplicita perche' senza di lei il percorso finirebbe nella route di Payload
 * `app/(payload)/api/[...slug]`. Guardia: ../dati-chiusi.test.ts.
 */
export const dynamic = "force-dynamic";

export function POST(): Response {
  return new Response(null, { status: 404, headers: { "cache-control": "no-store" } });
}
