/**
 * GARMIN-02: regole di RIFERIMENTO per la deduplica fra Garmin diretto e le
 * copie Garmin che arrivano da Health Connect (Android) o HealthKit (iOS).
 *
 * La fusione vive nell'app: questo modulo e' la specifica eseguibile che il
 * mandato APP chiede di replicare, con le stesse fixture. Non e' chiamato da
 * nessuna route.
 *
 * Principi:
 *   1. Per metrica giornaliera e giorno si sceglie UNA lettura, mai una somma.
 *   2. Una lettura e' «copia di Garmin» solo se la sua ORIGINE e' Garmin
 *      Connect (pacchetto Health Connect / bundle HealthKit). La vicinanza
 *      temporale da sola non prova nulla.
 *   3. Origine assente o generica = NON DISTINGUIBILE: non si somma alla
 *      lettura diretta e non si cancella; resta segnalata.
 *   4. Allenamenti: una copia si abbina a una sessione diretta solo con
 *      origine Garmin E inizio e durata compatibili E tipo compatibile. Una
 *      sessione di un'altra origine che si sovrappone resta distinta. Una copia
 *      compatibile con piu' sessioni dirette, o una seconda copia di una
 *      sessione gia' abbinata, e' non distinguibile (mai «distinta»).
 *   5. Gli allenamenti non si sommano ai totali giornalieri (gia' inclusi).
 *
 * Gli identificativi di origine qui sotto sono quelli pubblici delle app
 * Garmin Connect: DA VERIFICARE sui dispositivi di prova prima di affidarvisi
 * (un'origine diversa, per esempio un'app intermedia, rende la copia non
 * distinguibile, non «distinta»).
 */

export type Percorso = "garmin_direct" | "health_connect" | "healthkit";

export const ORIGINI_GARMIN: Readonly<Record<Exclude<Percorso, "garmin_direct">, readonly string[]>> = {
  health_connect: ["com.garmin.android.apps.connectmobile"],
  healthkit: ["com.garmin.connect.mobile"],
};

export type Classificazione = "copia_garmin" | "fonte_distinta" | "non_distinguibile";

export type Lettura = {
  id: string;
  percorso: Percorso;
  /** Pacchetto Health Connect o bundle HealthKit; null se sconosciuto. */
  origine: string | null;
};

export function classificaOrigine(l: Lettura): Classificazione | "diretta" {
  if (l.percorso === "garmin_direct") return "diretta";
  const o = (l.origine ?? "").trim();
  if (!o) return "non_distinguibile";
  return ORIGINI_GARMIN[l.percorso].includes(o) ? "copia_garmin" : "fonte_distinta";
}

// ── Metriche giornaliere ────────────────────────────────────────────────────

export type LetturaGiornaliera = Lettura & { metrica: string; giorno: string; valore: number | null };

export type SceltaGiornaliera = {
  metrica: string;
  giorno: string;
  /** La lettura Garmin scelta per questa metrica e giorno (diretta se c'e'). */
  sceltaGarmin: string | null;
  /** Copie Garmin escluse perche' gia' rappresentate. */
  copieEscluse: string[];
  /** Fonti distinte: restano per la fusione dell'app (che ne sceglie una). */
  fontiDistinte: string[];
  /** Non distinguibili: non sommate e non cancellate, da segnalare. */
  nonDistinguibili: string[];
};

