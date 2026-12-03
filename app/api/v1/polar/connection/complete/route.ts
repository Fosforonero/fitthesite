export const dynamic = "force-dynamic";

import { rispondiJson } from "@/lib/polar/cablaggio";
import { gestisciCompleta } from "@/lib/polar/gestori";

/** Contratto 6.5. */
export async function POST(req: Request): Promise<Response> {
  return rispondiJson("completa", gestisciCompleta, req);
}
