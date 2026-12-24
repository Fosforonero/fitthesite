/**
 * Route refresh Strava con un finto Strava che REGISTRA cosa riceve (nessuna
 * rete). Stessa regola dello scambio (3/12, 194): all'app tornano solo i
 * campi che OAuthToken.fromJson usa davvero: access_token, refresh_token,
 * expires_at. Sul 502 solo lo stato di Strava: l'app (esito_lettura.dart,
 * rinnovoRifiutatoDalServizio) dichiara scaduto il collegamento da
 * `stravaStatus` 400/401/403; Strava non usa `invalid_grant`, quindi il
 * corpo non serviva a nessuna decisione.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "./route";

const SECRET = "SEGRETO-STRAVA-xyz987";
const CLIENT_ID = "4242";
const VECCHIO = "RINNOVO-VECCHIO-rrr111";
const ACCESS = "ACCESSO-aaa222";
const NUOVO = "RINNOVO-NUOVO-rrr333";

let ipCounter = 0;
function req(body: unknown): Request {
  ipCounter++;
  return new Request("https://www.fitmesh.fit/api/v1/oauth/strava/refresh", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": `10.32.0.${ipCounter}` },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

let fetchMock: ReturnType<typeof vi.fn>;
let spie: ReturnType<typeof vi.spyOn>[];

beforeEach(() => {
  process.env.STRAVA_CLIENT_ID = CLIENT_ID;
  process.env.STRAVA_CLIENT_SECRET = SECRET;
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
});

function log(): string {
  return spie
    .flatMap((s) => s.mock.calls)
    .map((c) => c.map((a: unknown) => (a instanceof Error ? `${a.name} ${a.message} ${a.stack}` : String(a))).join(" "))
    .join("\n");
}

describe("strava refresh: cosa entra e cosa esce", () => {
  it("a Strava: solo client_id, client_secret, grant_type, refresh_token", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ token_type: "Bearer", access_token: ACCESS, expires_at: 1900000000, expires_in: 21600, refresh_token: NUOVO }), { status: 200 }),
    );
    await POST(req({ refresh_token: VECCHIO }));
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://www.strava.com/api/v3/oauth/token");
    expect(JSON.parse(String(init.body))).toEqual({
      client_id: CLIENT_ID,
      client_secret: SECRET,
      grant_type: "refresh_token",
      refresh_token: VECCHIO,
    });
  });

  it("all'app: solo access_token, refresh_token, expires_at (anche se Strava aggiungesse un atleta)", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          token_type: "Bearer",
          access_token: ACCESS,
          expires_at: 1900000000,
          expires_in: 21600,
          refresh_token: NUOVO,
          athlete: { id: 123456, firstname: "Meow", city: "Bologna" },
        }),
        { status: 200 },
      ),
    );
    const res = await POST(req({ refresh_token: VECCHIO }));
    expect(res.status).toBe(200);
    const testo = await res.text();
    expect(JSON.parse(testo)).toEqual({ access_token: ACCESS, refresh_token: NUOVO, expires_at: 1900000000 });
    for (const s of ["athlete", "Meow", "Bologna", "123456", VECCHIO]) expect(testo).not.toContain(s);
    expect(log()).toBe("");
  });

  it.each([400, 401, 403, 500])("502 da Strava %i: all'app solo lo stato, mai il corpo", async (stato) => {
    const corpo = JSON.stringify({
      message: "Bad Request",
      errors: [{ resource: "RefreshToken", field: `refresh_token ${VECCHIO}`, code: "invalid" }],
    });
    fetchMock.mockResolvedValue(new Response(corpo, { status: stato }));
    const res = await POST(req({ refresh_token: VECCHIO }));
    expect(res.status).toBe(502);
    const testo = await res.text();
    expect(JSON.parse(testo)).toEqual({ error: "strava_api_error", details: { stravaStatus: stato } });
    for (const s of [VECCHIO, "RefreshToken", "Bad Request"]) expect(testo).not.toContain(s);
    expect(log()).not.toContain(VECCHIO);
  });

  it("errore imprevisto (200 non JSON con un token dentro): nel log solo il tipo d'errore", async () => {
    fetchMock.mockResolvedValue(new Response(`${ACCESS}&refresh_token=${NUOVO}`, { status: 200 }));
    const res = await POST(req({ refresh_token: VECCHIO }));
    expect(res.status).toBe(500);
    const l = log();
    expect(l).toContain("[strava/refresh]");
    // Il messaggio di un JSON non valido riporta l'inizio del corpo: qui l'inizio e' un token.
    for (const s of ["ACCESSO", "RINNOVO", SECRET]) expect(l).not.toContain(s);
  });

  it("rete caduta: 500 senza token ne' segreto nei log", async () => {
    fetchMock.mockRejectedValue(new TypeError(`fetch failed ${VECCHIO}`));
    const res = await POST(req({ refresh_token: VECCHIO }));
    expect(res.status).toBe(500);
    const l = log();
    for (const s of [VECCHIO, SECRET]) expect(l).not.toContain(s);
  });
});
