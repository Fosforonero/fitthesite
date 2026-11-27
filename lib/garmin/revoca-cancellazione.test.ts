/**
 * 193 (27/11/2026, mandato di Matteo): revoca Garmin alla RICHIESTA di
 * cancellazione dell'account, con una coda di revoche pendenti separata dal
 * cron giornaliero.
 *
 * Fonti:
 *  - Garmin OAuth2 PKCE 2.0 §6 «Delete User Registration»: «This endpoint must
 *    be called if the 3rd party website or application provides a "Delete My
 *    Account" or "Disconnect" mechanism». §7 «Deregistration notifications»:
 *    «notifies your app if the user is disconnected from their GC account, or
 *    your app calls DELETE /registration». §3: «We return a new refresh token
 *    every time you get a new access token».
 *  - Garmin Health API 2.1 §4 «Push Service», «Re-try logic»: «We will attempt
 *    to redeliver notifications once per hour for up to 7 days». La scadenza
 *    della coda (7 giorni) e' la stessa finestra.
 *  - Vercel «Usage & Pricing for Cron Jobs» (aggiornata 2026-07-15): Pro
 *    «Once per minute»; Hobby «Once per day». «Managing Cron Jobs»
 *    (2026-08-11): «Vercel will not retry an invocation if a cron job fails»;
 *    consegna «best effort», anche doppia.
 *
 * Tutto in memoria, Garmin finto, `fetch` spento. Il SQL vero e' provato in
 * revoche.pg.test.ts sul PostgreSQL usa-e-getta dell'host.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { revocaGarminAllaRichiestaDiCancellazione } from "./cancellazione-sito";
import { gestisciCronRevoche } from "./cron";
import { GARMIN_REGISTRATION_URL, GARMIN_TOKEN_URL, POLITICA } from "./config";
import { casuale43, decifra } from "./cripto";
import { DepositoMemoria } from "./deposito-memoria";
import { gestisciScollegamento } from "./http";
import { riceviNotifica } from "./ingestione/ricezione";
import type { DepositoIngestione } from "./ingestione/deposito-ingestione";
import { VERIFICATORE_SOLO_TEST } from "./ingestione/prova-ingestione";
import {
  CHIAVE_FINTA, CLIENT_ID_FINTO, CLIENT_SECRET_FINTO, GARMIN_UTENTE_1, GarminFinto, JWT_A, Orologio, UTENTE_A,
  UTENTE_B, collegaDiretto, configFinta, dipendenzeFinte, richiesta,
} from "./prova-sintetica";
import { POLITICA_REVOCHE, ritardoDopo, scadenzaRevoca } from "./revoche";
import { verificaPermessi, type ConfigCompleta, type DipendenzeServizio } from "./servizio";
import { ErroreTrasporto, type RichiestaGarmin, type RispostaGarmin } from "./trasporto";

const ORA = 3600;
const GIORNO = 86_400;
const SEGRETO = "cron-segreto-finto-revoche";
const ENV_CRED = {
  CRON_SECRET: SEGRETO,
  GARMIN_CLIENT_ID: CLIENT_ID_FINTO,
  GARMIN_CLIENT_SECRET: CLIENT_SECRET_FINTO,
  GARMIN_TOKEN_ENC_KEY: CHIAVE_FINTA.toString("base64"),
};

let garmin: GarminFinto;
let deposito: DepositoMemoria;
let orologio: Orologio;
let sd: DipendenzeServizio;
let log: string[];
let avvisi: string[];
/** Garmin «giu'» per le DELETE (e, se `anchetoken`, per il token endpoint) fino a questo istante. */
let giuFinoMs = 0;
let giuAncheToken = false;
let costoMs: (r: RichiestaGarmin) => number;
let istantiDelete: number[];
let t0: number;

