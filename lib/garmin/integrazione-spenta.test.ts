/**
 * 193 (requisito di Matteo del 24/11, REVISIONE-GARMIN-APP D2 e REVISIONE
 * BACKEND L2-B): chi ha gia' collegato Garmin deve poter VEDERE la propria
 * connessione e SCOLLEGARSI anche quando l'integrazione e' spenta lato server:
 * `GARMIN_DIRECT_ENABLED` diverso da "true", configurazione incompleta,
 * account tolto dall'elenco tester o apertura pubblica spenta.
 *
 * - GET con JWT valido e connessione: lo stato reale, `disponibile:false`,
 *   nessun token. Senza connessione o senza JWT: come prima del 24/11.
 * - DELETE con JWT valido e connessione: mai 503. Chiude la connessione e
 *   cancella i token con le stesse funzioni del DELETE normale; la revoca
 *   presso Garmin si tenta solo se le credenziali del client ci sono (best
 *   effort). `revocaFornitore` distingue «eseguita», «non_eseguita»,
 *   «non_necessaria». Idempotente; zero scritture per chi non ha connessione;
 *   mai la connessione di un altro utente.
 *
 * Gestori chiamati direttamente, deposito in memoria avvolto da un
 * registratore che separa letture e scritture, Garmin finto.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GARMIN_REGISTRATION_URL, readGarminCredenziali, type DisponibilitaGarmin, type GarminConfig } from "./config";
import type { DepositoGarmin } from "./deposito";
import { DepositoMemoria } from "./deposito-memoria";
import {
  gestisciAvvio, gestisciCallbackGarmin, gestisciCompletamento, gestisciScollegamento, gestisciStato,
  gestisciVerifica, type DipendenzeRoute,
} from "./http";
import {
  CLIENT_SECRET_FINTO, GARMIN_UTENTE_1, GARMIN_UTENTE_2, GarminFinto, JWT_A, JWT_B, JWT_C, UTENTE_A, UTENTE_B,
  UTENTE_C, configFinta, deepLinkDaPagina, dipendenzeFinte, richiesta,
} from "./prova-sintetica";

const P = "/api/v1/garmin/connection";
const LETTURE: ReadonlySet<string> = new Set(["connLeggi", "tokenLeggi", "cancellazioniDaRevocare"]);

function registrato(base: DepositoMemoria) {
  const chiamati: string[] = [];
  const proxy = new Proxy(base, {
    get(t, k, r) {
      const v = Reflect.get(t, k, r);
      if (typeof v === "function" && typeof k === "string") {
        return (...a: unknown[]) => { chiamati.push(k); return (v as (...x: unknown[]) => unknown).apply(t, a); };
      }
      return v;
    },
  });
  return { proxy: proxy as DepositoMemoria & DepositoGarmin, chiamati };
}

let garmin: GarminFinto;
let memoria: DepositoMemoria;
let chiamati: string[];
let deps: DipendenzeRoute;
let chiamate: { autentica: number; deposito: number };
let disp: DisponibilitaGarmin;
let cfg: GarminConfig;
let credenziali: ReturnType<typeof configFinta> | null;
let uscita: string[];

const scritture = () => chiamati.filter((m) => !LETTURE.has(m));
const json = async (r: Response) => (await r.json()) as Record<string, any>;
const conn = (u: string) => memoria.conn.get(u) as unknown as Record<string, unknown> | undefined;
const fotoConn = (u: string) => JSON.stringify(memoria.conn.get(u) ?? null);

beforeEach(() => {
  garmin = new GarminFinto();
  garmin.utente(GARMIN_UTENTE_1);
  garmin.utente(GARMIN_UTENTE_2);
  memoria = new DepositoMemoria();
  const reg = registrato(memoria);
  chiamati = reg.chiamati;
  disp = { pubblica: false, tester: new Set([UTENTE_A, UTENTE_B]) };
  cfg = configFinta();
  credenziali = configFinta();
  ({ deps, chiamate } = dipendenzeFinte({ garmin, deposito: reg.proxy, disponibilita: () => disp }));
  deps.config = () => cfg;
  // 193: credenziali del client lette dall'ambiente ANCHE a flag spento, solo per lo scollegamento.
  Object.assign(deps, { credenzialiScollegamento: () => credenziali });
  uscita = [];
  for (const m of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => { uscita.push(a.map(String).join(" ")); });
  }
});
afterEach(() => vi.restoreAllMocks());

/** Collega un account mentre Garmin e' acceso e l'account e' in elenco. */
async function collega(jwt: string, garminUser: string) {
  const avvio = await json(await gestisciAvvio(richiesta("POST", `${P}/start`, jwt, {}), deps));
  const cb = await gestisciCallbackGarmin(new Request(garmin.autorizza(avvio.authorizeUrl, garminUser)), deps);
  const ritorno = (await deepLinkDaPagina(cb)).searchParams.get("ritorno");
  const fine = await gestisciCompletamento(richiesta("POST", `${P}/complete`, jwt, { ritorno }), deps);
  expect(fine.status).toBe(200);
}

