/**
 * Le SEI route Polar con il cablaggio REALE (lib/polar/cablaggio.ts) e
 * l'ambiente come unica leva: flag, variabili Polar, variabili Supabase.
 *
 * Cosa si prova: con una variabile mancante ogni route fallisce CHIUSA, con una
 * risposta pulita (503 `non_disponibile` o `polar_configurazione_incompleta`),
 * mai un 500 con dettagli, mai un nome o un valore di variabile nel corpo o nei
 * log. Sostituiti: `requireUser` (per non chiamare Supabase Auth) solo nei casi
 * che lo dichiarano, e il client service_role quando serve un errore del
 * database. Nessuna rete: `fetch` e' spiato e deve restare a zero chiamate.
 */
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";

const mocks = vi.hoisted(() => ({
  modoAuth: "reale" as "reale" | "utente",
  adminCreati: 0,
  adminFinto: null as null | (() => unknown),
}));

vi.mock("@/lib/api/auth-helpers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/auth-helpers")>();
  return {
    ...actual,
    requireUser: async (req: Request) =>
      mocks.modoAuth === "reale"
        ? actual.requireUser(req)
        : { userId: "33333333-3333-4333-8333-333333333333", jwt: "x", email: null, supabase: null },
  };
});

vi.mock("@/lib/supabase/admin", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/supabase/admin")>();
  return {
    ...actual,
    createAdminClient: () => {
      mocks.adminCreati++;
      return mocks.adminFinto ? mocks.adminFinto() : actual.createAdminClient();
    },
  };
});

import { GET as statoGET, DELETE as statoDELETE } from "./connection/route";
import { POST as avvioPOST } from "./connection/start/route";
import { POST as annullaPOST } from "./connection/cancel/route";
import { POST as completaPOST } from "./connection/complete/route";
import { GET as eserciziGET } from "./dati/esercizi/route";
import { GET as callbackGET } from "../oauth/polar/callback/route";

/* Valori SINTETICI: nessuno e' una credenziale vera. */
const SEGRETI = {
  POLAR_CLIENT_ID: "client-id-sintetico-rotte",
  POLAR_CLIENT_SECRET: "SEGRETO-SINTETICO-ROTTE-ZZZ",
  POLAR_TOKEN_ENC_KEY: Buffer.alloc(32, 9).toString("base64"),
  POLAR_ACCOUNT_REF_KEY: Buffer.alloc(32, 11).toString("base64"),
  NEXT_PUBLIC_SUPABASE_URL: "https://sintetico.invalid",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "ANON-SINTETICA-ZZZ",
  SUPABASE_SERVICE_ROLE_KEY: "SERVICE-ROLE-SINTETICA-ZZZ",
};
const NOMI_VARIABILI = [...Object.keys(SEGRETI), "POLAR_DIRECT_ENABLED", "POLAR_TOKEN_ENC_KEY_PRECEDENTE",
  "POLAR_APERTURA_PUBBLICA", "POLAR_TESTER_USER_IDS"];

const BASE = "https://www.fitmesh.fit";
const conJwt = { authorization: "Bearer jwt-sintetico" };
/**
 * Indirizzo del chiamante. 193 (24/11): a flag spento GET e DELETE con un JWT
 * passano dal limite di frequenza (in memoria, condiviso fra i casi): i casi a
 * flag spento usano un indirizzo ciascuno.
 */
let ipChiamante = "198.51.100.7";
const richiesta = (metodo: string, percorso: string, corpo?: unknown) =>
  new Request(`${BASE}${percorso}`, {
    method: metodo,
    headers: { ...conJwt, "content-type": "application/json", "x-forwarded-for": ipChiamante },
    ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }),
  });

/** Le cinque route JSON con JWT, ognuna con la sua richiesta valida. */
const ROTTE_JSON: Array<[string, () => Promise<Response>]> = [
  ["GET /polar/connection", () => statoGET(richiesta("GET", "/api/v1/polar/connection"))],
  ["DELETE /polar/connection", () => statoDELETE(richiesta("DELETE", "/api/v1/polar/connection", {}))],
  ["POST /polar/connection/start", () => avvioPOST(richiesta("POST", "/api/v1/polar/connection/start", {}))],
  ["POST /polar/connection/cancel", () => annullaPOST(richiesta("POST", "/api/v1/polar/connection/cancel", {}))],
  [
    "POST /polar/connection/complete",
    () => completaPOST(richiesta("POST", "/api/v1/polar/connection/complete", { ritorno: "r".repeat(43) })),
  ],
  [
    "GET /polar/dati/esercizi",
    () => eserciziGET(richiesta("GET", "/api/v1/polar/dati/esercizi?da=2026-11-01&a=2026-11-02")),
  ],
];