const trasporto = async (r: RichiestaGarmin): Promise<RispostaGarmin> => {
  orologio.avanza(costoMs(r) / 1000);
  if (r.url === GARMIN_REGISTRATION_URL) istantiDelete.push(orologio.ora().getTime());
  const giu = orologio.ora().getTime() < giuFinoMs &&
    (r.url === GARMIN_REGISTRATION_URL || (giuAncheToken && r.url === GARMIN_TOKEN_URL));
  if (giu) {
    garmin.richieste.push(r);
    throw new ErroreTrasporto("timeout");
  }
  return garmin.trasporto(r);
};

beforeEach(() => {
  garmin = new GarminFinto();
  deposito = new DepositoMemoria();
  orologio = new Orologio();
  t0 = orologio.ora().getTime();
  giuFinoMs = 0;
  giuAncheToken = false;
  costoMs = () => 0;
  istantiDelete = [];
  sd = {
    config: configFinta() as ConfigCompleta, deposito, trasporto, ora: orologio.ora,
    casuale: casuale43, uuid: () => crypto.randomUUID(),
  };
  log = [];
  avvisi = [];
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("nessuna rete"); }));
  for (const m of ["log", "info", "debug", "error"] as const) {
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => { log.push(a.map(String).join(" ")); });
  }
  vi.spyOn(console, "warn").mockImplementation((...a: unknown[]) => {
    const s = a.map(String).join(" ");
    log.push(s);
    avvisi.push(s);
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function collegaA() {
  await collegaDiretto(sd, garmin, UTENTE_A, GARMIN_UTENTE_1);
  istantiDelete = [];
}

/** La richiesta di cancellazione dell'app 193: DELETE /connection con motivo. */
async function cancellaDallApp() {
  const { deps } = dipendenzeFinte({ garmin, deposito, orologio });
  const res = await gestisciScollegamento(
    richiesta("DELETE", "/api/v1/garmin/connection", JWT_A, { motivo: "cancellazione_account" }),
    { ...deps, trasporto },
  );
  return { status: res.status, j: (await res.json()) as Record<string, any> };
}

async function cron(env: Record<string, string> = ENV_CRED, auth = `Bearer ${SEGRETO}`) {
  const r = await gestisciCronRevoche(new Request("https://www.fitmesh.fit/api/cron/garmin-revoche", {
    headers: { authorization: auth },
  }), {
    env, creaAdmin: () => { throw new Error("deposito iniettato"); }, creaDeposito: () => deposito,
    trasporto, ora: orologio.ora, adessoMs: () => orologio.ora().getTime(),
  });
  return { status: r.status, j: (await r.json()) as Record<string, any> };
}

/** Il cron orario, `ore` volte, un'ora alla volta. */
async function cronOrario(ore: number) {
  const risposte: Record<string, any>[] = [];
  for (let i = 0; i < ore; i += 1) {
    orologio.avanza(ORA);
    const r = await cron();
    expect(r.status).toBe(200);
    risposte.push(r.j);
  }
  return risposte;
}

const oreDa0 = (ms: number[]) => ms.map((m) => Math.round((m - t0) / 3_600_000));
const righe = () => [...deposito.revoche.values()];

describe("politica della coda", () => {
  it("backoff 1, 2, 4, 8, 16 ore, poi 24; scadenza 7 giorni o prima, se i token muoiono prima", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 20].map(ritardoDopo)).toEqual([1, 2, 4, 8, 16, 24, 24, 24].map((h) => h * ORA));
    // 27/11 notte: 7 giorni meno due cron orari e il margine (cancellazione entro 7 giorni dalla richiesta).
    expect(POLITICA_REVOCHE.durataMassimaS).toBe(7 * GIORNO - 3 * ORA);
    const ora = new Date("2026-11-27T10:00:00Z");
    const lontano = new Date("2027-02-01T00:00:00Z");
    expect(scadenzaRevoca(ora, { refreshScadeIl: lontano, accessScadeIl: ora }).toISOString())
      .toBe("2026-12-04T07:00:00.000Z");
    const tra3 = new Date("2026-11-30T10:00:00Z");
    expect(scadenzaRevoca(ora, { refreshScadeIl: tra3, accessScadeIl: ora }).toISOString()).toBe(tra3.toISOString());
  });

  it("il cron dedicato e' orario in vercel.json e separato da quello giornaliero", async () => {
    const { readFileSync } = await import("node:fs");
    const v = JSON.parse(readFileSync(new URL("../../vercel.json", import.meta.url), "utf8")) as {
      crons: { path: string; schedule: string }[];
    };
    const revoche = v.crons.find((c) => c.path === "/api/cron/garmin-revoche");
    expect(revoche?.schedule).toMatch(/^\d{1,2} \* \* \* \*$/);
    expect(v.crons.find((c) => c.path === "/api/cron/garmin-cancellazioni")?.schedule).toBe("15 3 * * *");
  });
});

