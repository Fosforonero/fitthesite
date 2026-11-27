/**
 * 193 (28/11/2026): rilievi minori della revisione R2 della revoca Garmin
 * (REVISIONE-REVOCA-GARMIN-R2.md), con le scelte di Matteo:
 *  m4a la fase 1 del cron orario (pulizia delle righe scadute) che lancia da'
 *      un avviso di livello warning, con e senza credenziali;
 *  m4b quando crescono le revoche perse nella cascata (`persa_in_cascata`) il
 *      cron da' un avviso, una volta per ogni revoca persa;
 *  m5  il solo passaggio alla coda non chiama Garmin: quando il lotto e'
 *      interrotto (o il tempo non basta piu' per tentare) le richieste dal sito
 *      passano lo stesso alla coda, finche' il residuo copre le scritture;
 *  m3  attesa della lease del rinnovo ordinario: al piu' 4 s (era 6 s), piu'
 *      lontano dal tetto di 10 s dell'app 193.
 *
 * Tutto in memoria, Garmin finto, `fetch` spento.
 */
import crypto from "node:crypto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GARMIN_REGISTRATION_URL, POLITICA, type GarminConfig } from "./config";
import { gestisciCronRevoche } from "./cron";
import { casuale43 } from "./cripto";
import { DepositoMemoria } from "./deposito-memoria";
import { gestisciScollegamento, type DipendenzeRoute } from "./http";
import {
  CHIAVE_FINTA, CLIENT_ID_FINTO, CLIENT_SECRET_FINTO, GARMIN_UTENTE_1, GarminFinto, JWT_A, Orologio, UTENTE_A,
  collegaDiretto, configFinta, dipendenzeFinte, richiesta, utenteSintetico,
} from "./prova-sintetica";
import { POLITICA_REVOCHE } from "./revoche";
import type { ConfigCompleta, DipendenzeServizio } from "./servizio";
import { ErroreTrasporto, type RichiestaGarmin, type RispostaGarmin } from "./trasporto";

const ORA = 3600;
const SEGRETO = "cron-segreto-finto-minori-r2";
const CRED = {
  CRON_SECRET: SEGRETO,
  GARMIN_CLIENT_ID: CLIENT_ID_FINTO,
  GARMIN_CLIENT_SECRET: CLIENT_SECRET_FINTO,
  GARMIN_TOKEN_ENC_KEY: CHIAVE_FINTA.toString("base64"),
  GARMIN_DIRECT_ENABLED: "false",
};
const SENZA_CRED = { CRON_SECRET: SEGRETO, GARMIN_DIRECT_ENABLED: "false" };
const SPENTA: GarminConfig = { enabled: false };

let garmin: GarminFinto;
let deposito: DepositoMemoria;
let orologio: Orologio;
let sd: DipendenzeServizio;
let avvisi: string[];
/** DELETE registration: giu' (timeout dopo `costoDeleteMs`) finche' vero. */
let deleteGiu = false;
let costoDeleteMs = 0;

const trasporto = async (r: RichiestaGarmin): Promise<RispostaGarmin> => {
  if (r.url === GARMIN_REGISTRATION_URL) {
    orologio.avanza(costoDeleteMs / 1000);
    if (deleteGiu) {
      garmin.richieste.push(r);
      throw new ErroreTrasporto("timeout");
    }
  }
  return garmin.trasporto(r);
};

beforeEach(() => {
  garmin = new GarminFinto();
  deposito = new DepositoMemoria();
  orologio = new Orologio();
  deleteGiu = false;
  costoDeleteMs = 0;
  sd = {
    config: configFinta() as ConfigCompleta, deposito, trasporto, ora: orologio.ora,
    casuale: casuale43, uuid: () => crypto.randomUUID(),
  };
  avvisi = [];
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("nessuna rete"); }));
  for (const m of ["log", "info", "debug", "error"] as const) vi.spyOn(console, m).mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation((...a: unknown[]) => { avvisi.push(a.map(String).join(" ")); });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function cron(env: Record<string, string> = CRED, attendi?: (ms: number) => Promise<void>) {
  const r = await gestisciCronRevoche(new Request("https://www.fitmesh.fit/api/cron/garmin-revoche", {
    headers: { authorization: `Bearer ${SEGRETO}` },
  }), {
    env, creaAdmin: () => { throw new Error("deposito iniettato"); }, creaDeposito: () => deposito,
    trasporto, ora: orologio.ora, adessoMs: () => orologio.ora().getTime(), attendi,
  });
  return { status: r.status, testo: await r.text() };
}
const avvisiDi = (evento: string) => avvisi.filter((a) => a.includes(`"garmin":"${evento}"`));
const deleteGarmin = () => garmin.richieste.filter((r) => r.url === GARMIN_REGISTRATION_URL).length;

