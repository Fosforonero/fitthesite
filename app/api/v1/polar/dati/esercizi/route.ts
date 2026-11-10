export const dynamic = "force-dynamic";

import { rispondiJson } from "@/lib/polar/cablaggio";
import { gestisciEsercizi } from "@/lib/polar/gestori";

/** Contratto 6.8, categoria `esercizi`. */
export async function GET(req: Request): Promise<Response> {
  return rispondiJson("esercizi", gestisciEsercizi, req);
}