describe("stop immediato alla richiesta", () => {
  it("richiesta dal sito (privacy_consents): la connessione esce subito da `attiva`, niente rinnovi ordinari ne' verify", async () => {
    await collegaA();
    orologio.avanza(80 * GIORNO); // refresh entro la soglia del rinnovo programmato
    expect(await deposito.rinnoviInScadenza(orologio.ora(), POLITICA.sogliaRinnovoRefreshS, 25)).toEqual([UTENTE_A]);
    deposito.richiediCancellazione(UTENTE_A, orologio.ora());
    expect(deposito.conn.get(UTENTE_A)?.stato).not.toBe("attiva");
    expect(await deposito.rinnoviInScadenza(orologio.ora(), POLITICA.sogliaRinnovoRefreshS, 25)).toEqual([]);
    await expect(verificaPermessi(sd, UTENTE_A)).rejects.toMatchObject({ codice: "scollegamento_in_sospeso" });
    expect(garmin.richieste.filter((r) => r.url === GARMIN_TOKEN_URL && r.body?.includes("refresh_token"))).toHaveLength(0);
  });

  it("richiesta dall'app: prima della chiamata a Garmin la connessione non e' piu' attiva e la riga pendente esiste gia'", async () => {
    await collegaA();
    const visto: { stato?: string; righe: number }[] = [];
    costoMs = (r) => {
      if (r.url === GARMIN_REGISTRATION_URL) visto.push({ stato: deposito.conn.get(UTENTE_A)?.stato, righe: deposito.revoche.size });
      return 0;
    };
    await cancellaDallApp();
    expect(visto).toHaveLength(1);
    expect(visto[0].stato).not.toBe("attiva");
    expect(visto[0].righe).toBe(1);
  });
});

