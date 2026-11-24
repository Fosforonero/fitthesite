/**
 * 193, scelta A: la disponibilita' di Garmin la decide il backend per
 * l'account autenticato (COORDINAMENTO-24NOV §3 «Server»).
 *
 * - elenco tester e apertura pubblica letti dall'ambiente del server;
 * - default sicuro: elenco vuoto e apertura spenta = nessuno disponibile;
 * - un account fuori elenco con JWT valido riceve `garmin_non_disponibile`
 *   da ogni gestore, SENZA alcuna scrittura nel deposito e senza Garmin;
 * - DELETE resta permesso a chi ha gia' una connessione (cancellazione); senza
 *   connessione risponde nessuna_connessione (integrazione-spenta.test.ts).
 *
 * I gestori sono chiamati direttamente, con il deposito in memoria avvolto da
 * un registratore che separa letture e scritture.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { leggiDisponibilitaGarmin, utenteGarminAmmesso, type DisponibilitaGarmin } from "./config";
import type { DepositoGarmin } from "./deposito";
import { DepositoMemoria } from "./deposito-memoria";
import {
  gestisciAnnullamento, gestisciAvvio, gestisciCallbackGarmin, gestisciCompletamento, gestisciDati,
  gestisciScollegamento, gestisciStato, gestisciVerifica, type DipendenzeRoute,
} from "./http";
import {
  GARMIN_UTENTE_1, GarminFinto, JWT_A, JWT_C, UTENTE_A, UTENTE_B, UTENTE_C,
  deepLinkDaPagina, dipendenzeFinte, richiesta,
} from "./prova-sintetica";

const P = "/api/v1/garmin/connection";
const LETTURE: ReadonlySet<string> = new Set(["connLeggi", "tokenLeggi", "cancellazioniDaRevocare"]);

/** Deposito in memoria che registra ogni metodo chiamato. */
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
let disp: DisponibilitaGarmin;

const scritture = () => chiamati.filter((m) => !LETTURE.has(m));
const fotografia = () => JSON.stringify({ tx: memoria.tx, conn: [...memoria.conn.entries()] });
const json = async (r: Response) => (await r.json()) as Record<string, any>;

