/**
 * 193 (27/11/2026 notte, revisione REVISIONE-GARMIN-SITO-TESTI-CRON.md, punti 4 e 5).
 *
 *  Durata promessa nei testi (informativa §7 e /delete-account): i dati di
 *  revoca si cancellano ENTRO 7 giorni dal momento in cui la richiesta di
 *  cancellazione e' registrata. Il caso peggiore previsto e' la richiesta dal
 *  sito (o via email, segnata come fa il sito) senza la chiamata del browser,
 *  appena dopo un'esecuzione del cron orario: il passaggio alla coda arriva
 *  fino a un'ora dopo, e la riga scaduta si cancella fino a un'ora dopo la
 *  scadenza (la pulizia gira solo col cron). Quindi la scadenza della riga
 *  deve stare sotto i 7 giorni di due intervalli del cron piu' un margine per
 *  la durata dell'esecuzione, la lease della riga e l'imprecisione della
 *  consegna dei cron di Vercel.
 *
 *  Garmin che risponde SUBITO con un errore (5xx o rete), con piu' richieste
 *  dal sito pendenti e una sola esecuzione del cron: tutte passano alla coda,
 *  nessuna si perde alla cascata. Il lotto dei tentativi si ferma dopo due
 *  guasti di fila, il passaggio alla coda no.
 *
 * Tutto in memoria, Garmin finto, `fetch` spento.
 */
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GARMIN_REGISTRATION_URL, GARMIN_TOKEN_URL } from "./config";
import { gestisciCronRevoche } from "./cron";
import { casuale43 } from "./cripto";
import { DepositoMemoria } from "./deposito-memoria";
import { gestisciScollegamento } from "./http";
import {
  CHIAVE_FINTA, CLIENT_ID_FINTO, CLIENT_SECRET_FINTO, GARMIN_UTENTE_1, GarminFinto, JWT_A, Orologio, UTENTE_A,
  collegaDiretto, configFinta, dipendenzeFinte, richiesta, utenteSintetico,
} from "./prova-sintetica";
import { POLITICA_REVOCHE } from "./revoche";
import type { ConfigCompleta, DipendenzeServizio } from "./servizio";
import { ErroreTrasporto, type RichiestaGarmin, type RispostaGarmin } from "./trasporto";

const ORA = 3600;
const GIORNO = 86_400;
/** La durata scritta nei testi pubblici (in cifre, indipendente dal codice). */
const GIORNI_NEI_TESTI = 7;
const SEGRETO = "cron-segreto-finto-durata-guasti";
const CRED = {
  CRON_SECRET: SEGRETO,
  GARMIN_CLIENT_ID: CLIENT_ID_FINTO,
  GARMIN_CLIENT_SECRET: CLIENT_SECRET_FINTO,
  GARMIN_TOKEN_ENC_KEY: CHIAVE_FINTA.toString("base64"),
};

let garmin: GarminFinto;
let deposito: DepositoMemoria;
let orologio: Orologio;
let sd: DipendenzeServizio;
let giu = false;

const trasporto = async (r: RichiestaGarmin): Promise<RispostaGarmin> => {
  if (giu && (r.url === GARMIN_REGISTRATION_URL || r.url === GARMIN_TOKEN_URL)) {
    garmin.richieste.push(r);
    throw new ErroreTrasporto("rete");
  }
  return garmin.trasporto(r);
};

beforeEach(() => {
  garmin = new GarminFinto();
  deposito = new DepositoMemoria();
  orologio = new Orologio();
  giu = false;
  sd = {
    config: configFinta() as ConfigCompleta, deposito, trasporto, ora: orologio.ora,
    casuale: casuale43, uuid: () => crypto.randomUUID(),
  };
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("nessuna rete"); }));
  for (const m of ["log", "info", "debug", "error", "warn"] as const) vi.spyOn(console, m).mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const deleteGarmin = () => garmin.richieste.filter((r) => r.url === GARMIN_REGISTRATION_URL).length;

async function cron(flag: string) {
  const r = await gestisciCronRevoche(new Request("https://www.fitmesh.fit/api/cron/garmin-revoche", {
    headers: { authorization: `Bearer ${SEGRETO}` },
  }), {
    env: { ...CRED, GARMIN_DIRECT_ENABLED: flag }, creaAdmin: () => { throw new Error("deposito iniettato"); },
    creaDeposito: () => deposito, trasporto, ora: orologio.ora, adessoMs: () => orologio.ora().getTime(),
  });
  return { status: r.status, j: (await r.json()) as Record<string, any> };
}