describe("primo tentativo alla richiesta", () => {
  it("Garmin risponde: revoca confermata, nessuna riga pendente, stato «completata»", async () => {
    await collegaA();
    const r = await cancellaDallApp();
    expect(r.status).toBe(200);
    expect(r.j.esitoRevoca).toBe("confermata");
    expect(r.j.revocaGarmin).toEqual({ stato: "completata", tentativiAutomaticiFinoAl: null });
    expect(r.j.connessione.stato).toBe("non_collegato");
    expect(deposito.revoche.size).toBe(0);
    expect(garmin.revocheRicevute).toBe(1);
    const c = deposito.conn.get(UTENTE_A);
    expect(c?.stato).toBe("chiusa");
    expect(c?.access).toBeNull();
    expect(c?.refresh).toBeNull();
    expect(deposito.esiti.get("confermata")).toBe(1);
  });

  it("Garmin giu': riga pendente coi soli dati minimi, token ricifrati sulla riga, connessione chiusa, stato «in_corso»", async () => {
    await collegaA();
    giuFinoMs = t0 + 10 * ORA * 1000;
    const r = await cancellaDallApp();
    expect(r.status).toBe(502);
    expect(r.j.error).toBe("revoca_remota_incerta");
    expect(r.j.riprovabile).toBe(false);
    expect(r.j.revocaGarmin).toEqual({
      stato: "in_corso", tentativiAutomaticiFinoAl: new Date(t0 + (7 * GIORNO - 3 * ORA) * 1000).toISOString(),
    });
    expect(r.j.connessione.stato).toBe("non_collegato");
    expect(deposito.revoche.size).toBe(1);
    const [riga] = righe();
    expect(Object.keys(riga).sort()).toEqual([
      "access", "accessDurataS", "accessScadeIl", "chiaveId", "garminUserId", "leaseId", "leaseScadeIl",
      "prossimoIl", "refresh", "refreshScadeIl", "riga", "scadeIl", "tentativi", "ultimoEsito", "versione",
    ]);
    expect(JSON.stringify(riga)).not.toContain(UTENTE_A);
    expect(riga.garminUserId).toBe(GARMIN_UTENTE_1);
    expect(riga.tentativi).toBe(1);
    expect(riga.prossimoIl.getTime()).toBe(t0 + ORA * 1000);
    // Legati alla riga, non all'account: con il proprietario come contesto non si aprono.
    expect(() => decifra(CHIAVE_FINTA, "k1", "access", UTENTE_A, riga.access)).toThrow();
    expect(decifra(CHIAVE_FINTA, "k1", "revoca_access", riga.riga, riga.access)).toMatch(/^access-finto-/);
    const c = deposito.conn.get(UTENTE_A);
    expect(c?.stato).toBe("chiusa");
    expect(c?.access).toBeNull();
    expect(c?.refresh).toBeNull();
  });

  it("la scadenza dichiarata segue il refresh se muore prima dei 7 giorni", async () => {
    garmin.durataRefreshS = 3 * GIORNO;
    await collegaA();
    giuFinoMs = t0 + 100 * ORA * 1000;
    const r = await cancellaDallApp();
    expect(r.j.revocaGarmin.tentativiAutomaticiFinoAl).toBe(new Date(t0 + 3 * GIORNO * 1000).toISOString());
  });

  it("invalid_grant al primo tentativo: chiusa senza ritentativi, nessuna DELETE, stato «non_possibile»", async () => {
    await collegaA();
    orologio.avanza(25 * ORA); // access scaduto: serve il rinnovo
    t0 = orologio.ora().getTime();
    garmin.guasti.set(GARMIN_TOKEN_URL, [{ status: 400, corpo: JSON.stringify({ error: "invalid_grant" }) }]);
    const r = await cancellaDallApp();
    expect(r.status).toBe(200);
    expect(r.j.esitoRevoca).toBe("non_confermabile");
    expect(r.j.revocaGarmin).toEqual({ stato: "non_possibile", tentativiAutomaticiFinoAl: null });
    expect(deposito.revoche.size).toBe(0);
    expect(istantiDelete).toHaveLength(0);
    await cronOrario(3);
    expect(garmin.richieste.filter((x) => x.url === GARMIN_TOKEN_URL && x.body?.includes("refresh_token"))).toHaveLength(1);
    expect(deposito.esiti.get("refresh_morto")).toBe(1);
  });

  it("Garmin dice che la registrazione non c'e' piu' (403/404): chiusa come gia' deregistrata", async () => {
    await collegaA();
    garmin.guasti.set(GARMIN_REGISTRATION_URL, [{ status: 404 }]);
    const r = await cancellaDallApp();
    expect(r.status).toBe(200);
    expect(r.j.esitoRevoca).toBe("non_confermabile");
    expect(r.j.revocaGarmin.stato).toBe("non_necessaria");
    expect(deposito.revoche.size).toBe(0);
    expect(deposito.esiti.get("gia_deregistrata")).toBe(1);
  });

  it("«Disconnetti» (motivo utente) non usa la coda: incerta resta `scollegamento_incerto` coi token, come prima", async () => {
    await collegaA();
    giuFinoMs = t0 + ORA * 1000;
    const { deps } = dipendenzeFinte({ garmin, deposito, orologio });
    const res = await gestisciScollegamento(richiesta("DELETE", "/api/v1/garmin/connection", JWT_A), { ...deps, trasporto });
    expect(res.status).toBe(502);
    expect(((await res.json()) as Record<string, unknown>).revocaGarmin).toBeUndefined();
    expect(deposito.revoche.size).toBe(0);
    expect(deposito.conn.get(UTENTE_A)?.stato).toBe("scollegamento_incerto");
    expect(deposito.conn.get(UTENTE_A)?.refresh).not.toBeNull();
  });
});

