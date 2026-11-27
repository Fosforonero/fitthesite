/**
 * 193 (27/11/2026, revisione I2): un BUDGET UNICO per tutta l'esecuzione del
 * cron `garmin-cancellazioni` (cancellazioni + rinnovi), con orologio finto.
 *
 * Fonti:
 *  - Vercel «Managing Cron Jobs» (https://vercel.com/docs/cron-jobs/manage-cron-jobs,
 *    aggiornata 2026-08-11), «Cron job duration»: «The duration limits for Cron
 *    jobs are identical to those of Vercel Functions»; «Cron job error
 *    handling»: «Vercel will not retry an invocation if a cron job fails».
 *  - Vercel «Functions Limits» (https://vercel.com/docs/functions/limitations,
 *    aggiornata 2026-08-24), «Max duration»: «the longest time a function
 *    invocation can run before Vercel terminates it [...] If a Vercel Function
 *    doesn't complete within the duration, a 504 error code
 *    (FUNCTION_INVOCATION_TIMEOUT) is returned». La route dichiara 60 s.
 *  - Garmin OAuth2 PKCE 2.0 §3 «Refresh Token»: «We return a new refresh token
 *    every time you get a new access token [...] request a new short-lived
 *    access token with the last refresh token received». Che il refresh
 *    precedente resti valido NON e' scritto: dopo un 200 il nuovo refresh va
 *    salvato comunque, se no la connessione si perde (RFC 6749 §6: «The
 *    authorization server MAY revoke the old refresh token»).
 *
 * Regole provate: nessuna operazione che chiama Garmin parte se il tempo
 * residuo del budget non copre i suoi timeout HTTP piu' il margine di
 * salvataggio; il controllo del rinnovo sta subito PRIMA della chiamata al
 * token endpoint (dopo la lease); dopo una risposta 200 non c'e' nessun
 * controllo di tempo prima del salvataggio.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { gestisciCronCancellazioni } from "./cron";
import { GARMIN_REGISTRATION_URL, GARMIN_TOKEN_URL, POLITICA } from "./config";
import { casuale43, decifra } from "./cripto";
import { DepositoMemoria } from "./deposito-memoria";
import {
  CHIAVE_FINTA, CLIENT_ID_FINTO, CLIENT_SECRET_FINTO, GarminFinto, Orologio, collegaDiretto, configFinta,
  utenteSintetico,
} from "./prova-sintetica";
import { rinnovaGarminInScadenza, rinnovaRefreshInScadenza, type ConfigCompleta, type DipendenzeServizio } from "./servizio";
import type { RichiestaGarmin, RispostaGarmin } from "./trasporto";

const GIORNO = 86_400;
const T = POLITICA.timeoutHttpMs;
const S = POLITICA.margineSalvataggioMs;
const B = POLITICA.budgetCronMs;
const SEGRETO = "cron-segreto-finto-budget";
const ENV_ON = {
  CRON_SECRET: SEGRETO,
  GARMIN_DIRECT_ENABLED: "true",
  GARMIN_CLIENT_ID: CLIENT_ID_FINTO,
  GARMIN_CLIENT_SECRET: CLIENT_SECRET_FINTO,
  GARMIN_TOKEN_ENC_KEY: CHIAVE_FINTA.toString("base64"),
};

let garmin: GarminFinto;
let deposito: DepositoMemoria;
let orologio: Orologio;
let sd: DipendenzeServizio;
/** Durata finta (ms) di ogni chiamata a Garmin, per URL. */
let costo: (r: RichiestaGarmin) => number;
/** Ultima risposta 200 del token endpoint (per sapere quale refresh e' stato emesso). */
let ultimaRispostaToken: RispostaGarmin | null;

/** Trasporto che fa passare il tempo finto come una chiamata vera, poi risponde col Garmin finto. */
const trasportoLento = async (r: RichiestaGarmin): Promise<RispostaGarmin> => {
  orologio.avanza(costo(r) / 1000);
  const risposta = await garmin.trasporto(r);
  if (r.url === GARMIN_TOKEN_URL && risposta.status === 200) ultimaRispostaToken = risposta;
  return risposta;
};
const adessoMs = () => orologio.ora().getTime();

