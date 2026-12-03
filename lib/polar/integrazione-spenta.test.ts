/**
 * 193 (requisito di Matteo del 24/11): come per Garmin, chi ha gia' collegato
 * Polar deve poter VEDERE la propria connessione e SCOLLEGARSI anche quando
 * l'integrazione e' spenta lato server: `POLAR_DIRECT_ENABLED` diverso da
 * "true", configurazione incompleta, account tolto dall'elenco o apertura
 * pubblica spenta.
 *
 * - GET con JWT valido e connessione: stato reale, `disponibile:false`, nessun
 *   token. Senza connessione o senza JWT: come prima del 24/11.
 * - DELETE con JWT valido e connessione: mai 503. Chiude la riga e cancella i
 *   token con le stesse operazioni del DELETE normale; la deregistrazione presso
 *   Polar si tenta solo se la configurazione (chiave e client) c'e'.
 *   `revocaFornitore`: «eseguita», «non_eseguita», «non_necessaria».
 *   Idempotente; zero scritture per chi non ha connessione; mai un altro utente.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ClientAccessLink, type EsitoPolar, type RispostaToken } from "./accesslink";
import { chiaveDaBase64 } from "./custodia";
import type { DisponibilitaPolar } from "./disponibilita";
import {
  gestisciAvvio, gestisciCallback, gestisciCompleta, gestisciScollega, gestisciStato, type ConfigPolar,
  type DipendenzePolar,
} from "./gestori";
import { StoreMemoria } from "./store-memoria";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const CHIAVE = chiaveDaBase64(Buffer.alloc(32, 5).toString("base64"))!;
const SEGRETO_CLIENT = "SEGRETO-CLIENT-POLAR-SINTETICO-QQQ";
const LETTURE: ReadonlySet<string> = new Set(["leggiConnessione", "transazioneAperta"]);
const P = "/api/v1/polar/connection";

class PolarFinto extends ClientAccessLink {
  chiamate: string[] = [];
  tokenEmessi: string[] = [];
  deregistrazione: EsitoPolar<true> = { ok: true, dati: true };
  override async scambiaCodice(): Promise<EsitoPolar<RispostaToken>> {
    const t = `TOKEN-POLAR-SINTETICO-${this.tokenEmessi.length}-QQQ`;
    this.tokenEmessi.push(t);
    this.chiamate.push("scambio");
    return { ok: true, dati: { accessToken: t, polarUserId: `UID-POLAR-${this.tokenEmessi.length}-QQQ`, scadeTraSec: null } };
  }
  override async registraUtente() {
    this.chiamate.push("registra");
    return { ok: true as const, dati: "registrato" as const };
  }
  override async deregistraUtente(polarUserId: string) {
    this.chiamate.push(`deregistra:${polarUserId}`);
    return this.deregistrazione;
  }
}

let memoria: StoreMemoria;
let chiamati: string[];
let polar: PolarFinto;
let disp: DisponibilitaPolar;
let stato: { abilitato: boolean; config: boolean; store: boolean };
let contatori: { auth: number; config: number; store: number };
let d: DipendenzePolar;
let uscita: string[];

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
  disp = { pubblica: false, tester: new Set([A, B]) };
  stato = { abilitato: true, config: true, store: true };
  contatori = { auth: 0, config: 0, store: 0 };
  const store = registrato(memoria);
  const cfg: ConfigPolar = { clientId: "cid", clientSecret: SEGRETO_CLIENT, chiave: CHIAVE };
  d = {
    abilitato: () => stato.abilitato,
    disponibilita: () => disp,
    config: () => { contatori.config++; return stato.config ? cfg : null; },
    store: () => { contatori.store++; return stato.store ? store : null; },
    polar,
    autentica: async (req) => {
      contatori.auth++;
      const m = req.headers.get("authorization")?.match(/^Bearer (.+)$/);
      if (!m) return new Response(JSON.stringify({ error: "missing_bearer_token" }), { status: 401 });
      if (m[1] === "scaduto") return new Response(JSON.stringify({ error: "invalid_or_expired_token" }), { status: 401 });
      return { userId: m[1] };
    },
    limite: () => true,
    adesso: () => new Date("2026-11-24T10:00:00Z"),
  };
  uscita = [];
  for (const m of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => { uscita.push(a.map(String).join(" ")); });
  }
});
afterEach(() => vi.restoreAllMocks());

const req = (metodo: string, utente?: string, corpo?: unknown) =>
  new Request(`https://www.fitmesh.fit${P}`, {
    method: metodo,
    headers: { ...(utente ? { authorization: `Bearer ${utente}` } : {}), "content-type": "application/json" },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
const json = async (r: Response) => (await r.json()) as Record<string, any>;
const scritture = () => chiamati.filter((m) => !LETTURE.has(m));
const riga = (u: string) => memoria.connessioni.get(u);
const foto = (u: string) => JSON.stringify(memoria.connessioni.get(u) ?? null);

/** Collega mentre Polar e' acceso e l'account e' in elenco. */
async function collega(utente: string) {
  const s = await json(await gestisciAvvio(new Request(`https://www.fitmesh.fit${P}/start`, {
    method: "POST", headers: { authorization: `Bearer ${utente}`, "content-type": "application/json" }, body: "{}",
  }), d));
  const state = new URL(s.authorizeUrl).searchParams.get("state")!;
  const cb = await gestisciCallback(new Request(`https://www.fitmesh.fit/cb?code=codice-x&state=${state}`), d);
  const ritorno = /ritorno=([A-Za-z0-9_-]{43})/.exec(await cb.text())![1];
  const c = await gestisciCompleta(new Request(`https://www.fitmesh.fit${P}/complete`, {
    method: "POST", headers: { authorization: `Bearer ${utente}`, "content-type": "application/json" },
    body: JSON.stringify({ ritorno }),
  }), d);
  expect(c.status).toBe(200);
}

