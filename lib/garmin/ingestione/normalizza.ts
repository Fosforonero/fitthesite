/**
 * GARMIN-02: normalizzazione delle voci push Garmin.
 *
 * Fonti riservate, citate solo per sezione e parafrasate: Health API 2.0
 * §4.1, §5.1-§5.2, §6.1, §6.3; Activity API 2.0 §4.1, §5, §6.1; OAuth2 PKCE
 * 2.0 §7, §9.
 *
 * Regole che questo modulo garantisce (e che i test provano):
 *   - assente, fuori intervallo o di tipo sbagliato = `null`, MAI zero;
 *   - ogni valore di calorie porta il proprio ruolo; un totale che la fonte non
 *     fornisce non viene ricostruito; il valore degli allenamenti, che la fonte
 *     chiama «attivo» ma definisce comprensivo del basale, ha ruolo
 *     `non_dimostrato`;
 *   - la media FC dei dailies e' dichiarata dalla fonte sugli ultimi 7 giorni:
 *     resta tale, non diventa la media del giorno;
 *   - nessuna metrica HRV in questi tipi: niente conversioni dai bpm, niente
 *     etichette «notturno»;
 *   - istanti UTC in secondi e offset del dispositivo conservati come arrivano
 *     (l'offset non e' un fuso); la data della fonte (`calendarDate`) resta la
 *     data del riepilogo;
 *   - fasi del sonno sconosciute restano `sconosciuta`, mai leggero o veglia;
 *     con validazione OFF_WRIST le fasi non sono misurate (null);
 *   - i pisolini sono SOLO quelli che la fonte elenca come tali;
 *   - si conserva il minimo: nessun nome di attivita', nessuna coordinata,
 *     nessuna serie di campioni FC/SpO2/respirazione.
 */
import crypto from "node:crypto";

export type TipoRiepilogo = "dailies" | "sleeps" | "activities";
export type TipoNotifica = TipoRiepilogo | "deregistrations" | "userPermissionsChange";

export const TIPI_NOTIFICA: readonly TipoNotifica[] = [
  "dailies", "sleeps", "activities", "deregistrations", "userPermissionsChange",
];

export function isTipoNotifica(v: unknown): v is TipoNotifica {
  return typeof v === "string" && (TIPI_NOTIFICA as readonly string[]).includes(v);
}

/** Versione della forma normalizzata (cambia se cambia il significato). */
export const VERSIONE_NORMALIZZAZIONE = 1;

export type MotivoRifiuto =
  | "voce_non_oggetto"
  | "chiave_assente"
  | "data_fonte_assente"
  | "inizio_non_valido"
  | "durata_non_valida"
  | "permessi_non_validi"
  | "istante_non_valido"
  | "tipo_non_gestito";

export type RiepilogoNormalizzato = {
  esito: "ok";
  genere: "riepilogo";
  tipo: TipoRiepilogo;
  chiave: string;
  inizio_s: number;
  fine_s: number;
  offset_s: number | null;
  data_fonte: string | null;
  data_riferimento: string;
  rango: 1 | 2 | null;
  impronta: string;
  dati: Record<string, unknown>;
};

export type Normalizzata =
  | { esito: "rifiutata"; motivo: MotivoRifiuto }
  | RiepilogoNormalizzato
  | { esito: "ok"; genere: "deregistrazione" }
  | { esito: "ok"; genere: "permessi"; permessi: string[]; cambio_s: number };

type O = Record<string, unknown>;

// ── Lettori di campo: assente o non valido = null; il nome finisce in nv ────

const ISTANTE_MIN = 946_684_800; // 2000-01-01
const ISTANTE_MAX = 4_102_444_800; // 2100-01-01

function num(o: O, campo: string, min: number, max: number, nv: string[], intero = true): number | null {
  const v = o[campo];
  if (v === undefined || v === null) return null;
  if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max || (intero && !Number.isInteger(v))) {
    nv.push(campo);
    return null;
  }
  return v;
}

function bool(o: O, campo: string, nv: string[]): boolean | null {
  const v = o[campo];
  if (v === undefined || v === null) return null;
  if (typeof v !== "boolean") {
    nv.push(campo);
    return null;
  }
  return v;
}