const callback = () =>
  callbackGET(new Request(`${BASE}/api/v1/oauth/polar/callback?state=${"s".repeat(43)}&code=abc`));

let spiaFetch: MockInstance<typeof fetch>;
let spiaLog: MockInstance<typeof console.error>;
let spiaWarn: MockInstance<typeof console.warn>;

function impostaTutto(): void {
  for (const [k, v] of Object.entries(SEGRETI)) vi.stubEnv(k, v);
  vi.stubEnv("POLAR_DIRECT_ENABLED", "true");
  // 193 (L3-A): qui si prova il cablaggio "tutto aperto"; elenco e default chiuso in fondo.
  vi.stubEnv("POLAR_APERTURA_PUBBLICA", "true");
}

beforeEach(() => {
  mocks.modoAuth = "reale";
  ipChiamante = "198.51.100.7";
  mocks.adminCreati = 0;
  mocks.adminFinto = null;
  spiaFetch = vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
    throw new Error("rete vietata in questa suite");
  });
  spiaLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
  spiaWarn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

/** Nessun nome di variabile, nessun valore sintetico, nessun testo del database. */
function senzaFughe(testo: string): void {
  for (const n of NOMI_VARIABILI) expect(testo).not.toContain(n);
  for (const v of Object.values(SEGRETI)) expect(testo).not.toContain(v);
  expect(testo).not.toMatch(/relation|does not exist|supabase|stack/i);
}

/**
 * Client service_role finto: ogni query riesce senza righe (nessuna connessione).
 * 193 (24/11): GET e DELETE con un JWT valido leggono la connessione anche a
 * integrazione spenta; qui l'utente non ne ha.
 */
function adminSenzaRighe(): unknown {
  const catena: unknown = new Proxy(function () {}, {
    get: (_t, p) =>
      p === "then"
        ? (ok: (v: unknown) => unknown) => ok({ data: [], error: null })
        : p === "maybeSingle"
          ? () => ({ then: (ok: (v: unknown) => unknown) => ok({ data: null, error: null }) })
          : () => catena,
    apply: () => catena,
  });
  return { from: () => catena };
}

function logSenzaFughe(): void {
  const tutto = [...spiaLog.mock.calls, ...spiaWarn.mock.calls].map((c) => c.map(String).join(" ")).join("\n");
  senzaFughe(tutto);
}

describe("flag spento: nessuna chiamata, risposta pulita", () => {
  let caso = 0;
  for (const valore of [undefined, "", "TRUE", "1", "yes", " true"]) {
    it(`POLAR_DIRECT_ENABLED=${JSON.stringify(valore)} con tutte le altre variabili presenti`, async () => {
      ipChiamante = `198.51.100.${40 + ++caso}`;
      impostaTutto();
      if (valore === undefined) vi.stubEnv("POLAR_DIRECT_ENABLED", undefined as unknown as string);
      else vi.stubEnv("POLAR_DIRECT_ENABLED", valore);
      mocks.modoAuth = "utente";
      mocks.adminFinto = adminSenzaRighe;
      for (const [nome, chiama] of ROTTE_JSON) {
        const r = await chiama();
        const testo = await r.text();
        if (nome === "GET /polar/connection") {
          expect(r.status, nome).toBe(200);
          const j = JSON.parse(testo);
          expect(j.disponibile).toBe(false);
          expect(j.connessione.stato).toBe("non_disponibile");
        } else if (nome === "DELETE /polar/connection") {
          // 193 (24/11): DELETE idempotente anche a flag spento.
          expect(r.status, nome).toBe(200);
          expect(JSON.parse(testo).esitoRevoca).toBe("nessuna_connessione");
        } else {
          expect(r.status, nome).toBe(503);
          expect(JSON.parse(testo).error, nome).toBe("non_disponibile");
        }
        senzaFughe(testo);
      }
      const cb = await callback();
      const html = await cb.text();
      expect(cb.status).toBe(200);
      expect(html).toContain("fitmeshsync://polar/callback?esito=non_disponibile");
      senzaFughe(html);
      expect(spiaFetch).not.toHaveBeenCalled();
      // Solo GET e DELETE, dopo un JWT valido, creano il client (una lettura ciascuna).
      expect(mocks.adminCreati).toBe(2);
      logSenzaFughe();
    });
  }
});