/** Revisione R2 (27/11 notte): cron senza le credenziali di Garmin (configurazione rotta): 503, nessuna chiamata. */
async function cronSenzaCredenziali(flag: string) {
  const r = await gestisciCronRevoche(new Request("https://www.fitmesh.fit/api/cron/garmin-revoche", {
    headers: { authorization: `Bearer ${SEGRETO}` },
  }), {
    env: { CRON_SECRET: SEGRETO, GARMIN_DIRECT_ENABLED: flag }, creaAdmin: () => { throw new Error("deposito iniettato"); },
    creaDeposito: () => deposito, trasporto, ora: orologio.ora, adessoMs: () => orologio.ora().getTime(),
  });
  return r.status;
}

describe("durata: i dati di revoca si cancellano entro i giorni dichiarati nei testi", () => {
  it("la scadenza della riga lascia spazio a due intervalli del cron orario e al margine", () => {
    const p = POLITICA_REVOCHE;
    expect(p.giorniDichiarati).toBe(GIORNI_NEI_TESTI);
    expect(p.intervalloCronS).toBe(ORA);
    expect(p.margineEsecuzioneS).toBeGreaterThanOrEqual(60 + p.leaseS); // maxDuration della route + lease della riga
    expect(p.durataMassimaS + 2 * p.intervalloCronS + p.margineEsecuzioneS).toBeLessThanOrEqual(p.giorniDichiarati * GIORNO);
    // I tentativi non si accorciano piu' del necessario: almeno 6 giorni e mezzo.
    expect(p.durataMassimaS).toBeGreaterThanOrEqual(6.5 * GIORNO);
  });

  it("l'intervallo dichiarato e' quello di vercel.json e il tetto della route sta nel margine", () => {
    const cfg = JSON.parse(readFileSync(path.resolve(__dirname, "../../vercel.json"), "utf8")) as {
      crons: { path: string; schedule: string }[];
    };
    const voce = cfg.crons.find((c) => c.path === "/api/cron/garmin-revoche");
    expect(voce?.schedule).toMatch(/^\d{1,2} \* \* \* \*$/); // una volta l'ora
    const route = readFileSync(path.resolve(__dirname, "../../app/api/cron/garmin-revoche/route.ts"), "utf8");
    const max = Number(/export const maxDuration = (\d+);/.exec(route)?.[1]);
    expect(max).toBeGreaterThan(0);
    expect(max + POLITICA_REVOCHE.leaseS).toBeLessThanOrEqual(POLITICA_REVOCHE.margineEsecuzioneS);
  });

  for (const flag of ["true", "false"] as const) {
    it(`flag ${flag}, caso peggiore dal sito: richiesta appena dopo un cron, senza la chiamata del browser, Garmin sempre giu': riga cancellata entro 7 giorni`, async () => {
      await collegaDiretto(sd, garmin, UTENTE_A, GARMIN_UTENTE_1);
      giu = true;
      const richiestaMs = orologio.ora().getTime();
      deposito.richiediCancellazione(UTENTE_A, orologio.ora()); // solo il trigger su privacy_consents
      let cancellataMs: number | null = null;
      let ultimoTentativoMs = 0;
      for (let ore = 1; ore <= 8 * 24 && cancellataMs === null; ore += 1) {
        orologio.avanza(ORA); // il cron dopo arriva un'ora piu' tardi
        const prima = garmin.richieste.length; // DELETE o rinnovo del token: un tentativo
        await cron(flag);
        if (garmin.richieste.length > prima) ultimoTentativoMs = orologio.ora().getTime();
        if (ore === 24) deposito.cancellaUtente(UTENTE_A); // gdpr_process_deletions a 24 ore
        if (ore > 1 && deposito.revoche.size === 0) cancellataMs = orologio.ora().getTime();
      }
      expect(cancellataMs).not.toBeNull();
      expect(cancellataMs! - richiestaMs).toBeLessThanOrEqual(GIORNI_NEI_TESTI * GIORNO * 1000);
      expect(deposito.esiti.get("esaurita")).toBe(1);
      expect(deposito.esiti.get("persa_in_cascata")).toBeUndefined();
      // I tentativi arrivano fin quasi alla fine: l'ultimo oltre i 6 giorni.
      expect(ultimoTentativoMs - richiestaMs).toBeGreaterThan(6 * GIORNO * 1000);
    });
  }

  it("dall'app (passaggio alla coda subito), Garmin sempre giu': riga cancellata entro 7 giorni", async () => {
    await collegaDiretto(sd, garmin, UTENTE_A, GARMIN_UTENTE_1);
    giu = true;
    const richiestaMs = orologio.ora().getTime();
    const { deps } = dipendenzeFinte({ garmin, deposito, orologio });
    const res = await gestisciScollegamento(
      richiesta("DELETE", "/api/v1/garmin/connection", JWT_A, { motivo: "cancellazione_account" }), { ...deps, trasporto });
    expect(res.status).toBe(502);
    deposito.cancellaUtente(UTENTE_A); // delete_current_user subito
    let cancellataMs: number | null = null;
    for (let ore = 1; ore <= 8 * 24 && cancellataMs === null; ore += 1) {
      orologio.avanza(ORA);
      await cron("true");
      if (deposito.revoche.size === 0) cancellataMs = orologio.ora().getTime();
    }
    expect(cancellataMs! - richiestaMs).toBeLessThanOrEqual(GIORNI_NEI_TESTI * GIORNO * 1000);
  });
});