const RE_CHIAVE = /^[A-Za-z0-9._:-]{1,128}$/;
function chiave(v: unknown): string | null {
  if (typeof v === "number" && Number.isInteger(v) && v >= 0) return String(v);
  return typeof v === "string" && RE_CHIAVE.test(v.trim()) ? v.trim() : null;
}

function dataIso(v: unknown): string | null {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v ? v : null;
}

function istante(v: unknown): number | null {
  if (typeof v !== "number" || !Number.isFinite(v)) return null;
  const s = Math.floor(v);
  return s >= ISTANTE_MIN && s <= ISTANTE_MAX ? s : null;
}

/** La fonte consente fino a 24 h di scarto dall'UTC. */
function offset(o: O, nv: string[]): number | null {
  return num(o, "startTimeOffsetInSeconds", -86_400, 86_400, nv);
}

/** Data locale del dispositivo all'istante dato (offset del dispositivo, non un fuso). */
export function dataLocale(inizioS: number, offsetS: number | null): string {
  return new Date((inizioS + (offsetS ?? 0)) * 1000).toISOString().slice(0, 10);
}

const RE_ETICHETTA = /^[A-Za-z_]{1,32}$/;
function etichetta(v: unknown, ammesse: readonly string[]): string | null {
  if (typeof v !== "string") return null;
  return ammesse.includes(v) ? v : "ALTRO";
}

function testoBreve(v: unknown, max = 64): string | null {
  if (typeof v !== "string") return null;
  const t = v.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return t && t.length <= max ? t : null;
}

// ── Impronta canonica ───────────────────────────────────────────────────────

function canonico(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonico);
  if (v && typeof v === "object") {
    const out: O = {};
    for (const k of Object.keys(v as O).sort()) out[k] = canonico((v as O)[k]);
    return out;
  }
  return v;
}

export function impronta(v: unknown): string {
  return crypto.createHash("sha256").update(JSON.stringify(canonico(v))).digest("hex");
}

function riepilogo(
  base: Omit<RiepilogoNormalizzato, "esito" | "genere" | "impronta">,
): RiepilogoNormalizzato {
  const { tipo, chiave: k, inizio_s, fine_s, offset_s, data_fonte, rango, dati } = base;
  return {
    esito: "ok",
    genere: "riepilogo",
    ...base,
    impronta: impronta({ tipo, chiave: k, inizio_s, fine_s, offset_s, data_fonte, rango, dati }),
  };
}

const rifiuta = (motivo: MotivoRifiuto): Normalizzata => ({ esito: "rifiutata", motivo });

// ── Dailies (Health API 2.0 §6.1) ───────────────────────────────────────────

/** Un giorno di monitoraggio puo' superare 24 h solo per il cambio d'ora. */
const DURATA_GIORNO_MAX_S = 25 * 3600;

function stress(o: O, campo: string, nv: string[]): number | null {
  const v = o[campo];
  // -1 = dati insufficienti per la fonte: non e' un livello.
  if (v === -1) return null;
  return num(o, campo, 1, 100, nv);
}