function senzaSegreti(testi: string[]) {
  const tutto = [...testi, ...uscita].join("\n");
  for (const s of [...polar.tokenEmessi, SEGRETO_CLIENT, "UID-POLAR-"]) expect(tutto).not.toContain(s);
  expect(tutto).not.toMatch(/tokenCifrato|polarUserIdCifrato|token_cifrato/);
}

type Modo = { nome: string; abilitato: boolean; config: boolean };
const MODI: Modo[] = [
  { nome: "flag spento, configurazione presente", abilitato: false, config: true },
  { nome: "flag spento, configurazione assente", abilitato: false, config: false },
  { nome: "flag acceso, configurazione incompleta", abilitato: true, config: false },
];
const spegni = (m: Modo) => { stato.abilitato = m.abilitato; stato.config = m.config; };

/** Risposta di prima del 24/11 per GET senza connessione. */
async function comeOggiStato(r: Response, m: Modo) {
  if (!m.abilitato) {
    expect(r.status).toBe(200);
    expect(await json(r)).toMatchObject({ contractVersion: 1, disponibile: false, connessione: { stato: "non_disponibile" } });
  } else {
    expect(r.status).toBe(503);
    expect((await json(r)).error).toBe("polar_configurazione_incompleta");
  }
}

describe.each(MODI)("integrazione spenta ($nome): GET /connection", (m) => {
  it("utente collegato: stato reale con disponibile=false, nessun token, zero scritture e zero Polar", async () => {
    await collega(A);
    spegni(m);
    chiamati.length = 0;
    polar.chiamate.length = 0;
    const r = await gestisciStato(req("GET", A), d);
    expect(r.status).toBe(200);
    const testo = await r.text();
    expect(JSON.parse(testo)).toMatchObject({ contractVersion: 1, disponibile: false, connessione: { stato: "collegato" } });
    expect(scritture()).toEqual([]);
    expect(polar.chiamate).toEqual([]);
    senzaSegreti([testo]);
  });

  it("utente senza connessione: come prima, zero scritture", async () => {
    spegni(m);
    await comeOggiStato(await gestisciStato(req("GET", A), d), m);
    expect(scritture()).toEqual([]);
  });

  it("JWT non valido: 401, archivio mai letto", async () => {
    spegni(m);
    const r = await gestisciStato(req("GET", "scaduto"), d);
    expect(r.status).toBe(401);
    expect(chiamati).toEqual([]);
  });

  it("lettura dell'archivio fallita: come prima, nessun testo del database", async () => {
    await collega(A);
    spegni(m);
    vi.spyOn(memoria, "leggiConnessione").mockRejectedValue(new Error("relation polar_connessioni does not exist"));
    await comeOggiStato(await gestisciStato(req("GET", A), d), m);
    expect(uscita.join("\n")).not.toContain("does not exist");
  });
});

describe("flag spento: senza Authorization o senza archivio, come prima", () => {
  it("GET senza Authorization: 200 non_disponibile senza autenticazione, archivio o configurazione", async () => {
    stato.abilitato = false;
    const r = await gestisciStato(req("GET"), d);
    expect(r.status).toBe(200);
    expect((await json(r)).connessione.stato).toBe("non_disponibile");
    expect(contatori).toEqual({ auth: 0, config: 0, store: 0 });
  });
  it("DELETE senza Authorization: 503 non_disponibile senza autenticazione, archivio o configurazione", async () => {
    stato.abilitato = false;
    const r = await gestisciScollega(req("DELETE", undefined, {}), d);
    expect(r.status).toBe(503);
    expect((await json(r)).error).toBe("non_disponibile");
    expect(contatori).toEqual({ auth: 0, config: 0, store: 0 });
  });
  it("archivio non configurato: GET 200 non_disponibile, DELETE 503 non_disponibile", async () => {
    stato.abilitato = false;
    stato.store = false;
    expect((await json(await gestisciStato(req("GET", A), d))).connessione.stato).toBe("non_disponibile");
    const r = await gestisciScollega(req("DELETE", A, {}), d);
    expect(r.status).toBe(503);
    expect((await json(r)).error).toBe("non_disponibile");
  });
});

