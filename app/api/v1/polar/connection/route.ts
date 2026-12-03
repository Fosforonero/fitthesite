export const dynamic = "force-dynamic";

import { rispondiJson } from "@/lib/polar/cablaggio";
import { gestisciScollega, gestisciStato } from "@/lib/polar/gestori";

/**
 * Contratto 6.1: disponibilita' e stato. A flag spento, senza Authorization,
 * non chiama niente; con un JWT valido (193, 24/11) mostra una connessione
 * esistente con `disponibile:false`.
 */
export async function GET(req: Request): Promise<Response> {
  return rispondiJson("stato", gestisciStato, req);
}

/** Contratto 6.7: scollegamento con esito di revoca onesto (anche a integrazione spenta, 24/11). */
export async function DELETE(req: Request): Promise<Response> {
  return rispondiJson("scollega", gestisciScollega, req);
}
