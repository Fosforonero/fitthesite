/**
 * GARMIN-02: controlli locali di provenienza per AI ed esportazioni.
 *
 * PROPOSTA TECNICA, non perimetro legale approvato. La licenza Garmin
 * (Rev. H §15.10-§15.11, parafrasi) richiede trasparenza e consenso esplicito
 * per l'elaborazione con sistemi di intelligenza artificiale e vieta usi dei
 * dati di provenienza Garmin, e dei derivati, per addestrare o valutare
 * modelli. Finche' Matteo non decide il perimetro, la regola tecnica e':
 * NESSUN dato Garmin diretto, ne' derivato da esso, entra in «Condividi con
 * AI» o in un'esportazione verso terzi. La regola segue la provenienza anche
 * dopo una fusione: un valore calcolato da piu' fonti che include Garmin
 * diretto porta `derivataDa: ["garmin_direct", ...]` ed e' escluso.
 *
 * Nel backend oggi non esiste un percorso AI o di esportazione che legga i
 * dati Garmin (lo schema `garmin_privato` e' raggiungibile solo dalle funzioni
 * garmin_*; un test lo verifica). Il controllo vero va nell'app, dove vivono
 * «Condividi con AI» e il CSV: questo modulo e' il riferimento eseguibile.
 */

export const FONTE_GARMIN_DIRETTA = "garmin_direct" as const;

export type Provenienza = {
  fonte: string;
  derivataDa?: readonly string[];
};

export class ErroreProvenienza extends Error {
  constructor(public readonly percorso: string) {
    super("dato_garmin_diretto_non_ammesso");
    this.name = "ErroreProvenienza";
  }
}

export function contieneGarminDiretto(p: Provenienza | null | undefined): boolean {
  if (!p) return false;
  return p.fonte === FONTE_GARMIN_DIRETTA || (p.derivataDa ?? []).includes(FONTE_GARMIN_DIRETTA);
}

/** Provenienza di un valore calcolato da piu' letture (transitiva). */
export function derivaProvenienza(...fonti: Provenienza[]): Provenienza {
  const tutte = new Set<string>();
  for (const f of fonti) {
    tutte.add(f.fonte);
    for (const d of f.derivataDa ?? []) tutte.add(d);
  }
  tutte.delete("derivato");
  return { fonte: "derivato", derivataDa: [...tutte].sort() };
}

/**
 * Filtro per i percorsi AI/esportazione. `senzaProvenienza: "escludi"` (il
 * default) tratta un record senza provenienza come non ammesso: chiusura per
 * difetto. Se l'app decidera' diversamente per le altre fonti, sara' una
 * scelta esplicita del chiamante.
 */
export function filtraPerAiEsportazione<T extends { provenienza?: Provenienza | null }>(
  righe: readonly T[],
  opz: { senzaProvenienza?: "escludi" | "ammetti" } = {},
): { ammesse: T[]; escluse: number } {
  const senza = opz.senzaProvenienza ?? "escludi";
  const ammesse: T[] = [];
  let escluse = 0;
  for (const r of righe) {
    if (!r.provenienza ? senza === "escludi" : contieneGarminDiretto(r.provenienza)) escluse += 1;
    else ammesse.push(r);
  }
  return { ammesse, escluse };
}

/**
 * Guardia da mettere sull'ultimo passo prima di un invio AI o di
 * un'esportazione: cerca in profondita' qualunque provenienza Garmin diretta.
 */
export function assertNessunDatoGarminDiretto(payload: unknown, percorso = "$"): void {
  if (Array.isArray(payload)) {
    payload.forEach((v, i) => assertNessunDatoGarminDiretto(v, `${percorso}[${i}]`));
    return;
  }
  if (!payload || typeof payload !== "object") return;
  const o = payload as Record<string, unknown>;
  const p = o.provenienza;
  if (p && typeof p === "object" && contieneGarminDiretto(p as Provenienza)) {
    throw new ErroreProvenienza(percorso);
  }
  // Forme in linea: provenienza stesa nel record (`...derivaProvenienza(...)`)
  // e letture della deduplica, dove il campo si chiama `percorso`.
  if (o.fonte === FONTE_GARMIN_DIRETTA || o.percorso === FONTE_GARMIN_DIRETTA) {
    throw new ErroreProvenienza(percorso);
  }
  if (Array.isArray(o.derivataDa) && o.derivataDa.includes(FONTE_GARMIN_DIRETTA)) {
    throw new ErroreProvenienza(percorso);
  }
  for (const [k, v] of Object.entries(o)) assertNessunDatoGarminDiretto(v, `${percorso}.${k}`);
}