function normalizzaDaily(o: O): Normalizzata {
  const dataFonte = dataIso(o.calendarDate);
  if (!dataFonte) return rifiuta("data_fonte_assente");
  const inizio = istante(o.startTimeInSeconds);
  if (inizio === null) return rifiuta("inizio_non_valido");
  const nv: string[] = [];
  const durata = num(o, "durationInSeconds", 0, DURATA_GIORNO_MAX_S, nv);
  if (durata === null) return rifiuta("durata_non_valida");
  const off = offset(o, nv);

  const attive = num(o, "activeKilocalories", 0, 20_000, nv);
  const basali = num(o, "bmrKilocalories", 0, 20_000, nv);
  const calorie: O[] = [];
  if (attive !== null) calorie.push({ ruolo: "attive", kcal: attive, definizioneFonte: "esclude_basale" });
  if (basali !== null) calorie.push({ ruolo: "basali", kcal: basali, definizioneFonte: "metabolismo_basale" });

  const dati: O = {
    versioneNormalizzazione: VERSIONE_NORMALIZZAZIONE,
    periodoMonitoratoS: durata,
    passi: num(o, "steps", 0, 500_000, nv),
    spinteCarrozzina: num(o, "pushes", 0, 500_000, nv),
    distanzaM: num(o, "distanceInMeters", 0, 1_000_000, nv, false),
    distanzaSpinteM: num(o, "pushDistanceInMeters", 0, 1_000_000, nv, false),
    pianiSaliti: num(o, "floorsClimbed", 0, 10_000, nv),
    tempoAttivoS: num(o, "activeTimeInSeconds", 0, DURATA_GIORNO_MAX_S, nv),
    intensitaModerataS: num(o, "moderateIntensityDurationInSeconds", 0, DURATA_GIORNO_MAX_S, nv),
    intensitaVigorosaS: num(o, "vigorousIntensityDurationInSeconds", 0, DURATA_GIORNO_MAX_S, nv),
    // Nessun totale: la fonte fornisce solo attive e basali.
    calorie,
    frequenzaCardiaca: {
      minimaBpm: num(o, "minHeartRateInBeatsPerMinute", 20, 250, nv),
      massimaBpm: num(o, "maxHeartRateInBeatsPerMinute", 20, 250, nv),
      riposoBpm: num(o, "restingHeartRateInBeatsPerMinute", 20, 250, nv),
      // La fonte la definisce sugli ultimi 7 giorni, non sul giorno.
      media7GiorniBpm: num(o, "averageHeartRateInBeatsPerMinute", 20, 250, nv),
    },
    stress: {
      mediaLivello: stress(o, "averageStressLevel", nv),
      massimoLivello: stress(o, "maxStressLevel", nv),
      datiInsufficienti: o.averageStressLevel === -1,
    },
  };
  dati.campiNonValidi = nv.sort();
  return riepilogo({
    tipo: "dailies",
    chiave: dataFonte,
    inizio_s: inizio,
    fine_s: inizio + durata,
    offset_s: off,
    data_fonte: dataFonte,
    data_riferimento: dataFonte,
    rango: null,
    dati,
  });
}

// ── Sleeps (Health API 2.0 §6.3) ────────────────────────────────────────────

const VALIDAZIONI_SONNO = [
  "MANUAL", "DEVICE", "OFF_WRIST", "AUTO_TENTATIVE", "AUTO_FINAL", "AUTO_MANUAL",
  "ENHANCED_TENTATIVE", "ENHANCED_FINAL",
] as const;

/** Unica evidenza d'ordine che la fonte dichiara: finale dopo provvisorio. */
function rangoSonno(v: string | null): 1 | 2 | null {
  if (v === "AUTO_FINAL" || v === "ENHANCED_FINAL") return 2;
  if (v === "AUTO_TENTATIVE" || v === "ENHANCED_TENTATIVE") return 1;
  return null; // manuale, override dell'utente, sconosciuto: nessuna evidenza
}

const LIVELLI_NOTI: Record<string, string> = {
  deep: "profondo", light: "leggero", rem: "rem", awake: "veglia",
};

type Intervallo = { fase: string; etichettaFonte?: string | null; inizioS: number; fineS: number };

function intervalliSonno(mappa: unknown, nv: string[]): Intervallo[] {
  if (mappa === undefined || mappa === null) return [];
  if (typeof mappa !== "object" || Array.isArray(mappa)) {
    nv.push("sleepLevelsMap");
    return [];
  }
  const out: Intervallo[] = [];
  for (const [k, lista] of Object.entries(mappa as O)) {
    if (!Array.isArray(lista)) {
      nv.push("sleepLevelsMap");
      continue;
    }
    const nota = LIVELLI_NOTI[k];
    for (const it of lista) {
      const i = it && typeof it === "object" ? (it as O) : {};
      const a = istante(i.startTimeInSeconds);
      const b = istante(i.endTimeInSeconds);
      if (a === null || b === null || b < a) {
        nv.push("sleepLevelsMap");
        continue;
      }
      out.push(nota
        ? { fase: nota, inizioS: a, fineS: b }
        : { fase: "sconosciuta", etichettaFonte: RE_ETICHETTA.test(k) ? k : null, inizioS: a, fineS: b });
    }
  }
  return out.sort((x, y) => x.inizioS - y.inizioS || x.fineS - y.fineS || x.fase.localeCompare(y.fase));
}

