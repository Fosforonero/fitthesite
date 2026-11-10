/**
 * Il contratto che la build PUBBLICATA 3.10.0+191 usa ancora:
 * `POST /api/v1/oauth/polar/exchange`, scritto da `PolarProvider` della 191
 * (tag v3.10.0+191, lib/features/providers/data/providers/polar_provider.dart).
 *
 * La 191 invia `{ code, redirectUri: "https://www.fitmesh.fit/oauth/polar/callback" }`
 * e legge la risposta con `OAuthToken.fromJson`: `access_token` (stringa,
 * obbligatoria), `expires_in` (intero, facoltativo), `token_type`.
 *
 * Questa prova congela quella forma mentre il backend nuovo (lib/polar, flag
 * POLAR_DIRECT_ENABLED, POLAR_TOKEN_ENC_KEY) entra accanto: il flag e la chiave
 * nuova NON devono cambiare nulla qui. Rete sostituita da un `fetch` finto.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "./route";

const REDIRECT_191 = "https://www.fitmesh.fit/oauth/polar/callback";
const CLIENT_ID = "client-id-sintetico-191";
const CLIENT_SECRET = "SEGRETO-SINTETICO-191";

type Chiamata = { url: string; init: RequestInit };
let chiamate: Chiamata[];

function polarFinto(token: Response, utenti: Response) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
    chiamate.push({ url: String(url), init: init ?? {} });
    return String(url).includes("polarremote.com") ? token : utenti;
  });
}

const json = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } });

/** Un IP diverso per richiesta: il limite in memoria (10/min per IP) non c'entra qui. */
let ip = 0;

/** Esattamente cio' che `PolarProvider.exchangeCodeForToken` della 191 manda. */
const richiesta191 = (corpo: unknown = { code: "codice-sintetico", redirectUri: REDIRECT_191 }) =>
  new Request("https://www.fitmesh.fit/api/v1/oauth/polar/exchange", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": `203.0.113.${++ip}` },
    body: JSON.stringify(corpo),
  });

beforeEach(() => {
  chiamate = [];
  vi.stubEnv("POLAR_CLIENT_ID", CLIENT_ID);
  vi.stubEnv("POLAR_CLIENT_SECRET", CLIENT_SECRET);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("exchange Polar della 191: forma invariata", () => {
  it("200 con access_token/token_type/expires_in/x_user_id, redirect della 191 inoltrato a Polar", async () => {
    polarFinto(
      json(200, { access_token: "TOKEN-SINTETICO", token_type: "bearer", expires_in: 31535999, x_user_id: 4242 }),
      json(409, {}),
    );
    const r = await POST(richiesta191());
    expect(r.status).toBe(200);
    const corpo = await r.json();
    expect(Object.keys(corpo).sort()).toEqual(["access_token", "expires_in", "token_type", "x_user_id"]);
    // OAuthToken.fromJson della 191: access_token stringa, expires_in intero.
    expect(typeof corpo.access_token).toBe("string");
    expect(Number.isInteger(corpo.expires_in)).toBe(true);

    expect(chiamate).toHaveLength(2);
    const token = chiamate[0];
    expect(token.url).toBe("https://polarremote.com/v2/oauth2/token");
    const form = new URLSearchParams(String(token.init.body));
    expect(form.get("grant_type")).toBe("authorization_code");
    expect(form.get("code")).toBe("codice-sintetico");
    expect(form.get("redirect_uri")).toBe(REDIRECT_191);
    const basic = Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString("base64");
    expect((token.init.headers as Record<string, string>).Authorization).toBe(`Basic ${basic}`);
    expect(chiamate[1].url).toBe("https://www.polaraccesslink.com/v3/users");
    expect(JSON.parse(String(chiamate[1].init.body))).toEqual({ "member-id": "4242" });
  });

  it("il backend nuovo non lo tocca: flag acceso e chiave nuova assente, stessa risposta", async () => {
    vi.stubEnv("POLAR_DIRECT_ENABLED", "true");
    vi.stubEnv("POLAR_TOKEN_ENC_KEY", "");
    polarFinto(
      json(200, { access_token: "TOKEN-SINTETICO", token_type: "bearer", expires_in: 31535999, x_user_id: 7 }),
      json(200, {}),
    );
    const r = await POST(richiesta191());
    expect(r.status).toBe(200);
    expect((await r.json()).access_token).toBe("TOKEN-SINTETICO");
  });

  it("senza POLAR_CLIENT_ID/SECRET: 503 provider_not_configured e nessuna chiamata", async () => {
    vi.stubEnv("POLAR_CLIENT_SECRET", "");
    const spia = polarFinto(json(500, {}), json(500, {}));
    const r = await POST(richiesta191());
    expect(r.status).toBe(503);
    expect((await r.json()).error).toBe("provider_not_configured");
    expect(spia).not.toHaveBeenCalled();
  });

  it("corpo senza code: 400 missing_fields (forma degli errori invariata)", async () => {
    polarFinto(json(500, {}), json(500, {}));
    const r = await POST(richiesta191({ redirectUri: REDIRECT_191 }));
    expect(r.status).toBe(400);
    expect((await r.json()).error).toBe("missing_fields");
  });

  it("Polar rifiuta lo scambio: 502 polar_api_error (comportamento esistente, non corretto qui)", async () => {
    polarFinto(json(400, { error: "invalid_grant" }), json(200, {}));
    const r = await POST(richiesta191());
    expect(r.status).toBe(502);
    expect((await r.json()).error).toBe("polar_api_error");
  });
});
