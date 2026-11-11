/**
 * `POST /api/v1/oauth/polar/exchange` e' RITIRATO (11/11/2026).
 *
 * Prima restituiva un token Polar a chiunque presentasse un `code`: niente
 * JWT, niente PKCE, nessun legame con un utente FitMesh (revisione
 * indipendente del 10/11, rilievo R1 CRITICO). Il collegamento passa ora solo
 * dal backend `/api/v1/polar/*` (codice custodito sul server, `ritorno` legato
 * al JWT di chi ha avviato).
 *
 * Chi la chiamerebbe: la 191 pubblicata ha il codice ma non la raggiunge
 * (Polar «In arrivo», `kIngestingProviderIds` senza `polar`, tag v3.10.0+191);
 * la 192 usa `https://www.fitmesh.fit/api/v1/polar`.
 *
 * Queste prove mettono l'ambiente nel caso PEGGIORE (credenziali Polar, flag
 * del backend nuovo e chiave presenti) e pretendono, per qualunque corpo:
 * 410, nessun token nel corpo, nessuna chiamata di rete, nessun log.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "./route";

const REDIRECT_191 = "https://www.fitmesh.fit/oauth/polar/callback";

let ip = 0;
const richiesta = (corpo: string) =>
  new Request("https://www.fitmesh.fit/api/v1/oauth/polar/exchange", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": `203.0.113.${++ip}` },
    body: corpo,
  });

// Spie: per le prove conta solo se sono state chiamate.
let rete: unknown;
let log: unknown[];

beforeEach(() => {
  vi.stubEnv("POLAR_CLIENT_ID", "client-id-sintetico");
  vi.stubEnv("POLAR_CLIENT_SECRET", "SEGRETO-SINTETICO");
  vi.stubEnv("POLAR_DIRECT_ENABLED", "true");
  vi.stubEnv("POLAR_TOKEN_ENC_KEY", Buffer.alloc(32, 7).toString("base64"));
  // Se la route chiamasse Polar, riceverebbe un token: la prova deve vederlo.
  rete = vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
    new Response(
      JSON.stringify({ access_token: "TOKEN-SINTETICO", token_type: "bearer", expires_in: 31535999, x_user_id: 4242 }),
      { status: 200, headers: { "content-type": "application/json" } },
    ),
  );
  log = [
    vi.spyOn(console, "error").mockImplementation(() => undefined),
    vi.spyOn(console, "warn").mockImplementation(() => undefined),
    vi.spyOn(console, "log").mockImplementation(() => undefined),
  ];
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const CORPI: Array<[string, string]> = [
  ["la richiesta esatta della 191", JSON.stringify({ code: "codice-sintetico", redirectUri: REDIRECT_191 })],
  ["un code senza redirect", JSON.stringify({ code: "codice-sintetico" })],
  ["un corpo vuoto", ""],
  ["un JSON non valido", "{"],
];

describe("exchange Polar ritirato", () => {
  it.each(CORPI)("%s: 410 endpoint_ritirato, nessun token, nessuna rete, nessun log", async (_n, corpo) => {
    const r = await POST(richiesta(corpo));
    expect(r.status).toBe(410);
    expect(r.headers.get("cache-control")).toBe("no-store");
    const testo = await r.text();
    expect(JSON.parse(testo)).toEqual({ error: "endpoint_ritirato" });
    expect(testo).not.toContain("access_token");
    expect(testo).not.toContain("TOKEN-SINTETICO");
    expect(rete).not.toHaveBeenCalled();
    for (const l of log) expect(l).not.toHaveBeenCalled();
  });

  it("molte richieste di fila: sempre 410, mai un 429 che tradisca un limitatore ancora vivo", async () => {
    for (let k = 0; k < 15; k++) {
      const r = await POST(
        new Request("https://www.fitmesh.fit/api/v1/oauth/polar/exchange", {
          method: "POST",
          headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.9" },
          body: JSON.stringify({ code: `c${k}` }),
        }),
      );
      expect(r.status).toBe(410);
    }
    expect(rete).not.toHaveBeenCalled();
  });

  it("il modulo del vecchio scambio non esiste piu'", async () => {
    // lib/oauth/polar-backend.ts era importato solo da questa route.
    await expect(import("@/lib/oauth/polar-backend" as string)).rejects.toThrow();
  });
});