function pisolini(lista: unknown, nv: string[]): O[] {
  if (lista === undefined || lista === null) return [];
  if (!Array.isArray(lista)) {
    nv.push("naps");
    return [];
  }
  const out: O[] = [];
  for (const it of lista) {
    const n = it && typeof it === "object" ? (it as O) : {};
    const inizio = istante(n.napStartTimeInSeconds);
    const durata = typeof n.napDurationInSeconds === "number" && Number.isInteger(n.napDurationInSeconds)
      && n.napDurationInSeconds >= 0 && n.napDurationInSeconds <= 86_400 ? n.napDurationInSeconds : null;
    if (inizio === null || durata === null) {
      nv.push("naps");
      continue;
    }
    const off = typeof n.napOffsetInSeconds === "number" && Number.isInteger(n.napOffsetInSeconds)
      && Math.abs(n.napOffsetInSeconds) <= 86_400 ? n.napOffsetInSeconds : null;
    out.push({ inizioS: inizio, durataS: durata, offsetS: off,
      validazione: etichetta(n.napValidation, ["MANUAL", "DEVICE"]) });
  }
  return out.sort((x, y) => (x.inizioS as number) - (y.inizioS as number));
}

function normalizzaSonno(o: O): Normalizzata {
  const k = chiave(o.summaryId);
  if (!k) return rifiuta("chiave_assente");
  const inizio = istante(o.startTimeInSeconds);
  if (inizio === null) return rifiuta("inizio_non_valido");
  const nv: string[] = [];
  const durata = num(o, "durationInSeconds", 0, 86_400, nv);
  if (durata === null) return rifiuta("durata_non_valida");
  const off = offset(o, nv);
  const dataFonte = dataIso(o.calendarDate);
  if (o.calendarDate !== undefined && !dataFonte) nv.push("calendarDate");
  const validazione = etichetta(o.validation, VALIDAZIONI_SONNO);
  const fuoriPolso = validazione === "OFF_WRIST";

  const fase = (campo: string, alias?: string) => {
    if (fuoriPolso) return null;
    const v = num(o, campo, 0, 86_400, nv);
    return v !== null || !alias ? v : num(o, alias, 0, 86_400, nv);
  };
  const intervalli = fuoriPolso ? [] : intervalliSonno(o.sleepLevelsMap, nv);
  const veglia = fase("awakeDurationInSeconds");
  const fineIntervalli = intervalli.reduce((m, i) => Math.max(m, i.fineS), inizio);

  let punteggio: O | null = null;
  const ps = o.overallSleepScore;
  if (ps && typeof ps === "object" && !Array.isArray(ps)) {
    const p = ps as O;
    const valore = num(p, "value", 0, 100, nv);
    const qual = etichetta(p.qualifierKey, ["EXCELLENT", "GOOD", "FAIR", "POOR"]);
    punteggio = valore === null && qual === null ? null : { valore, qualificatore: qual };
  }

  const dati: O = {
    versioneNormalizzazione: VERSIONE_NORMALIZZAZIONE,
    // Per la fonte la durata del sonno esclude la veglia.
    durataSonnoS: durata,
    validazione,
    fasiMisurate: !fuoriPolso,
    fasi: {
      profondoS: fase("deepSleepDurationInSeconds"),
      leggeroS: fase("lightSleepDurationInSeconds"),
      remS: fase("remSleepInSeconds"),
      vegliaS: veglia,
      nonMisurabileS: fase("unmeasurableSleepInSeconds", "unmeasurableSleepDurationInSeconds"),
    },
    intervalli,
    // Solo i pisolini che la fonte elenca come tali.
    pisolini: pisolini(o.naps, nv),
    pisoliniTotaleS: num(o, "totalNapDurationInSeconds", 0, 86_400, nv),
    punteggio,
    dataRiferimentoDerivata: dataFonte === null,
  };
  dati.campiNonValidi = [...new Set(nv)].sort();
  // Fine della finestra per ordinamento e sovrapposizioni: inizio + sonno +
  // veglia dichiarati, o la fine dell'ultimo intervallo se maggiore.
  const fine = Math.max(inizio + durata + (veglia ?? 0), fineIntervalli);
  return riepilogo({
    tipo: "sleeps",
    chiave: k,
    inizio_s: inizio,
    fine_s: fine,
    offset_s: off,
    data_fonte: dataFonte,
    // Senza data della fonte: il giorno locale del RISVEGLIO, come la fonte
    // (una notte iniziata alle 23:30 appartiene al giorno dopo) e come la
    // fusione sonno dell'app. Resta dichiarata derivata.
    data_riferimento: dataFonte ?? dataLocale(fine, off),
    rango: rangoSonno(validazione),
    dati,
  });
}

// ── Activities (Activity API 2.0 §6.1) ──────────────────────────────────────