/** Nessun token, codice o segreto in risposte e log. */
function senzaSegreti(testi: string[]) {
  const tutto = [...testi, ...uscita].join("\n");
  for (const s of [...garmin.segretiEmessi, CLIENT_SECRET_FINTO, GARMIN_UTENTE_1, GARMIN_UTENTE_2]) {
    expect(tutto).not.toContain(s);
  }
  expect(tutto).not.toMatch(/accessCifrato|refreshCifrato|access_cifrato|refresh_cifrato/);
}

const MODI: Array<[string, GarminConfig, "flag_spento" | "configurazione_incompleta"]> = [
  ["flag spento", { enabled: false }, "flag_spento"],
  ["configurazione incompleta", { enabled: true, completa: false }, "configurazione_incompleta"],
];

/** Risposta di prima del 24/11 per chi non ha una connessione (o senza JWT). */
async function comeOggiStato(r: Response, modo: string) {
  if (modo === "flag_spento") {
    expect(r.status).toBe(200);
    expect(await json(r)).toMatchObject({ contractVersion: 1, disponibile: false, connessione: { stato: "non_disponibile" } });
  } else {
    expect(r.status).toBe(503);
    expect(await json(r)).toMatchObject({ contractVersion: 1, error: "garmin_configurazione_incompleta" });
  }
}

