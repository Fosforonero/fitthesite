export const dynamic = "force-dynamic";

import { rispondiJson } from "@/lib/polar/cablaggio";
import { gestisciAvvio } from "@/lib/polar/gestori";

/** Contratto 6.2. */
export async function POST(req: Request): Promise<Response> {
  return rispondiJson("avvio", gestisciAvvio, req);
}