beforeEach(() => {
  garmin = new GarminFinto();
  deposito = new DepositoMemoria();
  orologio = new Orologio();
  costo = () => 0;
  ultimaRispostaToken = null;
  sd = {
    config: configFinta() as ConfigCompleta, deposito, trasporto: trasportoLento, ora: orologio.ora,
    casuale: casuale43, uuid: () => crypto.randomUUID(),
  };
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("nessuna rete"); }));
  for (const m of ["log", "info", "warn", "error", "debug"] as const) vi.spyOn(console, m).mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Il cron reale; restituisce il corpo e quanto tempo finto ha consumato. */
async function cron() {
  const inizio = adessoMs();
  const r = await gestisciCronCancellazioni(new Request("https://www.fitmesh.fit/api/cron/garmin-cancellazioni", {
    headers: { authorization: `Bearer ${SEGRETO}` },
  }), {
    env: ENV_ON, creaAdmin: () => { throw new Error("deposito iniettato"); }, creaDeposito: () => deposito,
    trasporto: trasportoLento, ora: orologio.ora, adessoMs,
  });
  expect(r.status).toBe(200);
  return { j: (await r.json()) as Record<string, any>, durataMs: adessoMs() - inizio };
}

const rinnoviChiesti = () =>
  garmin.richieste.filter((r) => r.url === GARMIN_TOKEN_URL && new URLSearchParams(r.body ?? "").get("grant_type") === "refresh_token");

async function collegaMolti(n: number) {
  const utenti = Array.from({ length: n }, (_, i) => utenteSintetico(i + 1));
  for (const [i, u] of utenti.entries()) await collegaDiretto(sd, garmin, u, `garmin-finto-budget-${i}`);
  return utenti;
}

describe("politica del budget: numeri coerenti con maxDuration della route", () => {
  it("budget unico ben sotto maxDuration (60 s), e copre almeno una cancellazione completa", () => {
    const route = readFileSync(path.join(__dirname, "../../app/api/cron/garmin-cancellazioni/route.ts"), "utf8");
    const m = /export const maxDuration = (\d+);/.exec(route);
    expect(m).not.toBeNull();
    const maxMs = Number(m![1]) * 1000;
    expect(maxMs).toBe(60_000);
    // Almeno 10 s fra la fine del budget e l'uccisione della funzione.
    expect(B).toBeLessThanOrEqual(maxMs - 10_000);
    // Una cancellazione puo' fare due chiamate (rinnovo + DELETE) e poi salvare.
    expect(2 * T + S).toBeLessThanOrEqual(B);
    expect(POLITICA.leaseRinnovoS * 1000).toBeGreaterThan(T + S);
  });
});

describe("rinnovi: tanti utenti, il cron si ferma in tempo e riprende il giorno dopo", () => {
  it("30 connessioni in scadenza, 2 s a rinnovo: si ferma prima del budget, nessuna persa, finite in 3 giorni", async () => {
    const utenti = await collegaMolti(30);
    orologio.avanza(80 * GIORNO);
    costo = (r) => (r.url === GARMIN_TOKEN_URL ? 2_000 : 0);
    // Parte un rinnovo finche' il residuo copre T + S: inizi a 0, 2, ..., 24 s (con 45/15/5 s).
    const perGiorno = Math.floor((B - T - S) / 2_000) + 1;

    const g1 = await cron();
    expect(g1.j.rinnovi).toMatchObject({
      candidati: POLITICA.rinnoviPerCron, rinnovati: perGiorno, rinviati: POLITICA.rinnoviPerCron - perGiorno,
      interruzione: "tempo", riautorizzazione: 0,
    });
    expect(rinnoviChiesti()).toHaveLength(perGiorno);
    expect(g1.durataMs).toBeLessThanOrEqual(B);

    let rinnovati = perGiorno;
    for (let giorno = 2; giorno <= 3; giorno += 1) {
      orologio.avanza(GIORNO);
      const g = await cron();
      expect(g.durataMs).toBeLessThanOrEqual(B);
      expect(g.j.rinnovi.riautorizzazione).toBe(0);
      rinnovati += g.j.rinnovi.rinnovati;
    }
    expect(rinnovati).toBe(30);
    for (const u of utenti) {
      expect(deposito.conn.get(u)).toMatchObject({ stato: "attiva", versioneToken: 2, leaseId: null });
    }
  });

  it("cancellazioni lente (rinnovo 15 s + DELETE 15 s): poi nessun rinnovo parte, tutti rinviati e fatti il giorno dopo", async () => {
    const utenti = await collegaMolti(4);
    orologio.avanza(80 * GIORNO);
    deposito.cancellazioniRichieste.add(utenti[0]);
    costo = (r) => (r.url === GARMIN_TOKEN_URL || r.url === GARMIN_REGISTRATION_URL ? T : 0);
    const g1 = await cron();
    expect(g1.j).toMatchObject({ confermata: 1, rinviati: 0 });
    expect(g1.j.rinnovi).toMatchObject({ candidati: 3, rinnovati: 0, rinviati: 3, interruzione: "tempo" });
    expect(rinnoviChiesti()).toHaveLength(1); // solo quello della cancellazione
    expect(g1.durataMs).toBeLessThanOrEqual(B);

    orologio.avanza(GIORNO);
    costo = (r) => (r.url === GARMIN_TOKEN_URL ? 1_000 : 0);
    const g2 = await cron();
    expect(g2.j.rinnovi).toMatchObject({ candidati: 3, rinnovati: 3, rinviati: 0, interruzione: "nessuna" });
  });
});

