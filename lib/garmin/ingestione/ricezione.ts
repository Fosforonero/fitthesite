/**
 * GARMIN-02: nucleo di ricezione delle notifiche push (prima dell'ACK).
 *
 * Ordine fisso:
 *   1. verifica del mittente (confine `VerificatoreMittente`): se il
 *      verificatore non ha bisogno del corpo decide PRIMA di leggerlo (in
 *      produzione `verificatoreReteGarmin`, oppure `NESSUN_VERIFICATORE` se
 *      manca il client ID): un rifiuto esce qui con 503 o 401 e il corpo
 *      non viene letto;
 *   2. limite di dimensione (Content-Length e lettura a flusso con tetto);
 *   3. JSON e forma: un oggetto con la sola lista del tipo atteso;
 *   4. divisione per utente Garmin, tetto per voce e per numero di voci;
 *   5. ricevuta DUREVOLE (`garmin_ing_ricevi`, una transazione);
 *   6. solo ora la risposta 200.
 * Se il punto 5 fallisce la risposta e' 503: Garmin ritenta e nulla e'
 * considerato accettato. Dopo la risposta non resta lavoro in memoria:
 * l'elaborazione e' del worker (`worker.ts`), che legge dal database.
 *
 * Il deposito e' creato solo DOPO la verifica: un mittente non verificato non
 * provoca nemmeno la creazione del client del database.
 *
 * Log: solo codici e conteggi. Mai corpo, ID Garmin, valori o header.
 */
import crypto from "node:crypto";

import { rispostaErrore, rispostaJson } from "../http";
import { logGarmin } from "../registro";
import type { DepositoIngestione, VoceDaRicevere } from "./deposito-ingestione";
import { isTipoNotifica, type TipoNotifica } from "./normalizza";
import type { EsitoVerifica, VerificatoreMittente } from "./verificatore";

export const LIMITI_RICEZIONE = {
  /** Sotto il limite di corpo delle funzioni della piattaforma (4,5 MB). */
  corpoMaxByte: 4 * 1024 * 1024,
  vociMax: 1000,
  voceMaxByte: 512 * 1024,
} as const;

export type DipendenzeRicezione = {
  verificatore: VerificatoreMittente;
  deposito: () => DepositoIngestione;
  ora: () => Date;
  /**
   * 27/11/2026: dopo una deregistrazione SALVATA, chiude le revoche pendenti
   * di quegli utenti Garmin (la registrazione non c'e' piu': OAuth2 PKCE 2.0
   * §7). Facoltativa; un suo errore non cambia l'ACK (la ricevuta e' gia'
   * persistita) e la riga si chiudera' comunque al tentativo dopo (404/401).
   */
  chiudiRevoche?: (garminUserIds: string[], ora: Date) => Promise<number>;
};

const RE_UTENTE_GARMIN = /^[A-Za-z0-9-]{1,128}$/;

class CorpoTroppoGrande extends Error {}

async function leggiConTetto(req: Request, max: number): Promise<Uint8Array> {
  const dichiarata = req.headers.get("content-length");
  if (dichiarata !== null && /^\d+$/.test(dichiarata) && Number(dichiarata) > max) {
    throw new CorpoTroppoGrande();
  }
  if (!req.body) return new Uint8Array(0);
  const lettore = req.body.getReader();
  const pezzi: Uint8Array[] = [];
  let totale = 0;
  for (;;) {
    const { done, value } = await lettore.read();
    if (done) break;
    totale += value.byteLength;
    if (totale > max) {
      await lettore.cancel().catch(() => {});
      throw new CorpoTroppoGrande();
    }
    pezzi.push(value);
  }
  const out = new Uint8Array(totale);
  let i = 0;
  for (const p of pezzi) {
    out.set(p, i);
    i += p.byteLength;
  }
  return out;
}

function aggiungi(c: Record<string, number>, motivo: string) {
  c[motivo] = (c[motivo] ?? 0) + 1;
}

/** Divide la lista per voce. Le voci non valide sono solo contate. */
export function dividiVoci(tipo: TipoNotifica, j: unknown):
  { voci: VoceDaRicevere[]; scartate: Record<string, number> } | null {
  if (!j || typeof j !== "object" || Array.isArray(j)) return null;
  const chiavi = Object.keys(j as Record<string, unknown>);
  if (chiavi.length !== 1 || chiavi[0] !== tipo) return null;
  const lista = (j as Record<string, unknown>)[tipo];
  if (!Array.isArray(lista) || lista.length > LIMITI_RICEZIONE.vociMax) return null;

  const voci: VoceDaRicevere[] = [];
  const scartate: Record<string, number> = {};
  for (const it of lista) {
    if (!it || typeof it !== "object" || Array.isArray(it)) {
      aggiungi(scartate, "voce_non_oggetto");
      continue;
    }
    const u = (it as Record<string, unknown>).userId;
    if (typeof u !== "string" || !RE_UTENTE_GARMIN.test(u)) {
      aggiungi(scartate, "utente_assente");
      continue;
    }
    if (Buffer.byteLength(JSON.stringify(it)) > LIMITI_RICEZIONE.voceMaxByte) {
      aggiungi(scartate, "voce_troppo_grande");
      continue;
    }
    voci.push({ garminUserId: u, corpo: it });
  }
  return { voci, scartate };
}