describe("tentativi automatici dal cron dedicato", () => {
  it("Garmin giu' 10 ore: tentativi a 0, 1, 3, 7 ore, poi riuscita a 15 ore e riga cancellata", async () => {
    await collegaA();
    giuFinoMs = t0 + 10 * ORA * 1000;
    await cancellaDallApp();
    orologio.avanza(ORA / 2);
    const mezzora = await cron();
    expect(mezzora.j.coda.prese).toBe(0);
    orologio.avanza(ORA / 2);
    await cron();
    await cronOrario(14);
    expect(oreDa0(istantiDelete)).toEqual([0, 1, 3, 7, 15]);
    expect(deposito.revoche.size).toBe(0);
    expect(garmin.revocheRicevute).toBe(1);
    expect(deposito.esiti.get("confermata")).toBe(1);
    await cronOrario(5);
    expect(istantiDelete).toHaveLength(5);
  });

  it("tentativi esauriti: 12 tentativi in 7 giorni, poi segnalazione e riga cancellata alla scadenza", async () => {
    await collegaA();
    giuFinoMs = t0 + 30 * GIORNO * 1000;
    await cancellaDallApp();
    const risposte = await cronOrario(7 * 24 + 5);
    expect(oreDa0(istantiDelete)).toEqual([0, 1, 3, 7, 15, 31, 55, 79, 103, 127, 151, 164]);
    expect(deposito.revoche.size).toBe(0);
    expect(deposito.esiti.get("esaurita")).toBe(1);
    const conAllarme = risposte.filter((j) => j.allarme === "revoche_esaurite");
    expect(conAllarme).toHaveLength(1);
    expect(conAllarme[0].pulizia.esaurite).toBe(1);
    expect(avvisi.filter((a) => a.includes("revoche_garmin_esaurite"))).toHaveLength(1);
    expect(avvisi.join("\n")).not.toContain(GARMIN_UTENTE_1);
  });

  it("invalid_grant su un ritentativo: chiusa subito, mai piu' chiamate", async () => {
    await collegaA();
    giuFinoMs = t0 + ORA * 1000 / 2;
    await cancellaDallApp();
    expect(deposito.revoche.size).toBe(1);
    orologio.avanza(25 * ORA); // access scaduto
    garmin.guasti.set(GARMIN_TOKEN_URL, [{ status: 400, corpo: JSON.stringify({ error: "invalid_grant" }) }]);
    await cron();
    expect(deposito.revoche.size).toBe(0);
    expect(deposito.esiti.get("refresh_morto")).toBe(1);
    const prima = garmin.richieste.length;
    await cronOrario(30);
    expect(garmin.richieste.length).toBe(prima);
  });

  it("rinnovo dentro la coda: il refresh nuovo si salva sulla riga e il tentativo dopo usa quello", async () => {
    await collegaA();
    giuFinoMs = t0 + 50 * ORA * 1000;
    await cancellaDallApp();
    orologio.avanza(25 * ORA); // access scaduto, Garmin ancora giu' per le DELETE
    const versionePrima = righe()[0].versione;
    await cron();
    const [r] = righe();
    expect(r.versione).toBe(versionePrima + 1);
    expect(r.tentativi).toBe(2);
    const rinnovi = () => garmin.richieste.filter((x) => x.url === GARMIN_TOKEN_URL && x.body?.includes("refresh_token"));
    expect(rinnovi()).toHaveLength(1);
    // A 51 h l'access rinnovato a 25 h e' scaduto: serve il refresh SALVATO
    // sulla riga. Il Garmin finto invalida il vecchio: con quello sarebbe invalid_grant.
    orologio.avanza(26 * ORA);
    await cron();
    expect(rinnovi()).toHaveLength(2);
    expect(deposito.revoche.size).toBe(0);
    expect(garmin.revocheRicevute).toBe(1);
    expect(deposito.esiti.get("refresh_morto")).toBeUndefined();
  });

  it("Garmin giu' per tre righe: il lotto si ferma dopo due guasti di fila, la terza non viene toccata", async () => {
    await collegaA();
    giuFinoMs = t0 + 100 * ORA * 1000;
    await cancellaDallApp();
    for (const [u, g] of [[UTENTE_B, "garmin-finto-utente-2"], ["eeeeeeee-0000-4000-8000-00000000000e", "garmin-finto-utente-3"]]) {
      await collegaDiretto(sd, garmin, u, g);
      deposito.cancellazioniRichieste.set(u, orologio.ora());
      deposito.richiediCancellazione(u, orologio.ora());
    }
    istantiDelete = [];
    orologio.avanza(ORA);
    const r = await cron();
    expect(r.status).toBe(200);
    expect(istantiDelete).toHaveLength(2);
    expect(r.j.interruzione).toBe("garmin_non_raggiungibile");
  });

  it("budget: con chiamate da 15 s una sola revoca per esecuzione, le altre restano per l'ora dopo", async () => {
    await collegaA();
    giuFinoMs = t0 + ORA * 1000 / 2;
    await cancellaDallApp();
    await collegaDiretto(sd, garmin, UTENTE_B, "garmin-finto-utente-2");
    deposito.cancellazioniRichieste.set(UTENTE_B, orologio.ora());
    deposito.richiediCancellazione(UTENTE_B, orologio.ora());
    orologio.avanza(25 * ORA); // servono rinnovo + DELETE per entrambe
    costoMs = () => POLITICA.timeoutHttpMs;
    istantiDelete = []; // solo le DELETE di questa esecuzione
    const inizio = orologio.ora().getTime();
    const r = await cron();
    expect(r.status).toBe(200);
    expect(orologio.ora().getTime() - inizio).toBeLessThanOrEqual(POLITICA.budgetCronMs);
    expect(r.j.interruzione).toBe("tempo");
    expect(istantiDelete).toHaveLength(1);
    costoMs = () => 0;
    await cronOrario(2);
    expect(deposito.revoche.size).toBe(0);
    expect(deposito.conn.get(UTENTE_B)?.stato).toBe("chiusa");
    expect(garmin.revocheRicevute).toBe(2);
  });
});