describe("cancellazioni dentro lo stesso budget", () => {
  it("DELETE da 8 s: parte solo se il residuo copre due chiamate + salvataggio, il resto il giorno dopo", async () => {
    const utenti = await collegaMolti(4);
    for (const u of utenti) deposito.cancellazioniRichieste.add(u);
    costo = (r) => (r.url === GARMIN_REGISTRATION_URL ? 8_000 : 0);
    // Access ancora valido: nessun rinnovo, una sola chiamata a testa. Inizi a 0 e 8 s
    // (residuo 45 e 37 >= 35); a 16 s il residuo (29) non copre 2 T + S.
    const g1 = await cron();
    expect(g1.j).toMatchObject({ confermata: 2, rinviati: 2, errori: 0 });
    expect(g1.durataMs).toBeLessThanOrEqual(B);
    expect(garmin.revocheRicevute).toBe(2);

    orologio.avanza(GIORNO);
    const g2 = await cron();
    expect(g2.j).toMatchObject({ confermata: 2, rinviati: 0 });
    expect(garmin.revocheRicevute).toBe(4);
  });
});

describe("rinnovo vicino al limite: non parte", () => {
  async function unoInScadenza() {
    const [u] = await collegaMolti(1);
    orologio.avanza(80 * GIORNO);
    return u;
  }

  it("residuo T + S - 1 ms: nessuna chiamata, lease rilasciata, connessione intatta, rinviato", async () => {
    const u = await unoInScadenza();
    const prima = { ...deposito.conn.get(u)! };
    const c = await rinnovaGarminInScadenza(sd, { scadenza: { adessoMs, fineMs: adessoMs() + T + S - 1 } });
    expect(c).toMatchObject({ candidati: 1, rinnovati: 0, rinviati: 1, interruzione: "tempo" });
    expect(rinnoviChiesti()).toHaveLength(0);
    expect(deposito.conn.get(u)).toMatchObject({ stato: "attiva", leaseId: null, versioneToken: prima.versioneToken,
      refresh: prima.refresh });
  });

  it("residuo esattamente T + S: il rinnovo parte e si salva", async () => {
    const u = await unoInScadenza();
    const c = await rinnovaGarminInScadenza(sd, { scadenza: { adessoMs, fineMs: adessoMs() + T + S } });
    expect(c).toMatchObject({ candidati: 1, rinnovati: 1, rinviati: 0 });
    expect(deposito.conn.get(u)?.versioneToken).toBe(2);
  });

  it("lease ottenuta lentamente (database lento): il controllo sta DOPO la lease, la chiamata non parte", async () => {
    const u = await unoInScadenza();
    const originale = deposito.rinnovoAcquisisci.bind(deposito);
    vi.spyOn(deposito, "rinnovoAcquisisci").mockImplementation(async (...a) => {
      orologio.avanza(10);
      return originale(...a);
    });
    const esito = await rinnovaRefreshInScadenza(sd, u, POLITICA.sogliaRinnovoRefreshS,
      { adessoMs, fineMs: adessoMs() + T + S + 5_000 });
    expect(esito).toBe("rinviato");
    expect(rinnoviChiesti()).toHaveLength(0);
    expect(deposito.conn.get(u)).toMatchObject({ stato: "attiva", leaseId: null, versioneToken: 1 });
  });
});