describe.each(MODI)("integrazione spenta ($nome): DELETE /connection", (m) => {
  const scollegaA = () => gestisciScollega(req("DELETE", A, {}), d);

  it("utente collegato: 200, riga chiusa e token cancellati; revoca solo se la configurazione c'e'", async () => {
    await collega(A);
    spegni(m);
    polar.chiamate.length = 0;
    const r = await scollegaA();
    expect(r.status).toBe(200);
    const testo = await r.text();
    const j = JSON.parse(testo);
    expect(j.connessione.stato).toBe("non_collegato");
    if (m.config) {
      expect(j).toMatchObject({ esitoRevoca: "confermata", revocaFornitore: "eseguita" });
      expect(polar.chiamate).toEqual(["deregistra:UID-POLAR-1-QQQ"]);
    } else {
      expect(j).toMatchObject({ esitoRevoca: "non_confermabile", revocaFornitore: "non_eseguita" });
      expect(polar.chiamate).toEqual([]);
    }
    expect(riga(A)).toMatchObject({ stato: "non_collegato", tokenCifrato: null, polarUserIdCifrato: null });
    senzaSegreti([testo]);
    expect(uscita.join("\n")).toContain("scollega_integrazione_spenta");
  });

  it("Polar non raggiungibile: chiusa comunque (non scollegamento_incerto), revoca non eseguita", async () => {
    await collega(A);
    spegni(m);
    polar.deregistrazione = { ok: false, tipo: "rete" };
    const r = await scollegaA();
    expect(r.status).toBe(200);
    expect(await json(r)).toMatchObject({ esitoRevoca: "non_confermabile", revocaFornitore: "non_eseguita",
      connessione: { stato: "non_collegato" } });
    expect(riga(A)).toMatchObject({ stato: "non_collegato", tokenCifrato: null });
  });

  it("idempotente: il secondo DELETE risponde nessuna_connessione, zero scritture, zero Polar", async () => {
    await collega(A);
    spegni(m);
    expect((await scollegaA()).status).toBe(200);
    chiamati.length = 0;
    polar.chiamate.length = 0;
    const prima = foto(A);
    const r = await scollegaA();
    expect(r.status).toBe(200);
    expect(await json(r)).toMatchObject({ esitoRevoca: "nessuna_connessione", connessione: { stato: "non_collegato" } });
    expect(scritture()).toEqual([]);
    expect(foto(A)).toBe(prima);
    expect(polar.chiamate).toEqual([]);
  });

  it("utente senza connessione: nessuna_connessione, nessuna scrittura, nessuna chiamata a Polar", async () => {
    spegni(m);
    const r = await scollegaA();
    expect(r.status).toBe(200);
    expect(await json(r)).toMatchObject({ esitoRevoca: "nessuna_connessione", connessione: { stato: "non_collegato" } });
    expect(scritture()).toEqual([]);
    expect(polar.chiamate).toEqual([]);
  });

  it("isolamento: lo scollegamento di A non tocca la connessione di B", async () => {
    await collega(A);
    await collega(B);
    spegni(m);
    const primaB = foto(B);
    expect((await scollegaA()).status).toBe(200);
    expect(foto(B)).toBe(primaB);
    expect(polar.chiamate.filter((c) => c === "deregistra:UID-POLAR-2-QQQ")).toEqual([]);
    expect((await json(await gestisciStato(req("GET", B), d))).connessione.stato).toBe("collegato");
  });

  it("JWT non valido: 401, archivio mai toccato", async () => {
    spegni(m);
    const r = await gestisciScollega(req("DELETE", "scaduto", {}), d);
    expect(r.status).toBe(401);
    expect(chiamati).toEqual([]);
  });

  it("corpo non valido con una connessione: 400, nulla chiuso", async () => {
    await collega(A);
    spegni(m);
    const r = await gestisciScollega(req("DELETE", A, { motivo: "altro" }), d);
    expect(r.status).toBe(400);
    expect(riga(A)).toMatchObject({ stato: "collegato" });
  });
});

describe("fuori elenco (flag acceso): DELETE idempotente", () => {
  it("senza connessione: 200 nessuna_connessione, zero scritture, zero Polar", async () => {
    disp = { pubblica: false, tester: new Set([A]) };
    const r = await gestisciScollega(req("DELETE", B, {}), d);
    expect(r.status).toBe(200);
    expect(await json(r)).toMatchObject({ esitoRevoca: "nessuna_connessione", connessione: { stato: "non_collegato" } });
    expect(scritture()).toEqual([]);
    expect(polar.chiamate).toEqual([]);
  });
});
