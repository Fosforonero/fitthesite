/**
 * Revoche presso Polar dopo la cancellazione di una connessione con token
 * (revisione del 10/11, rilievo R3; licenza AccessLink 3.3).
 *
 * La cancellazione dell'account (delete_current_user dall'app,
 * gdpr_process_deletions dal cron del sito) toglie la riga di
 * `polar_connessioni` in cascata. Il trigger della migration copia prima i
 * testi cifrati in `polar_revoche_pendenti`; qui la coda si svuota:
 * DELETE /v3/users/{id} presso Polar con il token dell'utente, poi la voce si
 * cancella.
 *
 * Esiti per voce:
 *  - Polar conferma (2xx): voce chiusa;
 *  - Polar non riconosce piu' il token (401/403/404): non c'e' piu' nulla da
 *    revocare con queste credenziali; voce chiusa (`non_confermabile`);
 *  - rete, limite, 5xx, risposta anomala: voce rinviata (+1 tentativo); su
 *    `limite` il giro si ferma;
 *  - testo cifrato che non si apre (chiave cambiata o configurata male): voce
 *    RINVIATA, mai cancellata: con la chiave giusta si potra' ancora revocare.
 *
 * Mai un token, un id Polar o un testo di Polar nei conti restituiti o nei log.
 */
import type { ClientAccessLink } from "./accesslink";
import { decifra } from "./custodia";
import { aadToken, aadUid } from "./gestori";
import type { CodaRevoche } from "./store";

export interface ContiRevoche {
  esaminate: number;
  confermate: number;
  nonConfermabili: number;
  rinviate: number;
  /** true se il giro si e' fermato per il limite di richieste di Polar. */
  fermatoPerLimite: boolean;
}

/** Al piu' tante voci per giro: il limite di Polar e' per client, non per utente. */
export const REVOCHE_PER_GIRO = 50;

export async function svuotaRevoche(d: {
  coda: CodaRevoche;
  polar: ClientAccessLink;
  chiave: Buffer;
  chiavePrecedente?: Buffer;
  adesso: () => Date;
  quante?: number;
}): Promise<ContiRevoche> {
  const conti: ContiRevoche = {
    esaminate: 0,
    confermate: 0,
    nonConfermabili: 0,
    rinviate: 0,
    fermatoPerLimite: false,
  };
  const portachiavi = { corrente: d.chiave, precedente: d.chiavePrecedente };
  const voci = await d.coda.revochePendenti(d.quante ?? REVOCHE_PER_GIRO);
  for (const voce of voci) {
    conti.esaminate++;
    let accessToken: string;
    let polarUserId: string;
    try {
      accessToken = decifra(portachiavi, voce.tokenCifrato, aadToken(voce.userId));
      polarUserId = decifra(portachiavi, voce.polarUserIdCifrato, aadUid(voce.userId));
    } catch {
      await d.coda.revocaRinviata(voce, { adesso: d.adesso(), errore: "decifratura_fallita" });
      conti.rinviate++;
      continue;
    }
    const r = await d.polar.deregistraUtente(polarUserId, accessToken);
    if (r.ok) {
      await d.coda.revocaChiusa(voce.id);
      conti.confermate++;
      continue;
    }
    if (r.tipo === "non_autorizzato" || r.tipo === "non_consentito" || r.tipo === "non_trovato") {
      await d.coda.revocaChiusa(voce.id);
      conti.nonConfermabili++;
      continue;
    }
    await d.coda.revocaRinviata(voce, { adesso: d.adesso(), errore: `polar_${r.tipo}` });
    conti.rinviate++;
    if (r.tipo === "limite") {
      conti.fermatoPerLimite = true;
      break;
    }
  }
  return conti;
}
