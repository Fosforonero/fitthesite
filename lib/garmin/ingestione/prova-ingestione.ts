/**
 * GARMIN-02: SOLO TEST. Trasporto controllato verso il nucleo di ricezione e
 * fixture sintetiche.
 *
 * Il trasporto chiama `riceviNotifica` direttamente, con un verificatore che
 * esiste solo qui. Non e' una route: nessun file sotto `app/` lo importa (lo
 * verifica confini.test.ts) e le route pubbliche usano sempre
 * `verificatoreDiProduzione()`.
 *
 * Tutti i valori sono finti e riconoscibili: identificativi `garmin-finto-*`,
 * date del 2026, valori di prova scelti per essere cercati nei log.
 */
import type { DepositoIngestione } from "./deposito-ingestione";
import type { TipoNotifica } from "./normalizza";
import { riceviNotifica } from "./ricezione";
import type { VerificatoreMittente } from "./verificatore";

export const VERIFICATORE_SOLO_TEST: VerificatoreMittente = Object.freeze({
  meccanismo: "solo_test",
  richiedeCorpo: false,
  verifica: async () => ({ ok: true as const }),
});

/** Valori sentinella: non devono MAI comparire nei log. */
export const SENTINELLE = {
  passi: 98_765,
  kcalAttive: 4321,
  nomeAttivita: "Corsa-sentinella-nome-privato",
  latitudine: 45.123456,
  dispositivo: "Dispositivo-finto-9000",
} as const;

export async function consegnaDiProva(
  tipo: TipoNotifica,
  corpo: unknown,
  d: { deposito: DepositoIngestione; ora: () => Date },
  opz: { intestazioni?: Record<string, string>; grezzo?: string } = {},
): Promise<Response> {
  const testo = opz.grezzo ?? JSON.stringify(corpo);
  const req = new Request(`https://banco.locale.invalid/garmin/${tipo}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(opz.intestazioni ?? {}) },
    body: testo,
  });
  return riceviNotifica(tipo, req, { verificatore: VERIFICATORE_SOLO_TEST, deposito: () => d.deposito, ora: d.ora });
}

export const corpoPush = (tipo: TipoNotifica, voci: unknown[]) => ({ [tipo]: voci });

/** Mezzanotte locale di 2026-10-26 a UTC+1 = 2026-10-25T23:00:00Z. */
export const MEZZANOTTE_26_OTT_UTC1 = Date.UTC(2026, 9, 25, 23, 0, 0) / 1000;

export function daily(userId: string, o: Record<string, unknown> = {}) {
  return {
    userId,
    summaryId: "garmin-finto-daily-2026-10-26",
    calendarDate: "2026-10-26",
    activityType: "GENERIC",
    startTimeInSeconds: MEZZANOTTE_26_OTT_UTC1,
    startTimeOffsetInSeconds: 3600,
    durationInSeconds: 86_400,
    steps: 7300,
    distanceInMeters: 5100.5,
    activeTimeInSeconds: 4200,
    activeKilocalories: 410,
    bmrKilocalories: 1650,
    floorsClimbed: 6,
    minHeartRateInBeatsPerMinute: 52,
    maxHeartRateInBeatsPerMinute: 141,
    restingHeartRateInBeatsPerMinute: 58,
    averageHeartRateInBeatsPerMinute: 66,
    averageStressLevel: 31,
    maxStressLevel: 80,
    timeOffsetHeartRateSamples: { "15": 60, "30": 61 },
    ...o,
  };
}

export function sonno(userId: string, o: Record<string, unknown> = {}) {
  const inizio = Date.UTC(2026, 9, 25, 22, 30, 0) / 1000;
  return {
    userId,
    summaryId: "garmin-finto-sonno-1",
    calendarDate: "2026-10-26",
    startTimeInSeconds: inizio,
    startTimeOffsetInSeconds: 3600,
    durationInSeconds: 25_200,
    deepSleepDurationInSeconds: 5400,
    lightSleepDurationInSeconds: 14_400,
    remSleepInSeconds: 5400,
    awakeDurationInSeconds: 900,
    unmeasurableSleepInSeconds: 0,
    sleepLevelsMap: {
      deep: [{ startTimeInSeconds: inizio, endTimeInSeconds: inizio + 5400 }],
      light: [{ startTimeInSeconds: inizio + 5400, endTimeInSeconds: inizio + 19_800 }],
      rem: [{ startTimeInSeconds: inizio + 19_800, endTimeInSeconds: inizio + 25_200 }],
      awake: [{ startTimeInSeconds: inizio + 25_200, endTimeInSeconds: inizio + 26_100 }],
    },
    validation: "ENHANCED_TENTATIVE",
    overallSleepScore: { value: 81, qualifierKey: "GOOD" },
    timeOffsetSleepSpo2: { "0": 95 },
    timeOffsetSleepRespiration: { "60": 14.2 },
    ...o,
  };
}

export function allenamento(userId: string, o: Record<string, unknown> = {}) {
  return {
    userId,
    summaryId: "garmin-finto-attivita-1",
    activityId: 1_234_567,
    activityName: SENTINELLE.nomeAttivita,
    activityType: "RUNNING",
    startTimeInSeconds: Date.UTC(2026, 9, 26, 17, 0, 0) / 1000,
    startTimeOffsetInSeconds: 3600,
    durationInSeconds: 2700,
    distanceInMeters: 7200.5,
    steps: 7100,
    averageHeartRateInBeatsPerMinute: 148,
    maxHeartRateInBeatsPerMinute: 171,
    activeKilocalories: 520,
    deviceName: SENTINELLE.dispositivo,
    startingLatitudeInDegree: SENTINELLE.latitudine,
    startingLongitudeInDegree: 9.654321,
    manual: false,
    ...o,
  };
}
