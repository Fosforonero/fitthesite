/**
 * GARMIN-02: forma verso l'app, deduplica di riferimento con Health
 * Connect/HealthKit, controlli di provenienza per AI ed esportazioni.
 * Fixture sintetiche sul percorso concordato (vedi MANDATO-APP).
 */
import { describe, expect, it } from "vitest";

import { abbinaAllenamenti, classificaOrigine, deduplicaGiornaliere, type Sessione } from "./deduplica";
import type { RigaDato } from "./deposito-ingestione";
import { intervalloValido, versoApp } from "./lettura";
import {
  assertNessunDatoGarminDiretto,
  derivaProvenienza,
  ErroreProvenienza,
  filtraPerAiEsportazione,
  FONTE_GARMIN_DIRETTA,
} from "./provenienza";

const quando = new Date("2026-10-27T10:00:00.000Z");
function riga(o: Partial<RigaDato> & Pick<RigaDato, "id" | "tipo">): RigaDato {
  return {
    generazione: 1, inizioS: 1_792_000_000, fineS: 1_792_003_600, offsetS: 3600, dataFonte: "2026-10-26",
    dataRiferimento: "2026-10-26", dati: {}, inConflitto: false, alternative: 0, genitoreId: null,
    creatoIl: quando, aggiornatoIl: quando, ...o,
  };
}

describe("forma verso l'app", () => {
  it("nessuna chiave Garmin interna, provenienza diretta dichiarata, qualita' esposta", () => {
    const { dati } = versoApp([riga({ id: "r1", tipo: "activities", genitoreId: "r0", inConflitto: true, alternative: 1,
      dati: { genitoreChiave: "garmin-finto-attivita-0", dispositivo: "Dispositivo-finto", campiNonValidi: ["steps"] } })]);
    expect(dati[0]).toMatchObject({
      id: "r1", tipo: "allenamento", genitoreId: "r0",
      qualita: { inConflitto: true, alternativeConservate: 1, campiNonValidi: ["steps"] },
      provenienza: { fonte: "garmin_direct", generazione: 1, dispositivo: "Dispositivo-finto", usoAiEsportazione: "escluso" },
    });
    expect(JSON.stringify(dati)).not.toContain("garmin-finto-attivita-0");
    expect(dati[0].dati).not.toHaveProperty("campiNonValidi");
  });

  it("sonno: sessioni sovrapposte segnalate e mai sommate; sessioni separate sommate", () => {
    const notte = riga({ id: "n", tipo: "sleeps", inizioS: 0 + 1_792_000_000, fineS: 1_792_028_000, dati: { durataSonnoS: 25_000 } });
    const doppione = riga({ id: "d", tipo: "sleeps", inizioS: 1_792_020_000, fineS: 1_792_030_000, dati: { durataSonnoS: 9000 } });
    const diurno = riga({ id: "p", tipo: "sleeps", dataRiferimento: "2026-10-27", inizioS: 1_792_060_000, fineS: 1_792_063_000,
      dati: { durataSonnoS: 3000 } });
    const altroDiurno = riga({ id: "q", tipo: "sleeps", dataRiferimento: "2026-10-27", inizioS: 1_792_070_000,
      fineS: 1_792_072_000, dati: { durataSonnoS: 2000 } });
    const { dati, aggregatiSonno } = versoApp([notte, doppione, diurno, altroDiurno]);
    expect(dati.find((x) => x.id === "n")?.sovrappostoA).toEqual(["d"]);
    expect(aggregatiSonno).toEqual([
      { dataRiferimento: "2026-10-26", sessioni: 2, durataSonnoS: null, motivo: "sessioni_sovrapposte" },
      { dataRiferimento: "2026-10-27", sessioni: 2, durataSonnoS: 5000, motivo: null },
    ]);
    // Nessuna sessione diventa pisolino per la sola ora del giorno.
    expect(JSON.stringify(dati)).not.toContain("pisolin");
  });

  it("intervallo: date reali, ordinate, al massimo 31 giorni", () => {
    expect(intervalloValido("2026-10-01", "2026-10-31")).toEqual({ dal: "2026-10-01", al: "2026-10-31" });
    for (const [a, b] of [["2026-10-01", "2026-11-01"], ["2026-10-02", "2026-10-01"], ["2026-02-30", "2026-03-01"], [null, "2026-10-01"], ["26-10-01", "2026-10-01"]]) {
      expect(intervalloValido(a, b)).toBeNull();
    }
  });
});