describe.each(MODI)("integrazione spenta (%s): GET /connection", (_nome, spenta, modo) => {
  it("utente collegato: stato reale con disponibile=false, nessun token, zero scritture e zero Garmin", async () => {
    await collega(JWT_A, GARMIN_UTENTE_1);
    cfg = spenta;
    chiamati.length = 0;
    const richiesteGarmin = garmin.richieste.length;
    const r = await gestisciStato(richiesta("GET", P, JWT_A), deps);
    expect(r.status).toBe(200);
    const testo = await r.text();
    const j = JSON.parse(testo);
    expect(j).toMatchObject({ contractVersion: 1, disponibile: false, connessione: { stato: "collegato" } });
    expect(typeof j.connessione.accountRef).toBe("string");
    expect(scritture()).toEqual([]);
    expect(garmin.richieste.length).toBe(richiesteGarmin);
    senzaSegreti([testo]);
  });

  it("utente senza connessione: come prima (disponibile=false), zero scritture", async () => {
    cfg = spenta;
    await comeOggiStato(await gestisciStato(richiesta("GET", P, JWT_A), deps), modo);
    expect(scritture()).toEqual([]);
    expect(garmin.richieste).toHaveLength(0);
  });

  it("senza Authorization: come prima, nessuna verifica JWT ne' deposito", async () => {
    cfg = spenta;
    await comeOggiStato(await gestisciStato(richiesta("GET", P), deps), modo);
    expect(chiamate).toEqual({ autentica: 0, deposito: 0 });
  });

  it("JWT non valido: 401 con disponibile=false (l'app rinnova la sessione), deposito mai creato", async () => {
    cfg = spenta;
    const r = await gestisciStato(richiesta("GET", P, "jwt-scaduto-finto"), deps);
    expect(r.status).toBe(401);
    expect(await json(r)).toMatchObject({ error: "invalid_or_expired_token", disponibile: false,
      connessione: { stato: "non_disponibile" } });
    expect(chiamate.deposito).toBe(0);
  });

  it("lettura del deposito fallita (tabelle assenti, rete): come prima, nessun 500", async () => {
    cfg = spenta;
    deps.deposito = () => Object.assign(Object.create(memoria), {
      connLeggi: async () => { throw new Error("relation garmin_privato.connessioni does not exist"); },
    });
    await comeOggiStato(await gestisciStato(richiesta("GET", P, JWT_A), deps), modo);
    expect(uscita.join("\n")).not.toContain("does not exist");
  });

  it("connessione revocata su Garmin o scollegamento incerto: visibili per poter scollegare", async () => {
    await collega(JWT_A, GARMIN_UTENTE_1);
    await collega(JWT_B, GARMIN_UTENTE_2);
    garmin.utenti.get(GARMIN_UTENTE_1)!.consensoRitirato = true;
    expect((await gestisciVerifica(richiesta("POST", `${P}/verify`, JWT_A, {}), deps)).status).toBe(409);
    garmin.guasti.set(GARMIN_REGISTRATION_URL, ["rete"]);
    expect((await gestisciScollegamento(richiesta("DELETE", P, JWT_B), deps)).status).toBe(502);
    cfg = spenta;
    expect(await json(await gestisciStato(richiesta("GET", P, JWT_A), deps)))
      .toMatchObject({ disponibile: false, connessione: { stato: "revocato" } });
    expect(await json(await gestisciStato(richiesta("GET", P, JWT_B), deps)))
      .toMatchObject({ disponibile: false, connessione: { stato: "scollegamento_incerto" } });
  });
});

