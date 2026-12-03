export const dynamic = "force-dynamic";

import { rispondiJson } from "@/lib/polar/cablaggio";
import { gestisciAnnulla } from "@/lib/polar/gestori";

/** Contratto 6.3. */
export async function POST(req: Request): Promise<Response> {
  return rispondiJson("annulla", gestisciAnnulla, req);
}
