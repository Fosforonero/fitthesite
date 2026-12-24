/**
 * Route revoke Strava (194, R1-B, 3/12) con un finto Strava che registra la
 * richiesta (nessuna rete) e un finto Supabase Auth per il JWT dell'utente:
 * requireUser e' quello vero, solo createClient e' simulato.
 *
 * Documentazione di riferimento: https://developers.strava.com/docs/authentication/
 * (POST /oauth/revoke, Basic Auth client_id:client_secret, corpo form
 * `token` + `token_type_hint` facoltativo; 200 «whether or not the token was
 * found», 400 token mancante, 401 Authorization non valido, 503 «safe to
 * retry»).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getUser = vi.fn();
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ auth: { getUser: (t: string) => getUser(t) } }),
}));

import { STRAVA_REVOKE_TIMEOUT_MS } from "@/lib/oauth/strava-backend";

import { POST } from "./route";

const SECRET = "SEGRETO-STRAVA-xyz987";
const CLIENT_ID = "4242";
const JWT = "JWT-UTENTE-jjj999";
const RINNOVO = "RINNOVO-UTENTE-rrr111";
const ACCESSO = "ACCESSO-UTENTE-aaa222";

let ipCounter = 0;
function req(body: unknown, opz: { jwt?: string | null; ip?: string } = {}): Request {
  ipCounter++;
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "x-forwarded-for": opz.ip ?? `10.33.0.${ipCounter}`,
  };
  const jwt = opz.jwt === undefined ? JWT : opz.jwt;
  if (jwt !== null) headers.authorization = `Bearer ${jwt}`;
  return new Request("https://www.fitmesh.fit/api/v1/oauth/strava/revoke", {
    method: "POST",
    headers,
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
  getUser.mockReset();
  getUser.mockImplementation(async (t: string) =>
    t === JWT
      ? { data: { user: { id: "utente-1", email: null } }, error: null }
      : { data: { user: null }, error: { message: "invalid JWT" } },
  );
  spie = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
    vi.spyOn(console, m).mockImplementation(() => {}),
  );
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.STRAVA_CLIENT_ID;
  delete process.env.STRAVA_CLIENT_SECRET;
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
});

function log(): string {
  return spie
    .flatMap((s) => s.mock.calls)
    .map((c) => c.map((a: unknown) => (a instanceof Error ? `${a.name} ${a.message} ${a.stack}` : String(a))).join(" "))
    .join("\n");
}

function nessunSegretoNeiLog() {
  const l = log();
  for (const s of [RINNOVO, ACCESSO, JWT, SECRET, Buffer.from(`${CLIENT_ID}:${SECRET}`).toString("base64")]) {
    expect(l).not.toContain(s);
  }
}

/** La risposta all'app: sempre e solo { esito }. */
async function risposta(res: Response): Promise<unknown> {
  const testo = await res.text();
  for (const s of [RINNOVO, ACCESSO, JWT, SECRET, "Bad Request", "Authorization"]) {
    expect(testo).not.toContain(s);
  }
  return JSON.parse(testo);
}

