/**
 * GARMIN-02: semantica della normalizzazione (§4-bis del mandato). Dati
 * sintetici. Ogni test nomina la regola che protegge.
 */
import { describe, expect, it } from "vitest";

import { versoApp } from "./lettura";
import { dataLocale, impronta, normalizzaVoce, type RiepilogoNormalizzato } from "./normalizza";
import { allenamento, daily, MEZZANOTTE_26_OTT_UTC1, SENTINELLE, sonno } from "./prova-ingestione";

const U = "garmin-finto-utente-1";

function ok(tipo: "dailies" | "sleeps" | "activities", corpo: unknown): RiepilogoNormalizzato {
  const n = normalizzaVoce(tipo, corpo);
  if (n.esito !== "ok" || n.genere !== "riepilogo") throw new Error(`atteso riepilogo, ottenuto ${JSON.stringify(n)}`);
  return n;
}

function chiaviProfonde(v: unknown, out: string[] = []): string[] {
  if (Array.isArray(v)) v.forEach((x) => chiaviProfonde(x, out));
  else if (v && typeof v === "object") {
    for (const [k, x] of Object.entries(v)) {
      out.push(k);
      chiaviProfonde(x, out);
    }
  }
  return out;
}

describe("dailies", () => {
  it("calorie: attive e basali con ruolo esplicito, nessun totale ricostruito", () => {
    const n = ok("dailies", daily(U));
    expect(n.dati.calorie).toEqual([
      { ruolo: "attive", kcal: 410, definizioneFonte: "esclude_basale" },
      { ruolo: "basali", kcal: 1650, definizioneFonte: "metabolismo_basale" },
    ]);
    expect(JSON.stringify(n.dati)).not.toMatch(/total/i);
    expect(JSON.stringify(n.dati)).not.toContain("2060");
  });

  it("solo calorie attive: resta una voce 'attive', mai promossa a totale", () => {
    const n = ok("dailies", daily(U, { bmrKilocalories: undefined }));
    expect(n.dati.calorie).toEqual([{ ruolo: "attive", kcal: 410, definizioneFonte: "esclude_basale" }]);
  });

  it("la media FC della fonte e' sui 7 giorni e resta tale", () => {
    const fc = ok("dailies", daily(U)).dati.frequenzaCardiaca as Record<string, unknown>;
    expect(fc).toEqual({ minimaBpm: 52, massimaBpm: 141, riposoBpm: 58, media7GiorniBpm: 66 });
    expect(fc).not.toHaveProperty("mediaBpm");
  });

  it("assente = null, mai zero; valore fuori intervallo = null e campo segnalato", () => {
    const n = ok("dailies", daily(U, { steps: undefined, floorsClimbed: -3, distanceInMeters: "5km" }));
    expect(n.dati.passi).toBeNull();
    expect(n.dati.pianiSaliti).toBeNull();
    expect(n.dati.distanzaM).toBeNull();
    expect(n.dati.campiNonValidi).toEqual(["distanceInMeters", "floorsClimbed"]);
  });

  it("stress -1 (dati insufficienti per la fonte) non diventa un livello", () => {
    const s = ok("dailies", daily(U, { averageStressLevel: -1 })).dati.stress as Record<string, unknown>;
    expect(s).toMatchObject({ mediaLivello: null, datiInsufficienti: true });
  });

  it("mezzanotte: la data e' quella della fonte, non la data UTC dell'inizio", () => {
    const n = ok("dailies", daily(U));
    expect(new Date(n.inizio_s * 1000).toISOString().slice(0, 10)).toBe("2026-10-25");
    expect(n).toMatchObject({ data_fonte: "2026-10-26", data_riferimento: "2026-10-26", chiave: "2026-10-26", offset_s: 3600 });
  });

  it("cambio d'ora: giorno di 25 h accettato, offset d'inizio conservato com'e'", () => {
    const inizio = Date.UTC(2026, 9, 24, 22, 0, 0) / 1000; // mezzanotte locale a UTC+2
    const n = ok("dailies", daily(U, {
      calendarDate: "2026-10-25", startTimeInSeconds: inizio, startTimeOffsetInSeconds: 7200, durationInSeconds: 90_000,
    }));
    expect(n).toMatchObject({ data_fonte: "2026-10-25", offset_s: 7200, inizio_s: inizio, fine_s: inizio + 90_000 });
    expect(n.dati.periodoMonitoratoS).toBe(90_000);
    expect(normalizzaVoce("dailies", daily(U, { durationInSeconds: 26 * 3600 }))).toEqual({
      esito: "rifiutata", motivo: "durata_non_valida",
    });
  });

  it("giorno parziale: periodo monitorato conservato, nessun flag di completezza inventato", () => {
    const n = ok("dailies", daily(U, { durationInSeconds: 43_200 }));
    expect(n.dati.periodoMonitoratoS).toBe(43_200);
    expect(n.fine_s - n.inizio_s).toBe(43_200);
  });

  it("senza calendarDate o con inizio non valido: voce rifiutata con motivo", () => {
    expect(normalizzaVoce("dailies", daily(U, { calendarDate: undefined }))).toEqual({ esito: "rifiutata", motivo: "data_fonte_assente" });
    expect(normalizzaVoce("dailies", daily(U, { calendarDate: "2026-02-30" }))).toEqual({ esito: "rifiutata", motivo: "data_fonte_assente" });
    expect(normalizzaVoce("dailies", daily(U, { startTimeInSeconds: 1_452_470_400_000 }))).toEqual({ esito: "rifiutata", motivo: "inizio_non_valido" });
    expect(normalizzaVoce("dailies", "testo")).toEqual({ esito: "rifiutata", motivo: "voce_non_oggetto" });
  });

  it("conservazione minima: niente campioni FC, niente userId nei dati", () => {
    const n = ok("dailies", daily(U));
    expect(JSON.stringify(n)).not.toContain(U);
    expect(chiaviProfonde(n.dati)).not.toContain("timeOffsetHeartRateSamples");
  });

  it("impronta: indipendente dall'ordine delle chiavi, sensibile ai valori", () => {
    const a = ok("dailies", daily(U));
    const rovesciato = Object.fromEntries(Object.entries(daily(U)).reverse());
    expect(ok("dailies", rovesciato).impronta).toBe(a.impronta);
    expect(ok("dailies", daily(U, { steps: 7301 })).impronta).not.toBe(a.impronta);
    expect(impronta({ b: 1, a: [2, { d: 1, c: 2 }] })).toBe(impronta({ a: [2, { c: 2, d: 1 }], b: 1 }));
  });
});

