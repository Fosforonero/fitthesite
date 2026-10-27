/**
 * GARMIN-02: forma dei dati Garmin diretti verso l'app (contratto v1.1,
 * aggiunta compatibile: nuova route, nessun campo esistente cambia).
 *
 * Cosa NON arriva all'app: ID utente Garmin, `summaryId` Garmin (sostituito
 * dall'`id` opaco del backend), nomi di attivita', coordinate, campioni grezzi.
 *
 * Il sonno resta una lista di sessioni: l'aggregato del giorno somma le
 * durate SOLO se le sessioni non si sovrappongono, altrimenti e' `null` con
 * motivo. Nessuna sessione diventa pisolino: i pisolini sono solo quelli che
 * la fonte elenca dentro la sessione.
 */
import type { RigaDato } from "./deposito-ingestione";
import { FONTE_GARMIN_DIRETTA } from "./provenienza";

export type TipoDatoApp = "giornaliero" | "sonno" | "allenamento";

const TIPO_APP: Record<RigaDato["tipo"], TipoDatoApp> = {
  dailies: "giornaliero",
  sleeps: "sonno",
  activities: "allenamento",
};

export type DatoGarminApp = {
  id: string;
  tipo: TipoDatoApp;
  dataRiferimento: string;
  dataFonte: string | null;
  inizio: string;
  fine: string;
  offsetDispositivoS: number | null;
  dati: Record<string, unknown>;
  genitoreId?: string | null;
  sovrappostoA?: string[];
  qualita: { inConflitto: boolean; alternativeConservate: number; campiNonValidi: string[] };
  provenienza: {
    fonte: typeof FONTE_GARMIN_DIRETTA;
    generazione: number;
    dispositivo: string | null;
    usoAiEsportazione: "escluso";
  };
  aggiornatoIl: string;
};

export type AggregatoSonno = {
  dataRiferimento: string;
  sessioni: number;
  durataSonnoS: number | null;
  motivo: "sessioni_sovrapposte" | "durata_assente" | null;
};

const iso = (s: number) => new Date(s * 1000).toISOString();

export function sovrapposte(a: { inizioS: number; fineS: number }, b: { inizioS: number; fineS: number }): boolean {
  return a.inizioS < b.fineS && b.inizioS < a.fineS;
}

export function versoApp(righe: readonly RigaDato[]): { dati: DatoGarminApp[]; aggregatiSonno: AggregatoSonno[] } {
  const sonni = righe.filter((r) => r.tipo === "sleeps");
  const dati = righe.map((r): DatoGarminApp => {
    const { genitoreChiave: _interno, campiNonValidi, ...resto } = r.dati as Record<string, unknown>;
    const dispositivo = typeof resto.dispositivo === "string" ? resto.dispositivo : null;
    const out: DatoGarminApp = {
      id: r.id,
      tipo: TIPO_APP[r.tipo],
      dataRiferimento: r.dataRiferimento,
      dataFonte: r.dataFonte,
      inizio: iso(r.inizioS),
      fine: iso(r.fineS),
      offsetDispositivoS: r.offsetS,
      dati: resto,
      qualita: {
        inConflitto: r.inConflitto,
        alternativeConservate: r.alternative,
        campiNonValidi: Array.isArray(campiNonValidi) ? campiNonValidi.filter((c) => typeof c === "string") : [],
      },
      provenienza: { fonte: FONTE_GARMIN_DIRETTA, generazione: r.generazione, dispositivo, usoAiEsportazione: "escluso" },
      aggiornatoIl: r.aggiornatoIl.toISOString(),
    };
    if (r.tipo === "activities") out.genitoreId = r.genitoreId;
    if (r.tipo === "sleeps") {
      out.sovrappostoA = sonni.filter((s) => s.id !== r.id && sovrapposte(s, r)).map((s) => s.id).sort();
    }
    return out;
  });

  const perData = new Map<string, RigaDato[]>();
  for (const s of sonni) perData.set(s.dataRiferimento, [...(perData.get(s.dataRiferimento) ?? []), s]);
  const aggregatiSonno: AggregatoSonno[] = [...perData.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([dataRiferimento, lista]) => {
      const incrociate = lista.some((a, i) => lista.some((b, j) => i < j && sovrapposte(a, b)));
      const durate = lista.map((s) => s.dati.durataSonnoS);
      const tutte = durate.every((d): d is number => typeof d === "number");
      return {
        dataRiferimento,
        sessioni: lista.length,
        durataSonnoS: !incrociate && tutte ? durate.reduce((x, y) => x + y, 0) : null,
        motivo: incrociate ? "sessioni_sovrapposte" : tutte ? null : "durata_assente",
      };
    });
  return { dati, aggregatiSonno };
}

const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;

/** Intervallo richiesto dall'app: date valide, dal <= al, al massimo 31 giorni. */
export function intervalloValido(dal: string | null, al: string | null): { dal: string; al: string } | null {
  if (!dal || !al || !RE_DATA.test(dal) || !RE_DATA.test(al)) return null;
  const a = new Date(`${dal}T00:00:00Z`);
  const b = new Date(`${al}T00:00:00Z`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return null;
  if (a.toISOString().slice(0, 10) !== dal || b.toISOString().slice(0, 10) !== al) return null;
  const giorni = (b.getTime() - a.getTime()) / 86_400_000;
  return giorni >= 0 && giorni <= 30 ? { dal, al } : null;
}