describe("deduplica di riferimento con Health Connect / HealthKit", () => {
  it("origine: Garmin Connect = copia; altra app = distinta; assente = non distinguibile", () => {
    expect(classificaOrigine({ id: "a", percorso: "health_connect", origine: "com.garmin.android.apps.connectmobile" })).toBe("copia_garmin");
    expect(classificaOrigine({ id: "b", percorso: "healthkit", origine: "com.garmin.connect.mobile" })).toBe("copia_garmin");
    expect(classificaOrigine({ id: "c", percorso: "health_connect", origine: "com.sec.android.app.shealth" })).toBe("fonte_distinta");
    expect(classificaOrigine({ id: "d", percorso: "healthkit", origine: null })).toBe("non_distinguibile");
    expect(classificaOrigine({ id: "e", percorso: "garmin_direct", origine: null })).toBe("diretta");
  });

  it("passi del giorno: diretta + copia HC -> una sola lettura, mai la somma; Samsung resta distinta", () => {
    const s = deduplicaGiornaliere([
      { id: "dir", percorso: "garmin_direct", origine: null, metrica: "passi", giorno: "2026-10-26", valore: 7300 },
      { id: "hc", percorso: "health_connect", origine: "com.garmin.android.apps.connectmobile", metrica: "passi", giorno: "2026-10-26", valore: 7290 },
      { id: "sam", percorso: "health_connect", origine: "com.sec.android.app.shealth", metrica: "passi", giorno: "2026-10-26", valore: 6900 },
      { id: "ign", percorso: "healthkit", origine: "", metrica: "passi", giorno: "2026-10-26", valore: 7300 },
    ]);
    expect(s).toEqual([{ metrica: "passi", giorno: "2026-10-26", sceltaGarmin: "dir", copieEscluse: ["hc"],
      fontiDistinte: ["sam"], nonDistinguibili: ["ign"] }]);
  });

  it("senza dato diretto la copia Garmin resta la lettura Garmin del giorno", () => {
    const [s] = deduplicaGiornaliere([
      { id: "dir", percorso: "garmin_direct", origine: null, metrica: "passi", giorno: "2026-10-26", valore: null },
      { id: "hk", percorso: "healthkit", origine: "com.garmin.connect.mobile", metrica: "passi", giorno: "2026-10-26", valore: 7100 },
    ]);
    expect(s.sceltaGarmin).toBe("hk");
  });

  it("allenamenti: copia Garmin compatibile abbinata; sessione Strava sovrapposta resta distinta", () => {
    const corsa: Sessione = { id: "dir-corsa", percorso: "garmin_direct", origine: null, inizioS: 1_792_000_000, durataS: 2700, tipo: "RUNNING" };
    const esito = abbinaAllenamenti([corsa], [
      { id: "hc-corsa", percorso: "health_connect", origine: "com.garmin.android.apps.connectmobile", inizioS: 1_792_000_030, durataS: 2690, tipo: "RUNNING" },
      { id: "strava", percorso: "health_connect", origine: "com.strava", inizioS: 1_792_000_000, durataS: 2700, tipo: "RUNNING" },
    ]);
    expect(esito).toEqual({ abbinate: { "hc-corsa": "dir-corsa" }, distinte: ["strava"], nonDistinguibili: [] });
  });

  it("vicinanza da sola non basta: tipo diverso o inizio lontano -> distinta; due candidate -> non distinguibile", () => {
    const a: Sessione = { id: "a", percorso: "garmin_direct", origine: null, inizioS: 1_792_000_000, durataS: 1800, tipo: "RUNNING" };
    const b: Sessione = { id: "b", percorso: "garmin_direct", origine: null, inizioS: 1_792_000_060, durataS: 1810, tipo: "RUNNING" };
    const g = "com.garmin.android.apps.connectmobile";
    const esito = abbinaAllenamenti([a, b], [
      { id: "ciclo", percorso: "health_connect", origine: g, inizioS: 1_792_000_000, durataS: 1800, tipo: "CYCLING" },
      { id: "dopo", percorso: "health_connect", origine: g, inizioS: 1_792_009_000, durataS: 1800, tipo: "RUNNING" },
      { id: "doppia", percorso: "health_connect", origine: g, inizioS: 1_792_000_030, durataS: 1805, tipo: "RUNNING" },
      { id: "ignota", percorso: "healthkit", origine: null, inizioS: 1_792_000_010, durataS: 1800, tipo: null },
    ]);
    expect(esito.abbinate).toEqual({});
    expect(esito.distinte).toEqual(["ciclo", "dopo"]);
    expect(esito.nonDistinguibili).toEqual(["doppia", "ignota"]);
  });

  it("due copie compatibili con la STESSA sessione diretta: mai una lettura distinta, in qualunque ordine", () => {
    const d: Sessione = { id: "d", percorso: "garmin_direct", origine: null, inizioS: 1000, durataS: 1800, tipo: "RUNNING" };
    const g = "com.garmin.android.apps.connectmobile";
    const copia = (id: string, inizioS: number, origine: string | null): Sessione =>
      ({ id, percorso: "health_connect", origine, inizioS, durataS: 1800, tipo: "RUNNING" });
    for (const [c1, c2] of [[1010, 1020], [1020, 1010], [1005, 1005]]) {
      // Garmin + origine assente.
      const misto = abbinaAllenamenti([d], [copia("g1", c1, g), copia("n2", c2, null)]);
      expect(misto).toEqual({ abbinate: { g1: "d" }, distinte: [], nonDistinguibili: ["n2"] });
      // Garmin + Garmin: una abbinata, l'altra non distinguibile, nessuna sommata.
      const doppia = abbinaAllenamenti([d], [copia("g1", c1, g), copia("g2", c2, g)]);
      expect(doppia.distinte).toEqual([]);
      expect(Object.keys(doppia.abbinate)).toHaveLength(1);
      expect([...Object.keys(doppia.abbinate), ...doppia.nonDistinguibili].sort()).toEqual(["g1", "g2"]);
    }
  });
});