describe("dopo una risposta 200 il nuovo refresh si salva SEMPRE", () => {
  it("la chiamata consuma tutto il timeout: dopo il 200 il residuo e' sotto soglia, ma il salvataggio avviene", async () => {
    const [u] = await collegaMolti(1);
    orologio.avanza(80 * GIORNO);
    costo = (r) => (r.url === GARMIN_TOKEN_URL ? T : 0);
    const c = await rinnovaGarminInScadenza(sd, { scadenza: { adessoMs, fineMs: adessoMs() + T + S } });
    expect(c).toMatchObject({ rinnovati: 1, conferme_perse: 0, errori: 0 });
    const riga = deposito.conn.get(u)!;
    expect(riga.versioneToken).toBe(2);
    // Il refresh salvato e' proprio l'ultimo emesso da Garmin (rotazione, §3).
    const emesso = JSON.parse(ultimaRispostaToken!.testo).refresh_token as string;
    expect(decifra(CHIAVE_FINTA, "k1", "refresh", u, riga.refresh!)).toBe(emesso);
    // Il finto ha invalidato il refresh precedente: il rinnovo dopo funziona solo col nuovo.
    orologio.avanza(80 * GIORNO);
    costo = () => 0;
    expect(await rinnovaRefreshInScadenza(sd, u, POLITICA.sogliaRinnovoRefreshS)).toBe("rinnovato");
  });

  it("anche nel cron: rinnovo partito esattamente al limite e durato T, salvato prima della fine del budget", async () => {
    const [chiede, resta] = await collegaMolti(2);
    orologio.avanza(80 * GIORNO);
    deposito.cancellazioniRichieste.add(chiede);
    // Cancellazione: rinnovo T + DELETE (B - 2T - S) = residuo esattamente T + S per il rinnovo programmato.
    const durataDelete = B - 2 * T - S;
    costo = (r) => (r.url === GARMIN_TOKEN_URL ? T : r.url === GARMIN_REGISTRATION_URL ? durataDelete : 0);
    const g = await cron();
    expect(g.j).toMatchObject({ confermata: 1 });
    expect(g.j.rinnovi).toMatchObject({ candidati: 1, rinnovati: 1, conferme_perse: 0, rinviati: 0 });
    expect(rinnoviChiesti()).toHaveLength(2);
    expect(g.durataMs).toBe(B - S);
    expect(deposito.conn.get(resta)?.versioneToken).toBe(2);
  });

  it("conferma persa dopo un 200 (lease scaduta): esito distinto, contato e registrato", async () => {
    await collegaMolti(1);
    orologio.avanza(80 * GIORNO);
    const righe: string[] = [];
    vi.mocked(console.info).mockImplementation((...a: unknown[]) => { righe.push(a.map(String).join(" ")); });
    vi.spyOn(deposito, "rinnovoConferma").mockResolvedValueOnce("lease_persa");
    const c = await rinnovaGarminInScadenza(sd, { scadenza: { adessoMs, fineMs: adessoMs() + B } });
    expect(c).toMatchObject({ rinnovati: 0, conferme_perse: 1, errori: 0 });
    expect(righe.join("\n")).toContain('"garmin":"rinnovo_conferma_persa"');
  });

  it("salvataggio che fallisce dopo un 200: conferma persa (non un errore generico), registrata", async () => {
    await collegaMolti(1);
    orologio.avanza(80 * GIORNO);
    const righe: string[] = [];
    vi.mocked(console.info).mockImplementation((...a: unknown[]) => { righe.push(a.map(String).join(" ")); });
    vi.spyOn(deposito, "rinnovoConferma").mockRejectedValueOnce(new Error("db giu'"));
    const c = await rinnovaGarminInScadenza(sd, { scadenza: { adessoMs, fineMs: adessoMs() + B } });
    expect(c).toMatchObject({ rinnovati: 0, conferme_perse: 1 });
    expect(righe.join("\n")).toContain('"garmin":"rinnovo_conferma_persa"');
    expect(righe.join("\n")).not.toContain("db giu'");
  });
});