describe("budget: il controllo sta subito prima di ogni chiamata", () => {
  it("presa della riga lenta (16 s): nessuna chiamata al token endpoint, riga rimandata senza contare il tentativo", async () => {
    await collegaA();
    giuFinoMs = t0 + ORA * 1000 / 2;
    await cancellaDallApp();
    orologio.avanza(25 * ORA); // access scaduto: servono rinnovo + DELETE (2 x 15 s + 5 s)
    const prendi = deposito.revocaPrendi.bind(deposito);
    deposito.revocaPrendi = async (...a) => { orologio.avanza(16); return prendi(...a); };
    const rinnoviPrima = garmin.richieste.filter((x) => x.url === GARMIN_TOKEN_URL).length;
    const tentativiPrima = righe()[0].tentativi;
    const r = await cron();
    expect(r.status).toBe(200);
    expect(garmin.richieste.filter((x) => x.url === GARMIN_TOKEN_URL).length).toBe(rinnoviPrima);
    expect(righe()[0].tentativi).toBe(tentativiPrima);
    expect(r.j.coda.non_tentate).toBe(1);
    expect(r.j.interruzione).toBe("tempo");
  });
});

describe("cancellazione dei dati FitMesh e Garmin che torna", () => {
  it("la cascata dell'account non tocca la coda, e Garmin che torna dopo revoca coi token della riga", async () => {
    await collegaA();
    giuFinoMs = t0 + 30 * ORA * 1000;
    giuAncheToken = true;
    await cancellaDallApp();
    deposito.cancellaUtente(UTENTE_A); // delete_current_user / gdpr_process_deletions
    expect(deposito.conn.has(UTENTE_A)).toBe(false);
    expect(deposito.revoche.size).toBe(1);
    await cronOrario(31);
    expect(deposito.revoche.size).toBe(0);
    expect(garmin.revocheRicevute).toBe(1);
    expect(deposito.conn.has(UTENTE_A)).toBe(false); // nulla ricreato
    expect(deposito.esiti.get("confermata")).toBe(1);
  });

  it("una deregistrazione Garmin per quell'utente chiude la riga pendente e non crea nulla", async () => {
    await collegaA();
    giuFinoMs = t0 + 100 * ORA * 1000;
    await cancellaDallApp();
    deposito.cancellaUtente(UTENTE_A);
    const ricevi = vi.fn(async () => ({ esito: "accodata" as const, ricevutaId: 1, accodate: 0, scartate: { utente_non_collegato: 1 } }));
    const dep = { ricevi } as unknown as DepositoIngestione;
    const res = await riceviNotifica("deregistrations", new Request("https://www.fitmesh.fit/api/v1/garmin/webhook/deregistrations", {
      method: "POST", body: JSON.stringify({ deregistrations: [{ userId: GARMIN_UTENTE_1 }] }),
    }), {
      verificatore: VERIFICATORE_SOLO_TEST, deposito: () => dep, ora: orologio.ora,
      chiudiRevoche: (ids, ora) => deposito.revocheDeregistrate(ids, ora),
    });
    expect(res.status).toBe(200);
    expect(deposito.revoche.size).toBe(0);
    expect(deposito.esiti.get("deregistrazione_ricevuta")).toBe(1);
    expect(deposito.conn.has(UTENTE_A)).toBe(false);
    await cronOrario(3);
    expect(istantiDelete).toHaveLength(1); // solo il primo tentativo
  });

  it("se la chiusura della coda fallisce l'ACK resta 200 (la ricevuta e' gia' salvata)", async () => {
    const dep = { ricevi: vi.fn(async () => ({ esito: "accodata" as const, ricevutaId: 1, accodate: 0, scartate: {} })) } as unknown as DepositoIngestione;
    const res = await riceviNotifica("deregistrations", new Request("https://www.fitmesh.fit/x", {
      method: "POST", body: JSON.stringify({ deregistrations: [{ userId: GARMIN_UTENTE_1 }] }),
    }), {
      verificatore: VERIFICATORE_SOLO_TEST, deposito: () => dep, ora: orologio.ora,
      chiudiRevoche: async () => { throw new Error("db giu'"); },
    });
    expect(res.status).toBe(200);
    expect(log.join("\n")).toContain("revoche_deregistrate_non_chiuse");
  });

  it("lo stesso account Garmin ricollegato a un account nuovo: la riga vecchia si chiude senza chiamare Garmin", async () => {
    await collegaA();
    giuFinoMs = t0 + ORA * 1000 / 2;
    await cancellaDallApp();
    deposito.cancellaUtente(UTENTE_A);
    await collegaDiretto(sd, garmin, UTENTE_B, GARMIN_UTENTE_1);
    istantiDelete = [];
    await cronOrario(2);
    expect(istantiDelete).toHaveLength(0);
    expect(deposito.revoche.size).toBe(0);
    expect(deposito.esiti.get("superata_nuovo_collegamento")).toBe(1);
    expect(deposito.conn.get(UTENTE_B)?.stato).toBe("attiva");
  });
});