beforeEach(() => {
  garmin = new GarminFinto();
  garmin.utente(GARMIN_UTENTE_1);
  memoria = new DepositoMemoria();
  const reg = registrato(memoria);
  chiamati = reg.chiamati;
  disp = { pubblica: false, tester: new Set([UTENTE_A, UTENTE_C]) };
  ({ deps } = dipendenzeFinte({ garmin, deposito: reg.proxy, disponibilita: () => disp }));
  deps.letturaDati = () => ({ leggiDati: async () => { chiamati.push("leggiDati"); return []; } }) as never;
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

/** C si collega mentre e' ancora nell'elenco. */
async function collegaC() {
  const avvio = await json(await gestisciAvvio(richiesta("POST", `${P}/start`, JWT_C, {}), deps));
  const cb = await gestisciCallbackGarmin(new Request(garmin.autorizza(avvio.authorizeUrl, GARMIN_UTENTE_1)), deps);
  const ritorno = (await deepLinkDaPagina(cb)).searchParams.get("ritorno");
  const fine = await gestisciCompletamento(richiesta("POST", `${P}/complete`, JWT_C, { ritorno }), deps);
  expect(fine.status).toBe(200);
}

/** Tutti i gestori «di lavoro» per C, attesi 503 garmin_non_disponibile senza scritture. */
function gestoriC(): Array<[string, () => Promise<Response>]> {
  return [
    ["start", () => gestisciAvvio(richiesta("POST", `${P}/start`, JWT_C, {}), deps)],
    ["cancel", () => gestisciAnnullamento(richiesta("POST", `${P}/cancel`, JWT_C, {}), deps)],
    ["complete", () => gestisciCompletamento(
      richiesta("POST", `${P}/complete`, JWT_C, { ritorno: "r".repeat(43) }), deps)],
    ["verify", () => gestisciVerifica(richiesta("POST", `${P}/verify`, JWT_C, {}), deps)],
    ["data", () => gestisciDati(richiesta("GET", "/api/v1/garmin/data?dal=2026-11-01&al=2026-11-02", JWT_C), deps)],
  ];
}

describe("lettura dell'elenco e dell'apertura dall'ambiente del server", () => {
  it("default sicuro: niente variabili = nessuno ammesso", () => {
    const d = leggiDisponibilitaGarmin({});
    expect(d.pubblica).toBe(false);
    expect(d.tester.size).toBe(0);
    expect(utenteGarminAmmesso(d, UTENTE_A)).toBe(false);
  });

  it("apertura pubblica solo con la stringa esatta \"true\"", () => {
    for (const v of ["", "false", "TRUE", "1", "yes", " true"]) {
      expect(leggiDisponibilitaGarmin({ GARMIN_APERTURA_PUBBLICA: v }).pubblica).toBe(false);
    }
    const d = leggiDisponibilitaGarmin({ GARMIN_APERTURA_PUBBLICA: "true" });
    expect(d.pubblica).toBe(true);
    expect(utenteGarminAmmesso(d, UTENTE_C)).toBe(true);
  });

  it("elenco: UUID separati da virgole o spazi, maiuscole normalizzate, voci non valide ignorate", () => {
    const d = leggiDisponibilitaGarmin({
      GARMIN_TESTER_USER_IDS: ` ${UTENTE_A.toUpperCase()},\n${UTENTE_B} ,, non-un-uuid; ${UTENTE_C}x `,
    });
    expect([...d.tester].sort()).toEqual([UTENTE_A, UTENTE_B]);
    expect(utenteGarminAmmesso(d, UTENTE_A)).toBe(true);
    expect(utenteGarminAmmesso(d, UTENTE_C)).toBe(false);
    expect(d.vociScartate).toBe(2);
  });
});

describe("GET /connection: disponibile solo per l'account ammesso", () => {
  it("tester: disponibile=true; fuori elenco: disponibile=false e stato non_disponibile, zero scritture", async () => {
    const a = await json(await gestisciStato(richiesta("GET", P, JWT_A), deps));
    expect(a).toMatchObject({ disponibile: true, connessione: { stato: "non_collegato" } });
    disp = { pubblica: false, tester: new Set([UTENTE_A]) };
    const prima = fotografia();
    const r = await gestisciStato(richiesta("GET", P, JWT_C), deps);
    expect(r.status).toBe(200);
    expect(await json(r)).toMatchObject({ disponibile: false, connessione: { stato: "non_disponibile" } });
    expect(scritture()).toEqual([]);
    expect(fotografia()).toBe(prima);
  });

  it("apertura pubblica: disponibile anche fuori elenco; elenco vuoto e apertura spenta: nessuno", async () => {
    disp = { pubblica: true, tester: new Set() };
    expect((await json(await gestisciStato(richiesta("GET", P, JWT_C), deps))).disponibile).toBe(true);
    disp = { pubblica: false, tester: new Set() };
    expect((await json(await gestisciStato(richiesta("GET", P, JWT_A), deps))).disponibile).toBe(false);
  });

  it("senza JWT valido: disponibile=false (insieme al 401 gia' in uso)", async () => {
    for (const jwt of [undefined, "jwt-scaduto-finto"]) {
      const r = await gestisciStato(richiesta("GET", P, jwt), deps);
      expect(r.status).toBe(401);
      expect(await json(r)).toMatchObject({ disponibile: false, connessione: { stato: "non_disponibile" } });
    }
    expect(chiamati).toEqual([]);
  });

  it("fuori elenco ma con connessione esistente: disponibile=false e connessione visibile (per scollegare)", async () => {
    await collegaC();
    disp = { pubblica: false, tester: new Set([UTENTE_A]) };
    chiamati.length = 0;
    const r = await json(await gestisciStato(richiesta("GET", P, JWT_C), deps));
    expect(r).toMatchObject({ disponibile: false, connessione: { stato: "collegato" } });
    expect(scritture()).toEqual([]);
  });
});

describe("account fuori elenco con JWT valido: garmin_non_disponibile e zero scritture", () => {
  // DELETE senza connessione: dal 24/11 risponde 200 nessuna_connessione (idempotente, zero
  // scritture): vedi integrazione-spenta.test.ts, «fuori elenco (flag acceso)».
  it("mai stato nell'elenco: start, cancel, complete, verify, data", async () => {
    disp = { pubblica: false, tester: new Set([UTENTE_A]) };
    const prima = fotografia();
    for (const [nome, chiama] of gestoriC()) {
      const r = await chiama();
      expect(r.status, nome).toBe(503);
      expect(await json(r), nome).toMatchObject({ contractVersion: 1, error: "garmin_non_disponibile", riprovabile: false });
    }
    expect(scritture()).toEqual([]);
    expect(chiamati.filter((m) => m === "leggiDati")).toEqual([]);
    expect(fotografia()).toBe(prima);
    expect(garmin.richieste).toHaveLength(0);
  });

  it("tolto dall'elenco dopo il collegamento: niente lavoro, nessuna chiamata a Garmin", async () => {
    await collegaC();
    disp = { pubblica: false, tester: new Set([UTENTE_A]) };
    chiamati.length = 0;
    const richiesteGarmin = garmin.richieste.length;
    const prima = fotografia();
    for (const [nome, chiama] of gestoriC()) {
      const r = await chiama();
      expect(r.status, nome).toBe(503);
      expect((await json(r)).error, nome).toBe("garmin_non_disponibile");
    }
    expect(scritture()).toEqual([]);
    expect(fotografia()).toBe(prima);
    expect(garmin.richieste.length).toBe(richiesteGarmin);
  });

  it("DELETE resta permesso a chi ha una connessione, anche fuori elenco", async () => {
    await collegaC();
    disp = { pubblica: false, tester: new Set() };
    const r = await gestisciScollegamento(richiesta("DELETE", P, JWT_C), deps);
    expect(r.status).toBe(200);
    expect(await json(r)).toMatchObject({ esitoRevoca: "confermata" });
    expect(garmin.revocheRicevute).toBe(1);
  });
});

describe("callback (senza JWT) e route ritirate", () => {
  it("elenco vuoto e apertura spenta: callback non_disponibile senza toccare il deposito", async () => {
    disp = { pubblica: false, tester: new Set() };
    const r = await gestisciCallbackGarmin(
      new Request(`https://www.fitmesh.fit/api/v1/oauth/garmin/callback?code=c&state=${"s".repeat(43)}`), deps);
    expect((await deepLinkDaPagina(r)).toString()).toBe("fitmeshsync://garmin/callback?esito=non_disponibile");
    expect(chiamati).toEqual([]);
  });
});
