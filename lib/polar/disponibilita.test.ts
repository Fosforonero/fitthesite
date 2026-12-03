/**
 * 193, revisione backend 24/11 (L3-A): come per Garmin (scelta A), la
 * disponibilita' di Polar la decide il backend per l'account autenticato.
 *
 * - `POLAR_TESTER_USER_IDS` e `POLAR_APERTURA_PUBBLICA` letti dall'ambiente;
 * - default sicuro: con `POLAR_DIRECT_ENABLED=true` ma elenco vuoto e apertura
 *   spenta nessuno e' ammesso (prima il flag apriva a tutti in un colpo);
 * - un account fuori elenco con JWT valido riceve `non_disponibile` da start,
 *   cancel, complete ed esercizi SENZA configurazione, archivio o Polar;
 * - GET stato fuori elenco: `disponibile=false`, una sola lettura, la
 *   connessione vera solo se esiste;
 * - DELETE resta permesso a chi ha gia' una connessione (cancellazione); senza
 *   connessione 200 nessuna_connessione, zero scritture (24/11);
 * - callback: se nessuno e' ammesso, `non_disponibile` senza archivio.
 */
import { beforeEach, describe, expect, it } from "vitest";

import { ClientAccessLink, type EsitoPolar, type RispostaToken } from "./accesslink";
import { chiaveDaBase64 } from "./custodia";
import { leggiDisponibilitaPolar, polarAmmesso, type DisponibilitaPolar } from "./disponibilita";
import {
  gestisciAnnulla, gestisciAvvio, gestisciCallback, gestisciCompleta, gestisciEsercizi,
  gestisciScollega, gestisciStato, type DipendenzePolar,
} from "./gestori";
import { StoreMemoria } from "./store-memoria";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const CHIAVE = chiaveDaBase64(Buffer.alloc(32, 5).toString("base64"))!;
const LETTURE: ReadonlySet<string> = new Set(["leggiConnessione"]);

class PolarFinto extends ClientAccessLink {
  chiamate: string[] = [];
  override async scambiaCodice(): Promise<EsitoPolar<RispostaToken>> {
    this.chiamate.push("scambio");
    return { ok: true, dati: { accessToken: "TOK", polarUserId: "777", scadeTraSec: null } };
  }
  override async registraUtente() {
    this.chiamate.push("registra");
    return { ok: true as const, dati: "registrato" as const };
  }
  override async deregistraUtente() {
    this.chiamate.push("deregistra");
    return { ok: true as const, dati: true as const };
  }
  override async elencaEsercizi() {
    this.chiamate.push("esercizi");
    return { ok: true as const, dati: [] };
  }
}

let memoria: StoreMemoria;
let chiamati: string[];
let polar: PolarFinto;
let disp: DisponibilitaPolar;
let contatori: { config: number; store: number };
let d: DipendenzePolar;

function registrato(base: StoreMemoria): StoreMemoria {
  return new Proxy(base, {
    get(t, k, r) {
      const v = Reflect.get(t, k, r);
      if (typeof v === "function" && typeof k === "string") {
        return (...a: unknown[]) => { chiamati.push(k); return (v as (...x: unknown[]) => unknown).apply(t, a); };
      }
      return v;
    },
  });
}

beforeEach(() => {
  memoria = new StoreMemoria();
  chiamati = [];
  polar = new PolarFinto();
  disp = { pubblica: false, tester: new Set([A]) };
  contatori = { config: 0, store: 0 };
  const store = registrato(memoria);
  d = {
    abilitato: () => true,
    disponibilita: () => disp,
    config: () => { contatori.config++; return { clientId: "cid", clientSecret: "S", chiave: CHIAVE }; },
    store: () => { contatori.store++; return store; },
    polar,
    autentica: async (req) => {
      const m = req.headers.get("authorization")?.match(/^Bearer (.+)$/);
      if (!m) return new Response(JSON.stringify({ error: "missing_bearer_token" }), { status: 401 });
      return { userId: m[1] };
    },
    limite: () => true,
    adesso: () => new Date("2026-11-24T10:00:00Z"),
  };
});

