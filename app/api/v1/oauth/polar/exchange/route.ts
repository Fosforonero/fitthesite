/**
 * POST /api/v1/oauth/polar/exchange: RITIRATO (11/11/2026).
 *
 * Restituiva il token Polar a chiunque presentasse un `code` (niente JWT,
 * niente PKCE, nessun legame con l'utente FitMesh). Il collegamento Polar passa
 * solo dal backend `/api/v1/polar/*` (lib/polar): il codice resta sul server,
 * cifrato, e lo scambia soltanto chi ha avviato la transazione con il proprio
 * JWT.
 *
 * Risposta costante: 410 `endpoint_ritirato`. Nessuna variabile letta,
 * nessuna chiamata di rete, nessun log. La 191 pubblicata non raggiunge questa
 * route (Polar «In arrivo»); la 192 usa `/api/v1/polar`.
 *
 * Non rimettere qui uno scambio: un'altra via che consegna token a un client
 * riaprirebbe il rilievo R1 della revisione del 10/11/2026.
 */
export const dynamic = "force-dynamic";

export async function POST(_richiesta: Request): Promise<Response> {
  void _richiesta; // mai letta: nessun campo della richiesta conta
  return new Response(JSON.stringify({ error: "endpoint_ritirato" }), {
    status: 410,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}