export async function riceviNotifica(
  tipo: TipoNotifica,
  req: Request,
  d: DipendenzeRicezione,
): Promise<Response> {
  if (!isTipoNotifica(tipo)) return rispostaErrore("notifica_non_valida");

  // 1. Mittente, prima del corpo quando possibile.
  if (!d.verificatore.richiedeCorpo) {
    const v = await d.verificatore.verifica({ intestazioni: req.headers, corpo: null });
    logVerifica(tipo, d.verificatore, v);
    if (!v.ok) return rifiutoMittente(tipo, v.motivo);
  }

  // 2. Dimensione.
  let grezzo: Uint8Array;
  try {
    grezzo = await leggiConTetto(req, LIMITI_RICEZIONE.corpoMaxByte);
  } catch (e) {
    if (e instanceof CorpoTroppoGrande) {
      logGarmin("notifica_rifiutata", { tipo: tipoLog(tipo), motivo: "corpo_troppo_grande" });
      return rispostaErrore("corpo_troppo_grande");
    }
    logGarmin("notifica_rifiutata", { tipo: tipoLog(tipo), motivo: "lettura_fallita" });
    return rispostaErrore("notifica_non_valida");
  }

  if (d.verificatore.richiedeCorpo) {
    const v = await d.verificatore.verifica({ intestazioni: req.headers, corpo: grezzo });
    logVerifica(tipo, d.verificatore, v);
    if (!v.ok) return rifiutoMittente(tipo, v.motivo);
  }

  // 3-4. JSON, forma, voci.
  let j: unknown;
  try {
    j = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(grezzo));
  } catch {
    logGarmin("notifica_rifiutata", { tipo: tipoLog(tipo), motivo: "json_non_valido" });
    return rispostaErrore("notifica_non_valida");
  }
  const diviso = dividiVoci(tipo, j);
  if (!diviso) {
    logGarmin("notifica_rifiutata", { tipo: tipoLog(tipo), motivo: "forma_non_valida" });
    return rispostaErrore("notifica_non_valida");
  }

  // 5. Ricevuta durevole. Nessun ACK prima del commit.
  const hash = crypto.createHash("sha256").update(grezzo).digest("hex");
  try {
    const r = await d.deposito().ricevi(tipo, hash, grezzo.byteLength, diviso.voci, diviso.scartate, d.ora());
    const scartate = Object.values(r.scartate).reduce((a, b) => a + b, 0);
    logGarmin("notifica_ricevuta", { tipo: tipoLog(tipo), esito: r.esito, accodate: r.accodate, scartate });
    if (tipo === "deregistrations" && d.chiudiRevoche && diviso.voci.length > 0) {
      try {
        const chiuse = await d.chiudiRevoche([...new Set(diviso.voci.map((v) => v.garminUserId))], d.ora());
        if (chiuse > 0) logGarmin("revoche_deregistrate", { chiuse });
      } catch {
        logGarmin("revoche_deregistrate_non_chiuse");
      }
    }
    // 6. ACK.
    return rispostaJson(200, { esito: r.esito });
  } catch {
    logGarmin("notifica_non_persistita", { tipo: tipoLog(tipo) });
    return rispostaErrore("ricevuta_non_persistita");
  }
}

/**
 * Tipo per i log: in minuscolo, come in lib/garmin/webhook.ts. Il registro
 * accetta solo codici `[a-z_]` e trasformerebbe `userPermissionsChange` in
 * «redatto», rendendo illeggibili i log di quel webhook.
 */
function tipoLog(tipo: TipoNotifica): string {
  return tipo.toLowerCase();
}

/**
 * 193: esito del verificatore in una riga, per leggere la prova in
 * produzione. Solo codici: meccanismo, ok/rifiutato, motivo e dettaglio, per
 * un mittente accettato l'INDICE della rete pubblicata di appartenenza e, se
 * il verificatore la fornisce, la diagnosi di `garmin-client-id` come due
 * booleani (`client_id_presente`, `client_id_uguale`).
 * Mai l'indirizzo, il client ID o altri header.
 */
function logVerifica(tipo: TipoNotifica, verificatore: VerificatoreMittente, v: EsitoVerifica): void {
  const diagnosi: Record<string, boolean> = v.clientId
    ? { client_id_presente: v.clientId.presente === true, client_id_uguale: v.clientId.uguale === true }
    : {};
  if (v.ok) {
    logGarmin("verifica_mittente", {
      tipo: tipoLog(tipo), meccanismo: String(verificatore.meccanismo), esito: "ok",
      ...(typeof v.rete === "number" ? { rete_indice: v.rete } : {}),
      ...diagnosi,
    });
  } else {
    logGarmin("verifica_mittente", {
      tipo: tipoLog(tipo), meccanismo: String(verificatore.meccanismo), esito: "rifiutato", motivo: v.motivo,
      ...(v.dettaglio ? { dettaglio: v.dettaglio } : {}),
      ...diagnosi,
    });
  }
}

function rifiutoMittente(tipo: TipoNotifica, motivo: string): Response {
  logGarmin("webhook_rifiutato", { tipo: tipoLog(tipo), motivo });
  // Nessun meccanismo: 503 (Garmin ritenta, nulla e' accettato). Mittente
  // verificabile ma non valido: 401.
  return motivo === "mittente_non_valido"
    ? rispostaErrore("mittente_non_valido")
    : rispostaErrore("ingestione_non_attiva");
}