describe("sleeps", () => {
  it("fasi e durate come dichiarate: la veglia non entra nella durata del sonno", () => {
    const n = ok("sleeps", sonno(U));
    expect(n.dati.durataSonnoS).toBe(25_200);
    expect(n.dati.fasi).toEqual({ profondoS: 5400, leggeroS: 14_400, remS: 5400, vegliaS: 900, nonMisurabileS: 0 });
    expect(n.fine_s).toBe(n.inizio_s + 25_200 + 900);
  });

  it("fase sconosciuta: resta 'sconosciuta' con l'etichetta della fonte, mai leggero o veglia", () => {
    const base = sonno(U);
    const n = ok("sleeps", { ...base, sleepLevelsMap: { ...base.sleepLevelsMap,
      unmeasurable: [{ startTimeInSeconds: base.startTimeInSeconds + 100, endTimeInSeconds: base.startTimeInSeconds + 200 }] } });
    const ignote = (n.dati.intervalli as Array<Record<string, unknown>>).filter((i) => i.fase === "sconosciuta");
    expect(ignote).toEqual([{ fase: "sconosciuta", etichettaFonte: "unmeasurable",
      inizioS: base.startTimeInSeconds + 100, fineS: base.startTimeInSeconds + 200 }]);
  });

  it("OFF_WRIST: fasi non misurate (null), nessun intervallo, mai zeri", () => {
    const n = ok("sleeps", sonno(U, { validation: "OFF_WRIST", deepSleepDurationInSeconds: 0, lightSleepDurationInSeconds: 0 }));
    expect(n.dati.fasiMisurate).toBe(false);
    expect(n.dati.fasi).toEqual({ profondoS: null, leggeroS: null, remS: null, vegliaS: null, nonMisurabileS: null });
    expect(n.dati.intervalli).toEqual([]);
  });

  it("pisolini: solo quelli elencati dalla fonte; una sessione diurna non diventa pisolino", () => {
    const inizio = Date.UTC(2026, 9, 26, 13, 0, 0) / 1000;
    const pomeriggio = ok("sleeps", sonno(U, { summaryId: "garmin-finto-sonno-diurno", startTimeInSeconds: inizio,
      durationInSeconds: 3000, sleepLevelsMap: undefined, naps: undefined }));
    expect(pomeriggio.dati.pisolini).toEqual([]);
    const conPisolino = ok("sleeps", sonno(U, { naps: [{ napDurationInSeconds: 600, napStartTimeInSeconds: inizio,
      napValidation: "DEVICE", napOffsetInSeconds: 3600 }], totalNapDurationInSeconds: 600 }));
    expect(conPisolino.dati.pisolini).toEqual([{ inizioS: inizio, durataS: 600, offsetS: 3600, validazione: "DEVICE" }]);
    expect(conPisolino.dati.pisoliniTotaleS).toBe(600);
  });

  it("rango: finale 2, provvisorio 1, manuale/override/sconosciuto senza evidenza", () => {
    expect(ok("sleeps", sonno(U, { validation: "ENHANCED_FINAL" })).rango).toBe(2);
    expect(ok("sleeps", sonno(U, { validation: "AUTO_FINAL" })).rango).toBe(2);
    expect(ok("sleeps", sonno(U, { validation: "AUTO_TENTATIVE" })).rango).toBe(1);
    for (const v of ["MANUAL", "AUTO_MANUAL", "DEVICE", "NUOVO_TIPO"]) {
      expect(ok("sleeps", sonno(U, { validation: v })).rango).toBeNull();
    }
    expect(ok("sleeps", sonno(U, { validation: "NUOVO_TIPO" })).dati.validazione).toBe("ALTRO");
  });

  it("senza calendarDate: data di riferimento locale del RISVEGLIO (convenzione della fonte), dichiarata derivata", () => {
    // Inizio 25/10 23:30 locali, risveglio 26/10: la fonte la mostra il 26.
    const n = ok("sleeps", sonno(U, { calendarDate: undefined }));
    expect(n).toMatchObject({ data_fonte: null, data_riferimento: "2026-10-26" });
    expect(n.dati.dataRiferimentoDerivata).toBe(true);
    // Con calendarDate la data e' quella della fonte, e coincide.
    expect(ok("sleeps", sonno(U)).data_riferimento).toBe("2026-10-26");
  });

  it("due notti consecutive, una con calendarDate e una senza: mai due notti nello stesso giorno", () => {
    const giorno = 86_400;
    const base = sonno(U);
    const inizio2 = base.startTimeInSeconds as number;
    const sposta = (iv: Record<string, Array<{ startTimeInSeconds: number; endTimeInSeconds: number }>>) =>
      Object.fromEntries(Object.entries(iv).map(([k, l]) => [k, l.map((x) => ({
        startTimeInSeconds: x.startTimeInSeconds - giorno, endTimeInSeconds: x.endTimeInSeconds - giorno }))]));
    const notte1 = ok("sleeps", sonno(U, { summaryId: "garmin-finto-sonno-0", calendarDate: "2026-10-25",
      startTimeInSeconds: inizio2 - giorno, sleepLevelsMap: sposta(base.sleepLevelsMap as never) }));
    const notte2 = ok("sleeps", sonno(U, { calendarDate: undefined }));
    expect([notte1.data_riferimento, notte2.data_riferimento]).toEqual(["2026-10-25", "2026-10-26"]);
    const righe = [notte1, notte2].map((n, i) => ({
      id: `n${i}`, tipo: "sleeps" as const, generazione: 1, inizioS: n.inizio_s, fineS: n.fine_s, offsetS: n.offset_s,
      dataFonte: n.data_fonte, dataRiferimento: n.data_riferimento, dati: n.dati, inConflitto: false, alternative: 0,
      genitoreId: null, creatoIl: new Date(0), aggiornatoIl: new Date(0),
    }));
    expect(versoApp(righe).aggregatiSonno.map((a) => [a.dataRiferimento, a.sessioni])).toEqual([
      ["2026-10-25", 1], ["2026-10-26", 1],
    ]);
  });

  it("nome alternativo del campo non misurabile accettato", () => {
    const { unmeasurableSleepInSeconds: _x, ...base } = sonno(U);
    const n = ok("sleeps", { ...base, unmeasurableSleepDurationInSeconds: 120 });
    expect((n.dati.fasi as Record<string, unknown>).nonMisurabileS).toBe(120);
  });

  it("nessuna metrica HRV o etichetta notturna dedotta; niente SpO2/respiro conservati", () => {
    const k = chiaviProfonde(ok("sleeps", sonno(U)).dati).join(" ");
    expect(k).not.toMatch(/hrv|rmssd|sdnn|nottur|spo2|respir/i);
  });
});