describe("strava revoke: richiesta a Strava", () => {
  it("200: revocata; a Strava Basic Auth, corpo form con token e token_type_hint, niente altro", async () => {
    fetchMock.mockResolvedValue(new Response("", { status: 200 }));
    const res = await POST(req({ token: RINNOVO, token_type_hint: "refresh_token" }));
    expect(res.status).toBe(200);
    expect(await risposta(res)).toEqual({ esito: "revocata" });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://www.strava.com/oauth/revoke");
    expect(init.method).toBe("POST");
    const h = new Headers(init.headers);
    expect(h.get("authorization")).toBe(`Basic ${Buffer.from(`${CLIENT_ID}:${SECRET}`).toString("base64")}`);
    expect(h.get("content-type")).toBe("application/x-www-form-urlencoded");
    expect([...h.keys()].sort()).toEqual(["authorization", "content-type"]);
    expect(Object.fromEntries(new URLSearchParams(String(init.body)))).toEqual({
      token: RINNOVO,
      token_type_hint: "refresh_token",
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
    // Il JWT dell'utente resta al sito: non parte verso Strava.
    expect(JSON.stringify(init)).not.toContain(JWT);
    expect(log()).toBe("");
  });

  it("senza token_type_hint: a Strava solo `token` (l'access token vale come il refresh token)", async () => {
    fetchMock.mockResolvedValue(new Response("", { status: 200 }));
    const res = await POST(req({ token: ACCESSO }));
    expect(await risposta(res)).toEqual({ esito: "revocata" });
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(Object.fromEntries(new URLSearchParams(String(init.body)))).toEqual({ token: ACCESSO });
  });

  it("nessun rinnovo preliminare: una sola chiamata, a /oauth/revoke, mai a /oauth/token", async () => {
    fetchMock.mockResolvedValue(new Response("", { status: 200 }));
    await POST(req({ token: RINNOVO, token_type_hint: "refresh_token" }));
    const chiamati = fetchMock.mock.calls.map((c) => String(c[0]));
    expect(chiamati).toEqual(["https://www.strava.com/oauth/revoke"]);
  });
});

describe("strava revoke: esiti non confermati", () => {
  // Per documentazione Strava non distingue un token gia' revocato (sempre
  // 200): 400 e 401 riguardano la richiesta o le credenziali dell'app, non il
  // token. Nessuno dei due prova che FitMesh non sia piu' autorizzata.
  it.each([
    [400, JSON.stringify({ message: "Bad Request", errors: [{ field: "token", code: "missing" }] })],
    [401, JSON.stringify({ message: "Authorization Error", token: RINNOVO })],
    [403, ""],
    [429, JSON.stringify({ message: "Rate Limit Exceeded" })],
    [500, `<html>${RINNOVO}</html>`],
    [503, JSON.stringify({ message: "safe to retry" })],
  ])("Strava %i: 502 non_confermata, nel log solo lo stato", async (stato, corpo) => {
    fetchMock.mockResolvedValue(new Response(corpo, { status: stato }));
    const res = await POST(req({ token: RINNOVO, token_type_hint: "refresh_token" }));
    expect(res.status).toBe(502);
    expect(await risposta(res)).toEqual({ esito: "non_confermata" });
    expect(log()).toContain(`stato=${stato}`);
    nessunSegretoNeiLog();
  });

  it("rete caduta: 502 non_confermata, nel log solo il tipo d'errore", async () => {
    fetchMock.mockRejectedValue(new TypeError(`fetch failed token=${RINNOVO}`));
    const res = await POST(req({ token: RINNOVO }));
    expect(res.status).toBe(502);
    expect(await risposta(res)).toEqual({ esito: "non_confermata" });
    expect(log()).toContain("motivo=TypeError");
    nessunSegretoNeiLog();
  });

  it(`tempo scaduto (${STRAVA_REVOKE_TIMEOUT_MS} ms): la richiesta viene interrotta, 502 non_confermata`, async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_ok, ko) => {
          init.signal?.addEventListener("abort", () => ko(new DOMException("aborted", "AbortError")));
        }),
    );
    const promessa = POST(req({ token: RINNOVO }));
    await vi.advanceTimersByTimeAsync(STRAVA_REVOKE_TIMEOUT_MS - 1);
    let finita = false;
    void promessa.then(() => (finita = true));
    await vi.advanceTimersByTimeAsync(0);
    expect(finita).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const res = await promessa;
    expect(res.status).toBe(502);
    expect(await risposta(res)).toEqual({ esito: "non_confermata" });
    expect(log()).toContain("motivo=timeout");
    nessunSegretoNeiLog();
  });

  it.each([["STRAVA_CLIENT_ID"], ["STRAVA_CLIENT_SECRET"]])(
    "manca %s: 500 non_confermata, nessuna chiamata a Strava",
    async (nome) => {
      delete process.env[nome];
      const res = await POST(req({ token: RINNOVO }));
      expect(res.status).toBe(500);
      expect(await risposta(res)).toEqual({ esito: "non_confermata" });
      expect(fetchMock).not.toHaveBeenCalled();
      nessunSegretoNeiLog();
    },
  );

  it("Supabase non configurato sul sito: 500 non_confermata, nessuna chiamata a Strava", async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const res = await POST(req({ token: RINNOVO }));
    expect(res.status).toBe(500);
    expect(await risposta(res)).toEqual({ esito: "non_confermata" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("strava revoke: richieste rifiutate", () => {
  it("senza JWT: 401 errore, Strava non chiamato", async () => {
    const res = await POST(req({ token: RINNOVO }, { jwt: null }));
    expect(res.status).toBe(401);
    expect(await risposta(res)).toEqual({ esito: "errore" });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(getUser).not.toHaveBeenCalled();
    nessunSegretoNeiLog();
  });

  it("JWT non valido: 401 errore, Strava non chiamato", async () => {
    const res = await POST(req({ token: RINNOVO }, { jwt: "JWT-FALSO" }));
    expect(res.status).toBe(401);
    expect(await risposta(res)).toEqual({ esito: "errore" });
    expect(getUser).toHaveBeenCalledWith("JWT-FALSO");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["JSON non valido", "non json"],
    ["token mancante", { token_type_hint: "refresh_token" }],
    ["token vuoto", { token: "" }],
    ["hint sconosciuto", { token: RINNOVO, token_type_hint: "id_token" }],
  ])("corpo non valido (%s): 400 errore, Strava non chiamato", async (_n, corpo) => {
    const res = await POST(req(corpo));
    expect(res.status).toBe(400);
    expect(await risposta(res)).toEqual({ esito: "errore" });
    expect(fetchMock).not.toHaveBeenCalled();
    nessunSegretoNeiLog();
  });

  it("limite di frequenza per IP: oltre 10 al minuto 429 non_confermata, prima di Supabase e di Strava", async () => {
    fetchMock.mockImplementation(async () => new Response("", { status: 200 }));
    const ip = "10.33.250.1";
    for (let i = 0; i < 10; i++) {
      expect((await POST(req({ token: RINNOVO }, { ip }))).status).toBe(200);
    }
    getUser.mockClear();
    fetchMock.mockClear();
    const res = await POST(req({ token: RINNOVO }, { ip }));
    expect(res.status).toBe(429);
    expect(await risposta(res)).toEqual({ esito: "non_confermata" });
    expect(getUser).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