const RE_TIPO_ATTIVITA = /^[A-Z][A-Z0-9_]{0,63}$/;

function normalizzaAllenamento(o: O): Normalizzata {
  const k = chiave(o.summaryId);
  if (!k) return rifiuta("chiave_assente");
  const inizio = istante(o.startTimeInSeconds);
  if (inizio === null) return rifiuta("inizio_non_valido");
  const nv: string[] = [];
  const durata = num(o, "durationInSeconds", 0, 7 * 86_400, nv);
  if (durata === null) return rifiuta("durata_non_valida");
  const off = offset(o, nv);
  const kcal = num(o, "activeKilocalories", 0, 50_000, nv);
  const dispositivo = testoBreve(o.deviceName);
  const genitoreChiave = o.parentSummaryId === undefined ? null : chiave(o.parentSummaryId);
  if (o.parentSummaryId !== undefined && genitoreChiave === null) nv.push("parentSummaryId");

  const dati: O = {
    versioneNormalizzazione: VERSIONE_NORMALIZZAZIONE,
    tipoAttivita: typeof o.activityType === "string" && RE_TIPO_ATTIVITA.test(o.activityType)
      ? o.activityType : null,
    durataS: durata,
    distanzaM: num(o, "distanceInMeters", 0, 2_000_000, nv, false),
    passi: num(o, "steps", 0, 500_000, nv),
    frequenzaCardiaca: {
      mediaBpm: num(o, "averageHeartRateInBeatsPerMinute", 20, 250, nv, false),
      massimaBpm: num(o, "maxHeartRateInBeatsPerMinute", 20, 250, nv, false),
    },
    velocitaMediaMs: num(o, "averageSpeedInMetersPerSecond", 0, 200, nv, false),
    dislivelloPositivoM: num(o, "totalElevationGainInMeters", 0, 20_000, nv, false),
    dislivelloNegativoM: num(o, "totalElevationLossInMeters", 0, 20_000, nv, false),
    // La fonte chiama il campo «attivo» ma lo definisce comprensivo del
    // basale: il ruolo non e' dimostrato.
    calorie: kcal === null ? [] : [{ ruolo: "non_dimostrato", kcal, motivo: "definizione_fonte_contraddittoria" }],
    dispositivo: dispositivo && dispositivo.toLowerCase() !== "unknown" ? dispositivo : null,
    manuale: bool(o, "manual", nv),
    caricatoDaWeb: bool(o, "isWebUpload", nv),
    genitore: o.isParent === true,
    genitoreChiave,
    // Le metriche wellness di un allenamento sono gia' nei dailies.
    giaNeiTotaliGiornalieri: true,
  };
  dati.campiNonValidi = nv.sort();
  return riepilogo({
    tipo: "activities",
    chiave: k,
    inizio_s: inizio,
    fine_s: inizio + durata,
    offset_s: off,
    data_fonte: null,
    data_riferimento: dataLocale(inizio, off),
    rango: null,
    dati,
  });
}

// ── Eventi d'account (OAuth2 PKCE 2.0 §7, §9) ───────────────────────────────

const RE_PERMESSO = /^[A-Z][A-Z_]{0,63}$/;

function normalizzaPermessi(o: O): Normalizzata {
  const lista = o.permissions;
  if (!Array.isArray(lista) || !lista.every((p) => typeof p === "string" && RE_PERMESSO.test(p))) {
    return rifiuta("permessi_non_validi");
  }
  const cambio = istante(o.changeTimeInSeconds);
  if (cambio === null) return rifiuta("istante_non_valido");
  return { esito: "ok", genere: "permessi", permessi: [...new Set(lista as string[])].sort(), cambio_s: cambio };
}

export function normalizzaVoce(tipo: TipoNotifica, corpo: unknown): Normalizzata {
  if (!corpo || typeof corpo !== "object" || Array.isArray(corpo)) return rifiuta("voce_non_oggetto");
  const o = corpo as O;
  switch (tipo) {
    case "dailies": return normalizzaDaily(o);
    case "sleeps": return normalizzaSonno(o);
    case "activities": return normalizzaAllenamento(o);
    case "deregistrations": return { esito: "ok", genere: "deregistrazione" };
    case "userPermissionsChange": return normalizzaPermessi(o);
    default: return rifiuta("tipo_non_gestito");
  }
}