const req = (metodo: string, percorso: string, utente?: string, corpo?: unknown) =>
  new Request(`https://www.fitmesh.fit${percorso}`, {
    method: metodo,
    headers: { ...(utente ? { authorization: `Bearer ${utente}` } : {}), "content-type": "application/json" },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
const json = async (r: Response) => (await r.json()) as Record<string, any>;
const scritture = () => chiamati.filter((m) => !LETTURE.has(m));

async function collega(utente: string) {
  const s = await json(await gestisciAvvio(req("POST", "/s", utente, {}), d));
  const state = new URL(s.authorizeUrl).searchParams.get("state")!;
  const cb = await gestisciCallback(new Request(`https://www.fitmesh.fit/cb?code=codice-x&state=${state}`), d);
  const ritorno = /ritorno=([A-Za-z0-9_-]{43})/.exec(await cb.text())![1];
  const c = await gestisciCompleta(req("POST", "/c", utente, { ritorno }), d);
  expect(c.status).toBe(200);
}

describe("leggiDisponibilitaPolar: solo variabili del server, default nessuno", () => {
  it("variabili assenti: nessuno ammesso", () => {
    const x = leggiDisponibilitaPolar({});
    expect(x.pubblica).toBe(false);
    expect(x.tester.size).toBe(0);
    expect(polarAmmesso(x, A)).toBe(false);
  });
  it("apertura solo con la stringa esatta \"true\"", () => {
    for (const v of ["TRUE", "1", " true", "yes", ""]) {
      expect(leggiDisponibilitaPolar({ POLAR_APERTURA_PUBBLICA: v }).pubblica, v).toBe(false);
    }
    const x = leggiDisponibilitaPolar({ POLAR_APERTURA_PUBBLICA: "true" });
    expect(polarAmmesso(x, B)).toBe(true);
  });
  it("elenco: UUID separati da virgole/spazi/a capo, maiuscole normalizzate, voci non UUID scartate", () => {
    const x = leggiDisponibilitaPolar({ POLAR_TESTER_USER_IDS: ` ${A.toUpperCase()},\nnon-un-uuid  ${B} ` });
    expect([...x.tester].sort()).toEqual([A, B]);
    expect(x.vociScartate).toBe(1);
    expect(polarAmmesso(x, A.toUpperCase())).toBe(true);
    expect(polarAmmesso(x, "33333333-3333-4333-8333-333333333333")).toBe(false);
  });
});

describe("account fuori elenco: niente configurazione, archivio, Polar", () => {
  it("start, cancel, complete, esercizi: 503 non_disponibile, zero archivio e zero Polar", async () => {
    const risposte = [
      await gestisciAvvio(req("POST", "/s", B, {}), d),
      await gestisciAnnulla(req("POST", "/x", B, {}), d),
      await gestisciCompleta(req("POST", "/c", B, { ritorno: "r".repeat(43) }), d),
      await gestisciEsercizi(req("GET", "/e?da=2026-11-01", B), d),
    ];
    for (const r of risposte) {
      expect(r.status).toBe(503);
      expect((await json(r)).error).toBe("non_disponibile");
    }
    expect(contatori).toEqual({ config: 0, store: 0 });
    expect(chiamati).toEqual([]);
    expect(polar.chiamate).toEqual([]);
  });

  it("GET stato: 200 disponibile=false, stato non_disponibile, una sola lettura", async () => {
    const r = await gestisciStato(req("GET", "/api/v1/polar/connection", B), d);
    expect(r.status).toBe(200);
    const j = await json(r);
    expect(j.disponibile).toBe(false);
    expect(j.connessione.stato).toBe("non_disponibile");
    expect(scritture()).toEqual([]);
    expect(chiamati).toEqual(["leggiConnessione"]);
  });

  it("senza JWT: 401, nessuna lettura", async () => {
    const r = await gestisciStato(req("GET", "/api/v1/polar/connection"), d);
    expect(r.status).toBe(401);
    expect(chiamati).toEqual([]);
  });

  // 193 (24/11): idempotente, come per Garmin (integrazione-spenta.test.ts).
  it("DELETE senza connessione: 200 nessuna_connessione, nessuna scrittura", async () => {
    const r = await gestisciScollega(req("DELETE", "/x", B, {}), d);
    expect(r.status).toBe(200);
    expect((await json(r)).esitoRevoca).toBe("nessuna_connessione");
    expect(scritture()).toEqual([]);
    expect(polar.chiamate).toEqual([]);
  });

  it("tolto dall'elenco dopo il collegamento: stato mostra la connessione, DELETE la chiude presso Polar", async () => {
    disp = { pubblica: false, tester: new Set([A, B]) };
    await collega(B);
    disp = { pubblica: false, tester: new Set([A]) };
    chiamati.length = 0;
    polar.chiamate.length = 0;

    const s = await json(await gestisciStato(req("GET", "/api/v1/polar/connection", B), d));
    expect(s.disponibile).toBe(false);
    expect(s.connessione.stato).toBe("collegato");
    expect(scritture()).toEqual([]);

    const esercizi = await gestisciEsercizi(req("GET", "/e?da=2026-11-01", B), d);
    expect(esercizi.status).toBe(503);
    expect(polar.chiamate).toEqual([]);

    const r = await gestisciScollega(req("DELETE", "/x", B, {}), d);
    expect(r.status).toBe(200);
    expect((await json(r)).esitoRevoca).toBe("confermata");
    expect(polar.chiamate).toEqual(["deregistra"]);
  });

  it("tolto dall'elenco fra start e complete: complete rifiutato, nessuno scambio del codice", async () => {
    disp = { pubblica: false, tester: new Set([A, B]) };
    const s = await json(await gestisciAvvio(req("POST", "/s", B, {}), d));
    const state = new URL(s.authorizeUrl).searchParams.get("state")!;
    const cb = await gestisciCallback(new Request(`https://www.fitmesh.fit/cb?code=codice-x&state=${state}`), d);
    const ritorno = /ritorno=([A-Za-z0-9_-]{43})/.exec(await cb.text())![1];
    disp = { pubblica: false, tester: new Set([A]) };
    const c = await gestisciCompleta(req("POST", "/c", B, { ritorno }), d);
    expect(c.status).toBe(503);
    expect(polar.chiamate).toEqual([]);
  });
});

describe("account in elenco e apertura pubblica", () => {
  it("in elenco: GET stato disponibile=true e il collegamento funziona", async () => {
    const j = await json(await gestisciStato(req("GET", "/api/v1/polar/connection", A), d));
    expect(j.disponibile).toBe(true);
    await collega(A);
    expect(polar.chiamate).toContain("scambio");
  });

  it("apertura pubblica: anche chi non e' in elenco e' disponibile", async () => {
    disp = { pubblica: true, tester: new Set() };
    const j = await json(await gestisciStato(req("GET", "/api/v1/polar/connection", B), d));
    expect(j.disponibile).toBe(true);
  });
});

describe("callback (senza JWT)", () => {
  it("nessuno ammesso: pagina non_disponibile, nessun archivio", async () => {
    disp = { pubblica: false, tester: new Set() };
    const r = await gestisciCallback(
      new Request(`https://www.fitmesh.fit/cb?code=abc&state=${"a".repeat(43)}`), d);
    expect(await r.text()).toContain("esito=non_disponibile");
    expect(contatori.store).toBe(0);
    expect(chiamati).toEqual([]);
  });
});
