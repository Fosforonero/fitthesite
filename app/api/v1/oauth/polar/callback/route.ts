export const dynamic = "force-dynamic";

import { rispondiPagina } from "@/lib/polar/cablaggio";
import { gestisciCallback } from "@/lib/polar/gestori";

/**
 * Contratto 6.4: redirect registrato in Polar (operazione esterna E1), nel
 * browser, SENZA JWT. Mai `code` o `state` nel deep link verso l'app.
 */
export async function GET(req: Request): Promise<Response> {
  return rispondiPagina("callback", gestisciCallback, req);
}