/**
 * Revisione R2 (REVISIONE-GARMIN-SITO-TESTI-R2.md, punto 1): la scadenza della
 * riga parte dalla REGISTRAZIONE della richiesta (privacy_consents), non dal
 * passaggio alla coda. Il passaggio puo' ritardare (credenziali assenti, cron
 * saltati, lotto pieno): la riga deve sparire comunque entro 7 giorni dalla
 * richiesta.
 */
describe("durata: la scadenza conta dalla registrazione della richiesta, non dal passaggio alla coda", () => {
  for (const flag of ["true", "false"] as const) {
    for (const oreSenza of [0, 3, 12, 23]) {
      it(`flag ${flag}, richiesta dal sito, ${oreSenza} ore senza credenziali, Garmin sempre giu': riga cancellata entro 7 giorni dalla richiesta`, async () => {
        await collegaDiretto(sd, garmin, UTENTE_A, GARMIN_UTENTE_1);
        giu = true;
        const richiestaMs = orologio.ora().getTime();
        deposito.richiediCancellazione(UTENTE_A, orologio.ora()); // solo il trigger su privacy_consents
        let cancellataMs: number | null = null;
        let ultimoTentativoMs = 0;
        let accodata = false;
        for (let ore = 1; ore <= 8 * 24 && cancellataMs === null; ore += 1) {
          orologio.avanza(ORA);
          const prima = garmin.richieste.length;
          if (ore <= oreSenza) expect(await cronSenzaCredenziali(flag)).toBe(503);
          else await cron(flag);
          if (garmin.richieste.length > prima) ultimoTentativoMs = orologio.ora().getTime();
          if (deposito.revoche.size > 0) accodata = true;
          if (ore === 24) deposito.cancellaUtente(UTENTE_A); // gdpr_process_deletions a 24 ore
          if (accodata && deposito.revoche.size === 0) cancellataMs = orologio.ora().getTime();
        }
        expect(accodata).toBe(true);
        expect(cancellataMs).not.toBeNull();
        expect(cancellataMs! - richiestaMs).toBeLessThanOrEqual(GIORNI_NEI_TESTI * GIORNO * 1000);
        expect(deposito.esiti.get("esaurita")).toBe(1);
        expect(deposito.esiti.get("persa_in_cascata")).toBeUndefined();
        expect(ultimoTentativoMs - richiestaMs).toBeGreaterThan(6 * GIORNO * 1000);
      });
    }

    it(`flag ${flag}, richiesta gia' oltre la durata quando la coda la vede, Garmin giu': un solo tentativo, poi la riga si cancella al cron dopo`, async () => {
      await collegaDiretto(sd, garmin, UTENTE_A, GARMIN_UTENTE_1);
      giu = true;
      deposito.richiediCancellazione(UTENTE_A, orologio.ora());
      // Cron orario e cascata fermi per 166 ore (oltre le 165 della coda).
      orologio.avanza(166 * ORA);
      const prima = garmin.richieste.length;
      const r = await cron(flag);
      expect(r.status).toBe(200);
      expect(garmin.richieste.length - prima).toBe(1); // un solo tentativo
      expect(deposito.conn.get(UTENTE_A)?.refresh).toBeNull(); // i token non restano sulla connessione
      // Nessun ritentativo: l'ora dopo nessuna chiamata, la riga e' cancellata.
      orologio.avanza(ORA);
      const dopo = garmin.richieste.length;
      await cron(flag);
      expect(garmin.richieste.length).toBe(dopo);
      expect(deposito.revoche.size).toBe(0);
      expect(deposito.esiti.get("esaurita")).toBe(1);
    });

    it(`flag ${flag}, richiesta gia' oltre la durata, Garmin su: il tentativo unico revoca`, async () => {
      await collegaDiretto(sd, garmin, UTENTE_A, GARMIN_UTENTE_1);
      deposito.richiediCancellazione(UTENTE_A, orologio.ora());
      orologio.avanza(166 * ORA);
      const r = await cron(flag);
      expect(r.status).toBe(200);
      expect(garmin.revocheRicevute).toBe(1);
      expect(deposito.revoche.size).toBe(0);
      expect(deposito.esiti.get("confermata")).toBe(1);
    });
  }

  it("dall'app la scadenza parte gia' alla richiesta: 165 ore dal passaggio, che e' la richiesta", async () => {
    await collegaDiretto(sd, garmin, UTENTE_A, GARMIN_UTENTE_1);
    giu = true;
    const richiestaMs = orologio.ora().getTime();
    const { deps } = dipendenzeFinte({ garmin, deposito, orologio });
    const res = await gestisciScollegamento(
      richiesta("DELETE", "/api/v1/garmin/connection", JWT_A, { motivo: "cancellazione_account" }), { ...deps, trasporto });
    expect(res.status).toBe(502);
    const [riga] = [...deposito.revoche.values()];
    expect(riga.scadeIl.getTime() - richiestaMs).toBe(POLITICA_REVOCHE.durataMassimaS * 1000);
  });
});