describe.each(MODI)("integrazione spenta (%s): DELETE /connection", (_nome, spenta, modo) => {
  const scollegaA = () => gestisciScollegamento(richiesta("DELETE", P, JWT_A), deps);

  it("con le credenziali del client: scollegato e revocato presso Garmin, token cancellati", async () => {
    await collega(JWT_A, GARMIN_UTENTE_1);
    cfg = spenta;
    const r = await scollegaA();
    expect(r.status).toBe(200);
    const testo = await r.text();
    expect(JSON.parse(testo)).toMatchObject({ contractVersion: 1, esitoRevoca: "confermata",
      revocaFornitore: "eseguita", connessione: { stato: "non_collegato" } });
    expect(garmin.revocheRicevute).toBe(1);
    expect(conn(UTENTE_A)).toMatchObject({ stato: "chiusa", access: null, refresh: null });
    senzaSegreti([testo]);
    expect(uscita.join("\n")).toContain("scollegamento_integrazione_spenta");
  });

  it("senza credenziali del client: scollegato qui, revoca presso Garmin non eseguita, nessuna chiamata", async () => {
    await collega(JWT_A, GARMIN_UTENTE_1);
    cfg = spenta;
    credenziali = null;
    const richiesteGarmin = garmin.richieste.length;
    const r = await scollegaA();
    expect(r.status).toBe(200);
    expect(await json(r)).toMatchObject({ esitoRevoca: "non_confermabile", revocaFornitore: "non_eseguita",
      connessione: { stato: "non_collegato" } });
    expect(garmin.richieste.length).toBe(richiesteGarmin);
    expect(conn(UTENTE_A)).toMatchObject({ stato: "chiusa", access: null, refresh: null });
  });

  it("Garmin non raggiungibile: si chiude comunque qui (non scollegamento_incerto), revoca non eseguita", async () => {
    await collega(JWT_A, GARMIN_UTENTE_1);
    cfg = spenta;
    garmin.guasti.set(GARMIN_REGISTRATION_URL, ["rete"]);
    const r = await scollegaA();
    expect(r.status).toBe(200);
    expect(await json(r)).toMatchObject({ esitoRevoca: "non_confermabile", revocaFornitore: "non_eseguita",
      connessione: { stato: "non_collegato" } });
    expect(conn(UTENTE_A)).toMatchObject({ stato: "chiusa", access: null, refresh: null });
  });

  it("Garmin non accetta piu' il token (404): revoca non necessaria, chiusa", async () => {
    await collega(JWT_A, GARMIN_UTENTE_1);
    cfg = spenta;
    garmin.guasti.set(GARMIN_REGISTRATION_URL, [{ status: 404 }]);
    expect(await json(await scollegaA())).toMatchObject({ esitoRevoca: "non_confermabile",
      revocaFornitore: "non_necessaria", connessione: { stato: "non_collegato" } });
  });

  it("connessione gia' revocata su Garmin: chiusa senza chiamare Garmin", async () => {
    await collega(JWT_A, GARMIN_UTENTE_1);
    garmin.utenti.get(GARMIN_UTENTE_1)!.consensoRitirato = true;
    await gestisciVerifica(richiesta("POST", `${P}/verify`, JWT_A, {}), deps);
    cfg = spenta;
    const richiesteGarmin = garmin.richieste.length;
    expect(await json(await scollegaA())).toMatchObject({ esitoRevoca: "non_confermabile",
      revocaFornitore: "non_necessaria", connessione: { stato: "non_collegato" } });
    expect(garmin.richieste.length).toBe(richiesteGarmin);
  });

  it("scollegamento rimasto incerto quando era acceso: a integrazione spenta si chiude", async () => {
    await collega(JWT_A, GARMIN_UTENTE_1);
    garmin.guasti.set(GARMIN_REGISTRATION_URL, ["rete"]);
    expect((await scollegaA()).status).toBe(502);
    expect(conn(UTENTE_A)).toMatchObject({ stato: "scollegamento_incerto" });
    cfg = spenta;
    const r = await scollegaA();
    expect(r.status).toBe(200);
    expect(await json(r)).toMatchObject({ connessione: { stato: "non_collegato" } });
    expect(conn(UTENTE_A)).toMatchObject({ stato: "chiusa", access: null, refresh: null });
  });

  it("idempotente: il secondo DELETE risponde nessuna_connessione, zero scritture, zero Garmin", async () => {
    await collega(JWT_A, GARMIN_UTENTE_1);
    cfg = spenta;
    expect((await scollegaA()).status).toBe(200);
    chiamati.length = 0;
    const richiesteGarmin = garmin.richieste.length;
    const prima = fotoConn(UTENTE_A);
    const r = await scollegaA();
    expect(r.status).toBe(200);
    expect(await json(r)).toMatchObject({ esitoRevoca: "nessuna_connessione", connessione: { stato: "non_collegato" } });
    expect(scritture()).toEqual([]);
    expect(fotoConn(UTENTE_A)).toBe(prima);
    expect(garmin.richieste.length).toBe(richiesteGarmin);
  });

  it("utente senza connessione: nessuna_connessione, nessuna scrittura, nessuna chiamata a Garmin", async () => {
    cfg = spenta;
    const r = await scollegaA();
    expect(r.status).toBe(200);
    expect(await json(r)).toMatchObject({ esitoRevoca: "nessuna_connessione", connessione: { stato: "non_collegato" } });
    expect(scritture()).toEqual([]);
    expect(garmin.richieste).toHaveLength(0);
  });

  it("isolamento: lo scollegamento di A non tocca la connessione di B", async () => {
    await collega(JWT_A, GARMIN_UTENTE_1);
    await collega(JWT_B, GARMIN_UTENTE_2);
    cfg = spenta;
    const primaB = fotoConn(UTENTE_B);
    expect((await scollegaA()).status).toBe(200);
    expect(fotoConn(UTENTE_B)).toBe(primaB);
    expect(garmin.utenti.get(GARMIN_UTENTE_2)!.consensoRitirato).toBe(false);
    expect(await json(await gestisciStato(richiesta("GET", P, JWT_B), deps)))
      .toMatchObject({ disponibile: false, connessione: { stato: "collegato" } });
  });

  it("senza Authorization: come prima (503), nessuna verifica JWT ne' deposito", async () => {
    cfg = spenta;
    const r = await gestisciScollegamento(richiesta("DELETE", P), deps);
    expect(r.status).toBe(503);
    expect((await json(r)).error).toBe(modo === "flag_spento" ? "garmin_non_disponibile" : "garmin_configurazione_incompleta");
    expect(chiamate).toEqual({ autentica: 0, deposito: 0 });
  });

  it("JWT non valido: 401, deposito mai creato", async () => {
    cfg = spenta;
    const r = await gestisciScollegamento(richiesta("DELETE", P, "jwt-scaduto-finto"), deps);
    expect(r.status).toBe(401);
    expect((await json(r)).error).toBe("invalid_or_expired_token");
    expect(chiamate.deposito).toBe(0);
  });

  it("corpo non valido con una connessione: 400, nulla chiuso", async () => {
    await collega(JWT_A, GARMIN_UTENTE_1);
    cfg = spenta;
    const r = await gestisciScollegamento(richiesta("DELETE", P, JWT_A, { motivo: "altro" }), deps);
    expect(r.status).toBe(400);
    expect(conn(UTENTE_A)).toMatchObject({ stato: "attiva" });
  });
});