function depsRoute(credenziali: (() => ReturnType<typeof configFinta> | null) | undefined): DipendenzeRoute {
  const { deps } = dipendenzeFinte({ garmin, deposito, orologio, config: SPENTA, credenziali: credenziali as never });
  return { ...deps, trasporto };
}

/** Una revoca persa nella cascata: richiesta dall'app senza credenziali (sospesa), poi delete_current_user. */
async function revocaPersa(owner: string, garminId: string, jwt?: string) {
  await collegaDiretto(sd, garmin, owner, garminId);
  if (jwt) {
    const res = await gestisciScollegamento(
      richiesta("DELETE", "/api/v1/garmin/connection", jwt, { motivo: "cancellazione_account" }), depsRoute(() => null));
    expect(res.status).toBe(502);
  } else {
    deposito.richiediCancellazione(owner, orologio.ora()); // trigger del sito; la chiamata del browser non arriva
  }
  deposito.cancellaUtente(owner);
}

describe("m4a: pulizia delle righe scadute che fallisce = avviso warning", () => {
  it.each([["con le credenziali", CRED, 500], ["senza credenziali", SENZA_CRED, 503]] as const)(
    "%s: un avviso `revoche_garmin_pulizia_fallita` per esecuzione, senza dettagli dell'errore", async (_n, env, status) => {
      deposito.revocheScadute = async () => { throw new Error("dettaglio-db-segreto"); };
      const r1 = await cron(env);
      expect(r1.status).toBe(status);
      expect(JSON.parse(r1.testo).pulizia).toBe("errore_interno");
      orologio.avanza(ORA);
      await cron(env);
      expect(avvisiDi("revoche_garmin_pulizia_fallita")).toHaveLength(2);
      expect(avvisi.join("\n")).not.toContain("dettaglio-db-segreto");
    });

  it("pulizia riuscita: nessun avviso di pulizia", async () => {
    await cron();
    expect(avvisiDi("revoche_garmin_pulizia_fallita")).toHaveLength(0);
  });
});

describe("m4b: revoche perse nella cascata = avviso quando il conteggio cresce", () => {
  it.each([["con le credenziali", CRED], ["senza credenziali", SENZA_CRED]] as const)(
    "%s: un avviso alla prima esecuzione dopo la perdita, nessuno dopo; di nuovo alla perdita seguente", async (_n, env) => {
      await revocaPersa(UTENTE_A, GARMIN_UTENTE_1, JWT_A);
      expect(deposito.esiti.get("persa_in_cascata")).toBe(1);
      const r1 = await cron(env);
      expect(JSON.parse(r1.testo).perse_in_cascata).toBe(1);
      expect(avvisiDi("revoche_garmin_perse_in_cascata")).toHaveLength(1);
      expect(avvisiDi("revoche_garmin_perse_in_cascata")[0]).toContain('"nuove":1');
      orologio.avanza(ORA);
      const r2 = await cron(env);
      expect(JSON.parse(r2.testo).perse_in_cascata).toBeUndefined();
      expect(avvisiDi("revoche_garmin_perse_in_cascata")).toHaveLength(1);
      await revocaPersa(utenteSintetico(7), "garmin-finto-persa-7");
      orologio.avanza(ORA);
      await cron(env);
      expect(avvisiDi("revoche_garmin_perse_in_cascata")).toHaveLength(2);
      expect(deposito.esiti.get("persa_in_cascata")).toBe(2);
    });

  it("le perse non entrano nei log con ID: solo il numero", async () => {
    await revocaPersa(UTENTE_A, GARMIN_UTENTE_1, JWT_A);
    const r = await cron();
    const testo = `${r.testo}\n${avvisi.join("\n")}`;
    expect(testo).not.toContain(UTENTE_A);
    expect(testo).not.toContain(GARMIN_UTENTE_1);
  });
});