describe("flag acceso, configurazione incompleta: 503 polar_configurazione_incompleta", () => {
  const casi: Array<[string, () => void]> = [
    ["POLAR_CLIENT_ID mancante", () => vi.stubEnv("POLAR_CLIENT_ID", "")],
    ["POLAR_CLIENT_SECRET mancante", () => vi.stubEnv("POLAR_CLIENT_SECRET", "")],
    ["POLAR_TOKEN_ENC_KEY mancante", () => vi.stubEnv("POLAR_TOKEN_ENC_KEY", "")],
    [
      "POLAR_TOKEN_ENC_KEY di 16 byte",
      () => vi.stubEnv("POLAR_TOKEN_ENC_KEY", Buffer.alloc(16, 1).toString("base64")),
    ],
    ["POLAR_ACCOUNT_REF_KEY mancante", () => vi.stubEnv("POLAR_ACCOUNT_REF_KEY", "")],
    [
      "POLAR_ACCOUNT_REF_KEY di 16 byte",
      () => vi.stubEnv("POLAR_ACCOUNT_REF_KEY", Buffer.alloc(16, 2).toString("base64")),
    ],
    [
      "POLAR_TOKEN_ENC_KEY_PRECEDENTE non valida",
      () => vi.stubEnv("POLAR_TOKEN_ENC_KEY_PRECEDENTE", Buffer.alloc(16, 3).toString("base64")),
    ],
    ["SUPABASE_SERVICE_ROLE_KEY mancante", () => vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "")],
  ];
  for (const [nome, togli] of casi) {
    it(nome, async () => {
      impostaTutto();
      togli();
      mocks.modoAuth = "utente";
      // 193 (24/11): con l'archivio raggiungibile GET e DELETE leggono la connessione
      // (qui assente): GET come prima, DELETE 200 nessuna_connessione.
      const archivio = nome !== "SUPABASE_SERVICE_ROLE_KEY mancante";
      if (archivio) mocks.adminFinto = adminSenzaRighe;
      for (const [rotta, chiama] of ROTTE_JSON) {
        const r = await chiama();
        const testo = await r.text();
        if (archivio && rotta === "DELETE /polar/connection") {
          expect(r.status, rotta).toBe(200);
          expect(JSON.parse(testo).esitoRevoca, rotta).toBe("nessuna_connessione");
          senzaFughe(testo);
          continue;
        }
        expect(r.status, rotta).toBe(503);
        expect(JSON.parse(testo), rotta).toMatchObject({
          error: "polar_configurazione_incompleta",
          riprovabile: true,
        });
        senzaFughe(testo);
      }
      const html = await (await callback()).text();
      expect(html).toContain("esito=non_disponibile");
      senzaFughe(html);
      expect(spiaFetch).not.toHaveBeenCalled();
      logSenzaFughe();
    });
  }

  it("variabili Supabase pubbliche mancanti: niente 500 di requireUser, 503 pulito", async () => {
    impostaTutto();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    mocks.modoAuth = "reale";
    for (const [rotta, chiama] of ROTTE_JSON) {
      const r = await chiama();
      const testo = await r.text();
      expect(r.status, rotta).toBe(503);
      expect(JSON.parse(testo).error, rotta).toBe("polar_configurazione_incompleta");
      senzaFughe(testo);
    }
    expect(spiaFetch).not.toHaveBeenCalled();
    logSenzaFughe();
  });

  it("senza JWT: 401 prima di leggere la configurazione", async () => {
    impostaTutto();
    vi.stubEnv("POLAR_CLIENT_SECRET", "");
    const r = await avvioPOST(new Request(`${BASE}/api/v1/polar/connection/start`, { method: "POST" }));
    expect(r.status).toBe(401);
    expect(mocks.adminCreati).toBe(0);
  });
});