export function deduplicaGiornaliere(letture: readonly LetturaGiornaliera[]): SceltaGiornaliera[] {
  const gruppi = new Map<string, LetturaGiornaliera[]>();
  for (const l of letture) {
    const k = `${l.metrica}|${l.giorno}`;
    gruppi.set(k, [...(gruppi.get(k) ?? []), l]);
  }
  const out: SceltaGiornaliera[] = [];
  for (const lista of gruppi.values()) {
    const dirette = lista.filter((l) => classificaOrigine(l) === "diretta" && l.valore !== null);
    const copie = lista.filter((l) => classificaOrigine(l) === "copia_garmin");
    const scelta = dirette[0] ?? copie.find((c) => c.valore !== null) ?? null;
    out.push({
      metrica: lista[0].metrica,
      giorno: lista[0].giorno,
      sceltaGarmin: scelta?.id ?? null,
      copieEscluse: copie.filter((c) => c.id !== scelta?.id).map((c) => c.id).sort(),
      fontiDistinte: lista.filter((l) => classificaOrigine(l) === "fonte_distinta").map((l) => l.id).sort(),
      nonDistinguibili: lista.filter((l) => classificaOrigine(l) === "non_distinguibile").map((l) => l.id).sort(),
    });
  }
  return out.sort((a, b) => a.giorno.localeCompare(b.giorno) || a.metrica.localeCompare(b.metrica));
}

// ── Allenamenti ─────────────────────────────────────────────────────────────

export type Sessione = Lettura & { inizioS: number; durataS: number; tipo: string | null };

export const TOLLERANZA_ALLENAMENTI = {
  inizioS: 120,
  /** Scarto di durata ammesso: il maggiore fra 120 s e il 10%. */
  durataS: 120,
  durataFrazione: 0.1,
} as const;

/**
 * Tipi compatibili: uguali, o uno dei due sconosciuto. Le tabelle di
 * corrispondenza fra i tipi Garmin, Health Connect e HealthKit vanno scritte
 * nell'app; finche' mancano, tipi entrambi noti e diversi NON si abbinano.
 */
function tipiCompatibili(a: string | null, b: string | null): boolean {
  return a === null || b === null || a === b;
}

function compatibili(d: Sessione, c: Sessione): boolean {
  const scartoDurata = Math.max(TOLLERANZA_ALLENAMENTI.durataS, TOLLERANZA_ALLENAMENTI.durataFrazione * d.durataS);
  return Math.abs(d.inizioS - c.inizioS) <= TOLLERANZA_ALLENAMENTI.inizioS
    && Math.abs(d.durataS - c.durataS) <= scartoDurata
    && tipiCompatibili(d.tipo, c.tipo);
}

export type EsitoAllenamenti = {
  /** copia -> sessione diretta che la rappresenta */
  abbinate: Record<string, string>;
  distinte: string[];
  nonDistinguibili: string[];
};

export function abbinaAllenamenti(dirette: readonly Sessione[], altre: readonly Sessione[]): EsitoAllenamenti {
  const out: EsitoAllenamenti = { abbinate: {}, distinte: [], nonDistinguibili: [] };
  const usate = new Set<string>();
  const ordinate = [...altre].sort((a, b) => a.inizioS - b.inizioS || a.id.localeCompare(b.id));
  for (const c of ordinate) {
    const cls = classificaOrigine(c);
    if (cls === "fonte_distinta") {
      out.distinte.push(c.id);
      continue;
    }
    // Le candidate sono TUTTE le sessioni dirette compatibili, anche quelle
    // gia' abbinate: una copia in piu' della stessa sessione non deve
    // diventare una lettura distinta (conteggio doppio).
    const candidate = dirette.filter((d) => compatibili(d, c));
    if (cls === "copia_garmin" && candidate.length === 1 && !usate.has(candidate[0].id)) {
      out.abbinate[c.id] = candidate[0].id;
      usate.add(candidate[0].id);
    } else if (candidate.length === 0) {
      // Nessuna sessione diretta compatibile (es. copia Garmin di prima del
      // collegamento, o origine ignota senza sovrapposizioni): lettura vera.
      out.distinte.push(c.id);
    } else {
      // Origine ignota compatibile con una sessione diretta, copia Garmin
      // compatibile con piu' sessioni, o seconda copia di una sessione gia'
      // abbinata: non si decide sulla sola vicinanza, mai sommata.
      out.nonDistinguibili.push(c.id);
    }
  }
  out.distinte.sort();
  out.nonDistinguibili.sort();
  return out;
}