describe("cron garmin-revoche: cancelli e richieste dal sito", () => {
  it("senza CRON_SECRET giusto 401; senza credenziali 503; a flag spento lavora con le sole credenziali", async () => {
    expect((await cron(ENV_CRED, "Bearer sbagliato")).status).toBe(401);
    expect((await cron({ CRON_SECRET: SEGRETO })).status).toBe(503);
    const r = await cron(ENV_CRED);
    expect(r.status).toBe(200);
    expect(r.j.coda.prese).toBe(0);
  });

  it("richiesta dal sito non seguita dalla chiamata del browser: il cron orario prende la connessione e revoca", async () => {
    await collegaA();
    deposito.cancellazioniRichieste.set(UTENTE_A, orologio.ora());
    deposito.richiediCancellazione(UTENTE_A, orologio.ora());
    orologio.avanza(ORA);
    const r = await cron();
    expect(r.status).toBe(200);
    expect(r.j.cancellazioni.completate).toBe(1);
    expect(garmin.revocheRicevute).toBe(1);
    expect(deposito.conn.get(UTENTE_A)?.stato).toBe("chiusa");
    expect(deposito.revoche.size).toBe(0);
  });

  it("nessun segreto, ID Garmin o ID FitMesh nei log e nelle risposte", async () => {
    await collegaA();
    giuFinoMs = t0 + 5 * ORA * 1000;
    const a = await cancellaDallApp();
    const risposte = [JSON.stringify(a.j), ...(await cronOrario(8)).map((j) => JSON.stringify(j))];
    const tutto = [...log, ...risposte].join("\n");
    for (const s of [...garmin.segretiEmessi, GARMIN_UTENTE_1, UTENTE_A, CLIENT_SECRET_FINTO]) expect(tutto).not.toContain(s);
    for (const r of righe()) expect(tutto).not.toContain(r.riga);
  });
});