/** Client service_role finto: ogni query risponde con un errore del database. */
function adminCheSbaglia(): unknown {
  const errore = {
    data: null,
    error: { message: 'relation "public.polar_connessioni" does not exist SERVICE-ROLE-SINTETICA-ZZZ' },
  };
  const catena: unknown = new Proxy(function () {}, {
    get: (_t, p) => (p === "then" ? (ok: (v: unknown) => unknown) => ok(errore) : () => catena),
    apply: () => catena,
  });
  return { from: () => catena };
}

describe("errore del database (migration non applicata, rete): 500 pulito, mai il testo", () => {
  it("le route JSON rispondono errore_interno senza dettagli e senza log del testo", async () => {
    impostaTutto();
    mocks.modoAuth = "utente";
    mocks.adminFinto = adminCheSbaglia;
    // complete ed esercizi arrivano al database solo dopo la validazione del
    // corpo e dell'intervallo: le richieste di ROTTE_JSON sono valide apposta.
    for (const [rotta, chiama] of ROTTE_JSON) {
      const r = await chiama();
      const testo = await r.text();
      expect(r.status, rotta).toBe(500);
      expect(JSON.parse(testo), rotta).toEqual({
        contractVersion: 1,
        error: "errore_interno",
        riprovabile: true,
      });
      senzaFughe(testo);
    }
    expect(spiaLog).toHaveBeenCalled();
    logSenzaFughe();
    expect(spiaFetch).not.toHaveBeenCalled();
  });

  it("la callback mostra la pagina non_disponibile, senza testo del database", async () => {
    impostaTutto();
    mocks.adminFinto = adminCheSbaglia;
    const r = await callback();
    const html = await r.text();
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toContain("text/html");
    expect(html).toContain("esito=non_disponibile");
    senzaFughe(html);
    logSenzaFughe();
  });
});

describe("eccezione grezza (non filtrata dallo store): la guardia non la ripete", () => {
  it("il client lancia con testo sensibile: 500 errore_interno, log solo con il codice", async () => {
    impostaTutto();
    mocks.modoAuth = "utente";
    mocks.adminFinto = () => ({
      from: () => {
        throw new Error('connect ECONNREFUSED relation "public.polar_connessioni" SERVICE-ROLE-SINTETICA-ZZZ');
      },
    });
    const r = await statoGET(richiesta("GET", "/api/v1/polar/connection"));
    const testo = await r.text();
    expect(r.status).toBe(500);
    expect(JSON.parse(testo).error).toBe("errore_interno");
    senzaFughe(testo);
    expect(spiaLog).toHaveBeenCalledWith("[polar] stato: errore_interno");
    logSenzaFughe();
  });
});