describe("activities", () => {
  it("calorie: ruolo non dimostrato (la fonte le dice attive ma include il basale)", () => {
    expect(ok("activities", allenamento(U)).dati.calorie).toEqual([
      { ruolo: "non_dimostrato", kcal: 520, motivo: "definizione_fonte_contraddittoria" },
    ]);
  });

  it("gia' inclusi nei totali giornalieri, dispositivo conservato, nome e coordinate no", () => {
    const n = ok("activities", allenamento(U));
    expect(n.dati).toMatchObject({ giaNeiTotaliGiornalieri: true, dispositivo: SENTINELLE.dispositivo, manuale: false });
    const testo = JSON.stringify(n);
    expect(testo).not.toContain(SENTINELLE.nomeAttivita);
    expect(testo).not.toContain(String(SENTINELLE.latitudine));
    expect(ok("activities", allenamento(U, { deviceName: "unknown" })).dati.dispositivo).toBeNull();
  });

  it("data di riferimento locale del dispositivo, anche a cavallo della mezzanotte UTC", () => {
    const n = ok("activities", allenamento(U, { startTimeInSeconds: Date.UTC(2026, 9, 26, 23, 30, 0) / 1000 }));
    expect(n.data_riferimento).toBe("2026-10-27");
    expect(dataLocale(n.inizio_s, null)).toBe("2026-10-26");
  });

  it("multisport: chiave del genitore tenuta per il backend; summaryId numerico accettato", () => {
    const figlio = ok("activities", allenamento(U, { summaryId: 5001968356, parentSummaryId: "garmin-finto-attivita-1" }));
    expect(figlio.chiave).toBe("5001968356");
    expect(figlio.dati.genitoreChiave).toBe("garmin-finto-attivita-1");
    expect(ok("activities", allenamento(U, { isParent: true })).dati.genitore).toBe(true);
  });
});