describe("provenienza: AI ed esportazioni", () => {
  it("dato diretto e derivato esclusi, record senza provenienza escluso per difetto", () => {
    const diretta = { fonte: FONTE_GARMIN_DIRETTA };
    const media = derivaProvenienza({ fonte: "health_connect" }, diretta);
    expect(media).toEqual({ fonte: "derivato", derivataDa: ["garmin_direct", "health_connect"] });
    const derivatoDiDerivato = derivaProvenienza(media, { fonte: "healthkit" });
    expect(derivatoDiDerivato.derivataDa).toContain("garmin_direct");
    const righe = [
      { v: 1, provenienza: diretta }, { v: 2, provenienza: media }, { v: 3, provenienza: derivatoDiDerivato },
      { v: 4, provenienza: { fonte: "health_connect" } }, { v: 5 },
    ];
    expect(filtraPerAiEsportazione(righe)).toEqual({ ammesse: [righe[3]], escluse: 4 });
    expect(filtraPerAiEsportazione(righe, { senzaProvenienza: "ammetti" }).ammesse.map((r) => r.v)).toEqual([4, 5]);
  });

  it("guardia profonda: un dato Garmin diretto annidato blocca l'invio", () => {
    const { dati } = versoApp([riga({ id: "r1", tipo: "dailies", dati: { passi: 7300 } })]);
    expect(() => assertNessunDatoGarminDiretto({ report: { giorni: [{ altro: 1 }, ...dati] } })).toThrow(ErroreProvenienza);
    expect(() => assertNessunDatoGarminDiretto({ valori: [{ provenienza: derivaProvenienza({ fonte: "garmin_direct" }) }] }))
      .toThrow(/dato_garmin_diretto_non_ammesso/);
    expect(() => assertNessunDatoGarminDiretto({ valori: [{ provenienza: { fonte: "healthkit" } }] })).not.toThrow();
  });

  it("guardia profonda: provenienza derivata in linea e letture nella forma della deduplica bloccano l'invio", () => {
    // Valore derivato con la provenienza stesa nel record.
    expect(() => assertNessunDatoGarminDiretto({ valori: [{ valore: 7300, ...derivaProvenienza({ fonte: "garmin_direct" }) }] }))
      .toThrow(ErroreProvenienza);
    // Lettura come in deduplica.ts: il percorso e' il campo della provenienza.
    expect(() => assertNessunDatoGarminDiretto({ letture: [{ id: "x", percorso: "garmin_direct", origine: null, valore: 1 }] }))
      .toThrow(ErroreProvenienza);
    // Le altre fonti passano nelle stesse forme.
    expect(() => assertNessunDatoGarminDiretto({ valori: [{ valore: 1, ...derivaProvenienza({ fonte: "healthkit" }) }],
      letture: [{ id: "y", percorso: "health_connect", origine: "com.sec.android.app.shealth" }] })).not.toThrow();
  });
});
