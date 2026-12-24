/**
 * 194 (9/12, decisione di Matteo: «Strava e Garmin Fase 1 per i tester»):
 * Strava ai soli tester, deciso dal SERVER come Garmin e Polar
 * (`lib/garmin/config.ts`, `lib/polar/disponibilita.ts`).
 *
 * - `STRAVA_TESTER_USER_IDS`: UUID degli account FitMesh ammessi.
 * - `STRAVA_APERTURA_PUBBLICA`: solo la stringa esatta "true".
 * Default sicuro: elenco vuoto e apertura spenta = nessun nuovo collegamento.
 *
 * Perche' sul server: i posti atleta Strava sono 10 in tutto e non si
 * scelgono sul pannello Strava (chiunque autorizzi l'app ne occupa uno).
 * Il cancello vero e' lo scambio del codice, che spende il segreto: un
 * account fuori elenco non arriva mai a Strava. Rinnovo e revoca NON si
 * chiudono: chi e' gia' collegato deve poter rinnovare e scollegarsi.
 *
 * Finto Strava (nessuna rete) e finto Supabase Auth: requireUser e' quello
 * vero, solo createClient e' simulato.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getUser = vi.fn();
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ auth: { getUser: (t: string) => getUser(t) } }),
}));

import { leggiDisponibilitaStrava, stravaAmmesso } from "@/lib/oauth/strava-disponibilita";

import { GET as disponibilita } from "./disponibilita/route";
import { POST as exchange } from "./exchange/route";
import { POST as refresh } from "./refresh/route";
import { POST as revoke } from "./revoke/route";

const SECRET = "SEGRETO-STRAVA-xyz987";
const CLIENT_ID = "4242";
const REDIRECT = "https://www.fitmesh.fit/oauth/strava-callback";
const TESTER = "0b6f1c2a-7d1e-4c55-9a51-3f0e8b2d9c11";
const ALTRO = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
const JWT_TESTER = "JWT-TESTER-ttt111";
const JWT_ALTRO = "JWT-ALTRO-aaa222";

const RISPOSTA_STRAVA = {
  token_type: "Bearer",
  expires_at: 1900000000,
  expires_in: 21600,
  refresh_token: "RINNOVO-rrr",
  access_token: "ACCESSO-aaa",
  athlete: { id: 1, firstname: "Meow" },
};

let ipCounter = 0;
function req(rotta: string, body: unknown, jwt: string | null, metodo = "POST", ip?: string): Request {
  ipCounter++;
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "x-forwarded-for": ip ?? `10.35.0.${ipCounter % 250}`,
  };
  if (jwt !== null) headers.authorization = `Bearer ${jwt}`;
  return new Request(`https://www.fitmesh.fit/api/v1/oauth/strava/${rotta}`, {
    method: metodo,
    headers,
    ...(metodo === "GET" ? {} : { body: JSON.stringify(body) }),
  });
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  process.env.STRAVA_CLIENT_ID = CLIENT_ID;
  process.env.STRAVA_CLIENT_SECRET = SECRET;
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.example.invalid";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-di-prova";
  process.env.STRAVA_TESTER_USER_IDS = TESTER;
  delete process.env.STRAVA_APERTURA_PUBBLICA;
  getUser.mockReset();
  getUser.mockImplementation(async (t: string) => {
    if (t === JWT_TESTER) return { data: { user: { id: TESTER, email: null } }, error: null };
    if (t === JWT_ALTRO) return { data: { user: { id: ALTRO, email: null } }, error: null };
    return { data: { user: null }, error: { message: "invalid JWT" } };
  });
  for (const m of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, m).mockImplementation(() => {});
  }
  fetchMock = vi.fn(async () => new Response(JSON.stringify(RISPOSTA_STRAVA), { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  for (const k of [
    "STRAVA_CLIENT_ID",
    "STRAVA_CLIENT_SECRET",
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    "STRAVA_TESTER_USER_IDS",
    "STRAVA_APERTURA_PUBBLICA",
  ]) {
    delete process.env[k];
  }
});

describe("disponibilita Strava: lettura delle variabili", () => {
  it("UUID separati da virgole, spazi o a capo; maiuscole normalizzate; il resto scartato e contato", () => {
    const d = leggiDisponibilitaStrava({
      STRAVA_TESTER_USER_IDS: ` ${TESTER.toUpperCase()},\n${ALTRO}  non-un-uuid ,`,
    });
    expect([...d.tester].sort()).toEqual([TESTER, ALTRO].sort());
    expect(d.vociScartate).toBe(1);
    expect(d.pubblica).toBe(false);
  });

  it("apertura pubblica solo con la stringa esatta \"true\"", () => {
    for (const v of ["TRUE", "1", "yes", " true", "true "]) {
      expect(leggiDisponibilitaStrava({ STRAVA_APERTURA_PUBBLICA: v }).pubblica, v).toBe(false);
    }
    expect(leggiDisponibilitaStrava({ STRAVA_APERTURA_PUBBLICA: "true" }).pubblica).toBe(true);
  });

  it("default sicuro: niente variabili = nessuno ammesso", () => {
    const d = leggiDisponibilitaStrava({});
    expect(stravaAmmesso(d, TESTER)).toBe(false);
  });
});

describe("GET /api/v1/oauth/strava/disponibilita", () => {
  it("tester: { disponibile: true }, senza chiamare Strava", async () => {
    const res = await disponibilita(req("disponibilita", null, JWT_TESTER, "GET"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ disponibile: true });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("account fuori elenco: { disponibile: false }", async () => {
    const res = await disponibilita(req("disponibilita", null, JWT_ALTRO, "GET"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ disponibile: false });
  });

  it("apertura pubblica: { disponibile: true } anche fuori elenco", async () => {
    process.env.STRAVA_APERTURA_PUBBLICA = "true";
    const res = await disponibilita(req("disponibilita", null, JWT_ALTRO, "GET"));
    expect(await res.json()).toEqual({ disponibile: true });
  });

  it("senza JWT o con JWT non valido: 401, l'elenco non si legge", async () => {
    expect((await disponibilita(req("disponibilita", null, null, "GET"))).status).toBe(401);
    expect((await disponibilita(req("disponibilita", null, "JWT-FINTO", "GET"))).status).toBe(401);
  });

  it("la risposta non contiene mai l'elenco ne' altri uid", async () => {
    process.env.STRAVA_TESTER_USER_IDS = `${TESTER},${ALTRO}`;
    const testo = await (await disponibilita(req("disponibilita", null, JWT_TESTER, "GET"))).text();
    expect(testo).not.toContain(ALTRO);
    expect(testo).not.toContain(TESTER);
  });
});

describe("exchange: il nuovo collegamento solo ai tester", () => {
  const corpo = { code: "CODICE-1", redirect_uri: REDIRECT };

  it("tester con JWT: 200 e Strava chiamato", async () => {
    const res = await exchange(req("exchange", corpo, JWT_TESTER));
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("account fuori elenco: 403 non_disponibile e Strava MAI chiamato (nessun posto atleta speso)", async () => {
    const res = await exchange(req("exchange", corpo, JWT_ALTRO));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "non_disponibile" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("senza JWT: 401 e Strava mai chiamato (le build senza JWT non aprono collegamenti)", async () => {
    const res = await exchange(req("exchange", corpo, null));
    expect(res.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("elenco vuoto e apertura spenta: 403 anche al tester di ieri", async () => {
    delete process.env.STRAVA_TESTER_USER_IDS;
    const res = await exchange(req("exchange", corpo, JWT_TESTER));
    expect(res.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("apertura pubblica: 200 anche fuori elenco", async () => {
    process.env.STRAVA_APERTURA_PUBBLICA = "true";
    const res = await exchange(req("exchange", corpo, JWT_ALTRO));
    expect(res.status).toBe(200);
  });
});

describe("rinnovo e revoca restano aperti a chi e' gia' collegato", () => {
  it("refresh senza JWT e fuori elenco: Strava chiamato come prima", async () => {
    delete process.env.STRAVA_TESTER_USER_IDS;
    const res = await refresh(req("refresh", { refresh_token: "RINNOVO-vecchio" }, null));
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("refresh: credenziali di FitMesh rifiutate = guasto nostro (500), non collegamento scaduto", async () => {
    const avviso = vi.spyOn(console, "warn").mockImplementation(() => {});
    fetchMock.mockImplementation(async () =>
      new Response(
        JSON.stringify({ message: "Authorization Error", errors: [{ resource: "Application", field: "", code: "invalid" }] }),
        { status: 401 },
      ),
    );
    const res = await refresh(req("refresh", { refresh_token: "RINNOVO-segreto" }, null));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "server_misconfigured" });
    expect(JSON.stringify(avviso.mock.calls)).toContain("stato=401");
    expect(JSON.stringify(avviso.mock.calls)).not.toContain("RINNOVO-segreto");
    avviso.mockRestore();
  });

  it("refresh: token dell'utente rifiutato resta strava_api_error con lo stato", async () => {
    const avviso = vi.spyOn(console, "warn").mockImplementation(() => {});
    fetchMock.mockImplementation(async () =>
      new Response(
        JSON.stringify({ message: "Bad Request", errors: [{ resource: "RefreshToken", field: "refresh_token", code: "invalid" }] }),
        { status: 400 },
      ),
    );
    const res = await refresh(req("refresh", { refresh_token: "RINNOVO-x" }, null));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "strava_api_error", details: { stravaStatus: 400 } });
    avviso.mockRestore();
  });

  it("la revoca non consuma il limite condiviso di disponibilita e rinnovo", async () => {
    const ip = "10.35.1.1";
    for (let i = 0; i < 11; i++) await disponibilita(req("disponibilita", null, JWT_TESTER, "GET", ip));
    expect((await disponibilita(req("disponibilita", null, JWT_TESTER, "GET", ip))).status).toBe(429);
    fetchMock.mockImplementation(async () => new Response("", { status: 200 }));
    const res = await revoke(req("revoke", { token: "RINNOVO-x", token_type_hint: "refresh_token" }, JWT_TESTER, "POST", ip));
    expect(res.status).toBe(200);
  });

  it("revoke di un account fuori elenco: revocata (scollegarsi non dipende dall'elenco)", async () => {
    delete process.env.STRAVA_TESTER_USER_IDS;
    fetchMock.mockImplementation(async () => new Response("", { status: 200 }));
    const res = await revoke(req("revoke", { token: "RINNOVO-x", token_type_hint: "refresh_token" }, JWT_ALTRO));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ esito: "revocata" });
  });
});