describe("eventi d'account", () => {
  it("deregistrazione: solo il genere, nessun dato", () => {
    expect(normalizzaVoce("deregistrations", { userId: U })).toEqual({ esito: "ok", genere: "deregistrazione" });
  });

  it("cambio permessi: lista ordinata, istante obbligatorio, valori estranei rifiutati", () => {
    expect(normalizzaVoce("userPermissionsChange", { userId: U, permissions: ["HEALTH_EXPORT", "ACTIVITY_EXPORT"],
      changeTimeInSeconds: 1_792_000_000 })).toEqual({
      esito: "ok", genere: "permessi", permessi: ["ACTIVITY_EXPORT", "HEALTH_EXPORT"], cambio_s: 1_792_000_000,
    });
    expect(normalizzaVoce("userPermissionsChange", { userId: U, permissions: ["health export"], changeTimeInSeconds: 1_792_000_000 }))
      .toEqual({ esito: "rifiutata", motivo: "permessi_non_validi" });
    expect(normalizzaVoce("userPermissionsChange", { userId: U, permissions: [] }))
      .toEqual({ esito: "rifiutata", motivo: "istante_non_valido" });
  });

  it("fixture: la mezzanotte usata nei test e' davvero la mezzanotte locale a UTC+1", () => {
    expect(new Date((MEZZANOTTE_26_OTT_UTC1 + 3600) * 1000).toISOString()).toBe("2026-10-26T00:00:00.000Z");
  });
});