describe("pagina del sito: tentativo alla richiesta", () => {
  it("chiama DELETE /api/v1/garmin/connection con motivo e JWT, e restituisce lo stato", async () => {
    const f = vi.fn(async (_u: string, _i: RequestInit) => new Response(JSON.stringify({
      error: "revoca_remota_incerta", revocaGarmin: { stato: "in_corso", tentativiAutomaticiFinoAl: "2026-12-04T10:00:00.000Z" },
    }), { status: 502 }));
    const s = await revocaGarminAllaRichiestaDiCancellazione("jwt-finto", { fetch: f as unknown as typeof fetch });
    expect(s).toBe("in_corso");
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("/api/v1/garmin/connection");
    expect(init.method).toBe("DELETE");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer jwt-finto");
    expect(JSON.parse(String(init.body))).toEqual({ motivo: "cancellazione_account" });
  });

  it("senza connessione, rete giu' o risposta strana non lancia mai", async () => {
    const nessuna = vi.fn(async () => new Response(JSON.stringify({ esitoRevoca: "nessuna_connessione" }), { status: 200 }));
    expect(await revocaGarminAllaRichiestaDiCancellazione("j", { fetch: nessuna as unknown as typeof fetch })).toBe("non_necessaria");
    const giu = vi.fn(async () => { throw new TypeError("rete"); });
    expect(await revocaGarminAllaRichiestaDiCancellazione("j", { fetch: giu as unknown as typeof fetch })).toBe("non_raggiunta");
    const strana = vi.fn(async () => new Response("<html>", { status: 503 }));
    expect(await revocaGarminAllaRichiestaDiCancellazione("j", { fetch: strana as unknown as typeof fetch })).toBe("non_raggiunta");
    const lenta = vi.fn((_u: string, i: RequestInit) => new Promise<Response>((_ok, ko) => {
      i.signal?.addEventListener("abort", () => ko(new DOMException("tempo", "TimeoutError")));
    }));
    expect(await revocaGarminAllaRichiestaDiCancellazione("j", { fetch: lenta as unknown as typeof fetch, timeoutMs: 20 }))
      .toBe("non_raggiunta");
  });
});
