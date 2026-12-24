/**
 * Route exchange Strava con un finto Strava che REGISTRA cosa riceve (nessuna
 * rete). Due domande, 3/12 (194, R2): cosa manda il sito a Strava e cosa
 * restituisce all'app. L'app (oauth_token.dart, OAuthToken.fromJson) legge
 * soltanto access_token, refresh_token e la scadenza `expires_at`; non legge
 * mai `athlete` (nome, citta', sesso, foto del profilo) ne' usa `token_type`
 * (ripiega su "Bearer"). Quindi all'app tornano solo quei tre campi.
 * Il rate limit e' in memoria e per IP: ogni test usa un IP proprio.
 *
 * 194 (9/12): lo scambio vuole il JWT di un account in elenco
 * (STRAVA_TESTER_USER_IDS); qui l'utente e' sempre un tester, il cancello e'
 * provato in ../tester.test.ts. requireUser e' quello vero, createClient no.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getUser = vi.fn();
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ auth: { getUser: (t: string) => getUser(t) } }),
}));

import { POST } from "./route";

const JWT = "JWT-UTENTE-jjj999";
const UTENTE = "0b6f1c2a-7d1e-4c55-9a51-3f0e8b2d9c11";

const SECRET = "SEGRETO-STRAVA-xyz987";
const CLIENT_ID = "4242";
const CODE = "CODICE-UTENTE-777";
const ACCESS = "ACCESSO-aaa111";
const REFRESH = "RINNOVO-rrr222";
const REDIRECT = "https://www.fitmesh.fit/oauth/strava-callback";

// La forma documentata della risposta di Strava (Getting Started, esempio
// dello scambio) con un atleta «summary» completo (Reference, SummaryAthlete).
const ATLETA = {
  id: 123456,
  username: "MeowTheCat",
  resource_state: 2,
  firstname: "Meow",
  lastname: "TheCat",
  city: "Bologna",
  state: "Emilia-Romagna",
  country: "Italy",
  sex: "F",
  premium: false,
  summit: false,
  created_at: "2020-01-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
  profile_medium: "https://example.invalid/medium.jpg",
  profile: "https://example.invalid/large.jpg",
};
const RISPOSTA_STRAVA = {
  token_type: "Bearer",
  expires_at: 1900000000,
  expires_in: 21600,
  refresh_token: REFRESH,
  access_token: ACCESS,
  athlete: ATLETA,
};

let ipCounter = 0;
function req(body: unknown): Request {
  ipCounter++;
  return new Request("https://www.fitmesh.fit/api/v1/oauth/strava/exchange", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": `10.31.0.${ipCounter}`,
      authorization: `Bearer ${JWT}`,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

let fetchMock: ReturnType<typeof vi.fn>;
let spie: ReturnType<typeof vi.spyOn>[];

beforeEach(() => {
  process.env.STRAVA_CLIENT_ID = CLIENT_ID;
  process.env.STRAVA_CLIENT_SECRET = SECRET;
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.example.invalid";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-di-prova";
  process.env.STRAVA_TESTER_USER_IDS = UTENTE;
  getUser.mockReset();
  getUser.mockImplementation(async (t: string) =>
    t === JWT
      ? { data: { user: { id: UTENTE, email: null } }, error: null }
      : { data: { user: null }, error: { message: "invalid JWT" } },
  );
  spie = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
    vi.spyOn(console, m).mockImplementation(() => {}),
  );
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.STRAVA_CLIENT_ID;
  delete process.env.STRAVA_CLIENT_SECRET;
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  delete process.env.STRAVA_TESTER_USER_IDS;
});

/** Tutto cio' che la route ha scritto nei log, argomenti compresi. */
function log(): string {
  return spie
    .flatMap((s) => s.mock.calls)
    .map((c) => c.map((a: unknown) => (a instanceof Error ? `${a.name} ${a.message} ${a.stack}` : String(a))).join(" "))
    .join("\n");
}

describe("strava exchange: cosa entra e cosa esce", () => {
  it("a Strava: solo client_id, client_secret, code, grant_type, redirect_uri (il code_verifier dell'app non parte)", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(RISPOSTA_STRAVA), { status: 200 }));
    await POST(req({ code: CODE, redirect_uri: REDIRECT, code_verifier: "VERIFICATORE" }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://www.strava.com/api/v3/oauth/token");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      client_id: CLIENT_ID,
      client_secret: SECRET,
      code: CODE,
      grant_type: "authorization_code",
      redirect_uri: REDIRECT,
    });
  });

  it("all'app: solo access_token, refresh_token, expires_at; niente athlete ne' token_type", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(RISPOSTA_STRAVA), { status: 200 }));
    const res = await POST(req({ code: CODE, redirect_uri: REDIRECT }));
    expect(res.status).toBe(200);
    const testo = await res.text();
    expect(JSON.parse(testo)).toEqual({
      access_token: ACCESS,
      refresh_token: REFRESH,
      expires_at: 1900000000,
    });
    for (const s of ["athlete", "Meow", "Bologna", "123456", "profile", "sex"]) {
      expect(testo).not.toContain(s);
    }
    expect(log()).toBe("");
  });

  it("un campo nuovo di Strava (domani) non arriva all'app: si sceglie cosa passa, non cosa togliere", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ ...RISPOSTA_STRAVA, email: "atleta@example.invalid", weight: 61 }), { status: 200 }),
    );
    const res = await POST(req({ code: CODE, redirect_uri: REDIRECT }));
    expect(Object.keys(await res.json()).sort()).toEqual(["access_token", "expires_at", "refresh_token"]);
  });

  it("502: all'app solo lo stato di Strava, mai il corpo di Strava", async () => {
    const corpo = JSON.stringify({
      message: "Bad Request",
      errors: [{ resource: "AuthorizationCode", field: `code ${CODE}`, code: "invalid" }],
    });
    fetchMock.mockResolvedValue(new Response(corpo, { status: 400 }));
    const res = await POST(req({ code: CODE, redirect_uri: REDIRECT }));
    expect(res.status).toBe(502);
    const testo = await res.text();
    expect(JSON.parse(testo)).toEqual({ error: "strava_api_error", details: { stravaStatus: 400 } });
    for (const s of [CODE, "AuthorizationCode", "Bad Request", SECRET]) expect(testo).not.toContain(s);
    expect(log()).not.toContain(CODE);
  });

  it("errore imprevisto (200 non JSON con un token dentro): il log ha solo il tipo d'errore, mai il corpo", async () => {
    fetchMock.mockResolvedValue(new Response(`${ACCESS}&refresh_token=${REFRESH}`, { status: 200 }));
    const res = await POST(req({ code: CODE, redirect_uri: REDIRECT }));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "server_error" });
    const l = log();
    expect(l).toContain("[strava/exchange]");
    // Il messaggio di un JSON non valido riporta l'inizio del corpo: qui l'inizio e' un token.
    for (const s of ["ACCESSO", "RINNOVO", CODE, SECRET]) expect(l).not.toContain(s);
  });

  it("rete caduta verso Strava: 500 senza codice ne' segreto nei log", async () => {
    fetchMock.mockRejectedValue(new TypeError(`fetch failed for ${CODE}`));
    const res = await POST(req({ code: CODE, redirect_uri: REDIRECT }));
    expect(res.status).toBe(500);
    const l = log();
    for (const s of [CODE, SECRET]) expect(l).not.toContain(s);
  });

  it("corpo non valido: 400 e nessuna chiamata a Strava", async () => {
    const res = await POST(req({ redirect_uri: REDIRECT }));
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
