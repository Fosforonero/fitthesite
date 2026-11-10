export const dynamic = "force-dynamic";

import { rispondiJson } from "@/lib/polar/cablaggio";
import { gestisciScollega, gestisciStato } from "@/lib/polar/gestori";

/** Contratto 6.1: disponibilita' e stato. A flag spento non chiama niente. */
export async function GET(req: Request): Promise<Response> {
  return rispondiJson("stato", gestisciStato, req);
}

/** Contratto 6.7: scollegamento con esito di revoca onesto. */
export async function DELETE(req: Request): Promise<Response> {
  return rispondiJson("scollega", gestisciScollega, req);
}