describe("fuori elenco (flag acceso): DELETE idempotente", () => {
  it("senza connessione: 200 nessuna_connessione, zero scritture, zero Garmin", async () => {
    const r = await gestisciScollegamento(richiesta("DELETE", P, JWT_C), deps);
    expect(r.status).toBe(200);
    expect(await json(r)).toMatchObject({ esitoRevoca: "nessuna_connessione", connessione: { stato: "non_collegato" } });
    expect(scritture()).toEqual([]);
    expect(garmin.richieste).toHaveLength(0);
  });

  it("tolto dall'elenco: il primo DELETE revoca, il secondo risponde nessuna_connessione", async () => {
    disp = { pubblica: false, tester: new Set([UTENTE_A, UTENTE_C]) };
    await collega(JWT_C, GARMIN_UTENTE_1);
    disp = { pubblica: false, tester: new Set([UTENTE_A]) };
    const primo = await gestisciScollegamento(richiesta("DELETE", P, JWT_C), deps);
    expect(await json(primo)).toMatchObject({ esitoRevoca: "confermata" });
    chiamati.length = 0;
    const secondo = await gestisciScollegamento(richiesta("DELETE", P, JWT_C), deps);
    expect(secondo.status).toBe(200);
    expect(await json(secondo)).toMatchObject({ esitoRevoca: "nessuna_connessione" });
    expect(scritture()).toEqual([]);
  });
});

describe("credenziali per lo scollegamento: lette anche a flag spento", () => {
  const ENV = {
    GARMIN_CLIENT_ID: "cid", GARMIN_CLIENT_SECRET: "sec", GARMIN_TOKEN_ENC_KEY: Buffer.alloc(32, 3).toString("base64"),
  };
  it("flag assente o diverso da \"true\": credenziali complete restituite", () => {
    for (const flag of [undefined, "", "false", "TRUE"]) {
      const c = readGarminCredenziali({ ...ENV, GARMIN_DIRECT_ENABLED: flag });
      expect(c, String(flag)).toMatchObject({ clientId: "cid", clientSecret: "sec", chiaveId: "k1", tokenAuthMethod: "body" });
    }
  });
  it("credenziali incomplete o chiave non valida: null", () => {
    expect(readGarminCredenziali({ ...ENV, GARMIN_CLIENT_SECRET: "" })).toBeNull();
    expect(readGarminCredenziali({ ...ENV, GARMIN_TOKEN_ENC_KEY: Buffer.alloc(16, 1).toString("base64") })).toBeNull();
    expect(readGarminCredenziali({})).toBeNull();
  });
  it("il cablaggio di produzione le passa alle route", async () => {
    const { dipendenzeGarmin } = await import("./dipendenze");
    const d = dipendenzeGarmin(() => { throw new Error("non creare il client"); }) as DipendenzeRoute & {
      credenzialiScollegamento?: () => unknown;
    };
    expect(typeof d.credenzialiScollegamento).toBe("function");
  });
});