describe("Garmin risponde subito con un errore: le richieste dal sito passano tutte alla coda in una sola esecuzione", () => {
  const casi = [
    ["5xx sulla DELETE", () => garmin.guasti.set(GARMIN_REGISTRATION_URL, [{ status: 503 }, { status: 503 }])],
    ["rete giu' sulla DELETE", () => garmin.guasti.set(GARMIN_REGISTRATION_URL, ["rete", "rete"])],
  ] as const;
  for (const flag of ["true", "false"] as const) {
    for (const [nome, guasta] of casi) {
      it(`flag ${flag}, ${nome}: 4 richieste, 2 tentate, 4 su 4 in coda, nessuna persa alla cascata, poi tutte revocate`, async () => {
        const utenti = Array.from({ length: 4 }, (_, i) => utenteSintetico(i + 1));
        for (const [i, u] of utenti.entries()) {
          await collegaDiretto(sd, garmin, u, `garmin-finto-guasti-${i}`);
          deposito.richiediCancellazione(u, orologio.ora()); // la chiamata del browser non arriva
        }
        guasta();
        orologio.avanza(ORA);
        const r = await cron(flag);
        expect(r.status).toBe(200);
        expect(deleteGarmin()).toBe(POLITICA_REVOCHE.guastiPerFermare); // subito, nessun timeout
        expect(r.j.interruzione).toBe("garmin_non_raggiungibile");
        expect(r.j.cancellazioni).toMatchObject({ richieste: 4, in_coda: 4, errori: 0 });
        expect(deposito.revoche.size).toBe(4);
        for (const u of utenti) {
          expect(deposito.conn.get(u)?.stato).toBe("chiusa");
          expect(deposito.conn.get(u)?.refresh).toBeNull();
        }
        // Cascata delle 24 ore: nessuna perdita, le righe restano.
        for (const u of utenti) deposito.cancellaUtente(u);
        expect(deposito.esiti.get("persa_in_cascata")).toBeUndefined();
        expect(deposito.revoche.size).toBe(4);
        // Garmin di nuovo su: l'ora dopo tutte revocate.
        orologio.avanza(ORA);
        await cron(flag);
        expect(garmin.revocheRicevute).toBe(4);
        expect(deposito.revoche.size).toBe(0);
        expect(deposito.esiti.get("confermata")).toBe(4);
      });
    }
  }
});