describe("redirect del backend nuovo (passo esterno E1)", () => {
  it("e' esattamente l'URL da registrare presso Polar e corrisponde a una route esistente", async () => {
    const { POLAR_REDIRECT_URI } = await import("@/lib/polar/costanti");
    expect(POLAR_REDIRECT_URI).toBe("https://www.fitmesh.fit/api/v1/oauth/polar/callback");
    const { existsSync } = await import("node:fs");
    const percorso = new URL(POLAR_REDIRECT_URI).pathname; // /api/v1/oauth/polar/callback
    expect(existsSync(`${process.cwd()}/app${percorso}/route.ts`)).toBe(true);
    // Diverso da quello della 191 (che resta registrato per l'exchange vecchio).
    expect(POLAR_REDIRECT_URI).not.toBe("https://www.fitmesh.fit/oauth/polar/callback");
  });

  it("l'URL di autorizzazione porta quel redirect, lo scope AccessLink e il client id", async () => {
    impostaTutto();
    mocks.modoAuth = "utente";
    const righe: Record<string, unknown>[] = [];
    const vuoto = { data: [], error: null };
    // Client service_role finto e minimo: ogni query va a buon fine senza righe.
    mocks.adminFinto = () => {
      const catena: unknown = new Proxy(function () {}, {
        get: (_t, p) =>
          p === "then"
            ? (ok: (v: unknown) => unknown) => ok(vuoto)
            : p === "maybeSingle"
              ? () => ({ then: (ok: (v: unknown) => unknown) => ok({ data: null, error: null }) })
              : p === "insert"
                ? (riga: Record<string, unknown>) => (righe.push(riga), catena)
                : () => catena,
        apply: () => catena,
      });
      return { from: () => catena };
    };
    const r = await avvioPOST(richiesta("POST", "/api/v1/polar/connection/start", {}));
    expect(r.status).toBe(201);
    const url = new URL((await r.json()).authorizeUrl);
    expect(`${url.origin}${url.pathname}`).toBe("https://flow.polar.com/oauth2/authorization");
    expect(url.searchParams.get("redirect_uri")).toBe("https://www.fitmesh.fit/api/v1/oauth/polar/callback");
    expect(url.searchParams.get("scope")).toBe("accesslink.read_all");
    expect(url.searchParams.get("client_id")).toBe(SEGRETI.POLAR_CLIENT_ID);
    expect(url.searchParams.get("client_secret")).toBeNull();
    expect(url.toString()).not.toContain(SEGRETI.POLAR_CLIENT_SECRET);
    // Lo state esce in chiaro solo nell'URL; nel database entra il suo hash.
    expect(righe).toHaveLength(1);
    expect(righe[0].state_hash).not.toBe(url.searchParams.get("state"));
    expect(spiaFetch).not.toHaveBeenCalled();
  });
});

/** Indirizzo proprio: il limite di frequenza in memoria e' condiviso con i casi sopra. */
const richiestaIp = (metodo: string, percorso: string, corpo?: unknown) =>
  new Request(`${BASE}${percorso}`, {
    method: metodo,
    headers: { ...conJwt, "content-type": "application/json", "x-forwarded-for": "198.51.100.193" },
    ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }),
  });

describe("193 (L3-A): flag acceso e configurazione completa NON bastano, serve elenco o apertura", () => {
  it("senza POLAR_TESTER_USER_IDS ne' POLAR_APERTURA_PUBBLICA: start 503 non_disponibile, nessun client service_role", async () => {
    impostaTutto();
    vi.stubEnv("POLAR_APERTURA_PUBBLICA", undefined as unknown as string);
    vi.stubEnv("POLAR_TESTER_USER_IDS", undefined as unknown as string);
    mocks.modoAuth = "utente";
    for (const chiama of [
      () => avvioPOST(richiestaIp("POST", "/api/v1/polar/connection/start", {})),
      () => annullaPOST(richiestaIp("POST", "/api/v1/polar/connection/cancel", {})),
      () => eserciziGET(richiestaIp("GET", "/api/v1/polar/dati/esercizi?da=2026-11-01&a=2026-11-02")),
    ]) {
      const r = await chiama();
      const testo = await r.text();
      expect(r.status).toBe(503);
      expect(JSON.parse(testo).error).toBe("non_disponibile");
      senzaFughe(testo);
    }
    const html = await (await callback()).text();
    expect(html).toContain("esito=non_disponibile");
    expect(mocks.adminCreati).toBe(0);
    expect(spiaFetch).not.toHaveBeenCalled();
    logSenzaFughe();
  });

  it("account nell'elenco (variabile del server): start procede fino a Polar authorize", async () => {
    impostaTutto();
    vi.stubEnv("POLAR_APERTURA_PUBBLICA", "");
    vi.stubEnv("POLAR_TESTER_USER_IDS", "33333333-3333-4333-8333-333333333333");
    mocks.modoAuth = "utente";
    mocks.adminFinto = () => {
      const catena: unknown = new Proxy(function () {}, {
        get: (_t, p) =>
          p === "then"
            ? (ok: (v: unknown) => unknown) => ok({ data: [], error: null, count: 0 })
            : p === "maybeSingle"
              ? () => ({ then: (ok: (v: unknown) => unknown) => ok({ data: null, error: null }) })
              : () => catena,
        apply: () => catena,
      });
      return { from: () => catena };
    };
    const r = await avvioPOST(richiestaIp("POST", "/api/v1/polar/connection/start", {}));
    expect(r.status).toBe(201);
    expect(spiaFetch).not.toHaveBeenCalled();
  });
});