describe("m5: il solo passaggio alla coda non chiede il budget di due chiamate a Garmin", () => {
  it("Garmin giu' con timeout da 15 s: una richiesta tentata, le altre del sito passano comunque alla coda", async () => {
    const utenti = Array.from({ length: 5 }, (_, i) => utenteSintetico(i + 1));
    for (const [i, u] of utenti.entries()) {
      await collegaDiretto(sd, garmin, u, `garmin-finto-m5-${i}`);
      deposito.richiediCancellazione(u, orologio.ora());
    }
    deleteGiu = true;
    costoDeleteMs = POLITICA.timeoutHttpMs;
    const r = await cron();
    const j = JSON.parse(r.testo) as Record<string, any>;
    expect(r.status).toBe(200);
    expect(deleteGarmin()).toBe(1);
    expect(j.cancellazioni).toMatchObject({ richieste: 5, in_coda: 5, errori: 0 });
    expect(deposito.revoche.size).toBe(5);
    for (const u of utenti) {
      expect(deposito.conn.get(u)?.stato).toBe("chiusa");
      expect(deposito.conn.get(u)?.refresh).toBeNull();
    }
    // La cascata delle 24 ore non le perde piu'.
    for (const u of utenti) deposito.cancellaUtente(u);
    expect(deposito.esiti.get("persa_in_cascata")).toBeUndefined();
  });

  it("guardia: residuo sotto il margine delle scritture = nessun passaggio, la richiesta resta per l'ora dopo", async () => {
    await collegaDiretto(sd, garmin, UTENTE_A, GARMIN_UTENTE_1);
    deposito.richiediCancellazione(UTENTE_A, orologio.ora());
    const scadute = deposito.revocheScadute.bind(deposito);
    // La fase di pulizia consuma il budget fino a lasciare meno del margine delle scritture.
    deposito.revocheScadute = async (o) => {
      orologio.avanza((POLITICA.budgetCronMs - POLITICA.margineSalvataggioMs + 1) / 1000);
      return scadute(o);
    };
    const r = await cron();
    expect(JSON.parse(r.testo).cancellazioni).toMatchObject({ richieste: 1, in_coda: 0 });
    expect(deposito.revoche.size).toBe(0);
    expect(deposito.conn.get(UTENTE_A)?.stato).toBe("scollegamento_incerto");
    expect(deposito.conn.get(UTENTE_A)?.refresh).not.toBeNull();
  });
});

describe("m3: attesa della lease del rinnovo ordinario al piu' 4 s", () => {
  it("costante: 4 s, a passi di 500 ms, sotto il tetto di 10 s dell'app", () => {
    expect(POLITICA_REVOCHE.attesaLeaseMs).toBe(4_000);
    expect(POLITICA_REVOCHE.passoAttesaLeaseMs).toBe(500);
  });

  it("rinnovo ordinario che non finisce: la richiesta dell'app aspetta in tutto 4 s, poi 502 con la lease altrui intatta", async () => {
    await collegaDiretto(sd, garmin, UTENTE_A, GARMIN_UTENTE_1);
    const LEASE = "0f0f0f0f-0000-4000-8000-00000000000e";
    const acq = await deposito.rinnovoAcquisisci(UTENTE_A, LEASE, orologio.ora(), POLITICA.leaseRinnovoS);
    expect(acq.esito).toBe("ok");
    const attese: number[] = [];
    const { deps } = dipendenzeFinte({ garmin, deposito, orologio });
    const res = await gestisciScollegamento(
      richiesta("DELETE", "/api/v1/garmin/connection", JWT_A, { motivo: "cancellazione_account" }),
      { ...deps, trasporto, attendi: async (ms: number) => { attese.push(ms); orologio.avanza(ms / 1000); } } as DipendenzeRoute);
    expect(res.status).toBe(502);
    expect(attese.reduce((a, b) => a + b, 0)).toBe(4_000);
    expect(deposito.conn.get(UTENTE_A)?.leaseId).toBe(LEASE);
  });
});
