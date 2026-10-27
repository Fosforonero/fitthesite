/**
 * GARMIN-01: comportamenti degli stub precedenti che vanno corretti.
 * Questa suite e' scritta per essere ROSSA sul codice di origin/main c4ef13b4
 * e verde dopo la correzione (log in stato-lavoro/192/garmin-01/log/).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const SEGRETO_UPSTREAM = "CORPO-UPSTREAM-SINTETICO-a1b2c3";
const BATTITO = "BATTITO-SINTETICO-77";

function scriviTutto(spie: Array<ReturnType<typeof vi.spyOn>>): string {
  return spie.flatMap((s) => s.mock.calls.map((c) => c.map(String).join(" "))).join("\n");
}

describe("GARMIN-01 rosso-prima: route OAuth pubbliche e webhook", () => {
  let fetchFinto: ReturnType<typeof vi.fn>;
  let spie: Array<ReturnType<typeof vi.spyOn>>;

  beforeEach(() => {
    vi.stubEnv("GARMIN_CLIENT_ID", "client-id-sintetico");
    vi.stubEnv("GARMIN_CLIENT_SECRET", "client-secret-sintetico");
    vi.stubEnv("GARMIN_WEBHOOK_SECRET", "webhook-secret-sintetico");
    fetchFinto = vi.fn(async () => new Response(SEGRETO_UPSTREAM, { status: 400 }));
    vi.stubGlobal("fetch", fetchFinto);
    spie = (["log", "info", "warn", "error"] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => {}),
    );
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("exchange senza JWT: ritirata (410), nessuna chiamata a Garmin, nessun corpo upstream", async () => {
    const { POST } = await import("./exchange/route");
    const res = await POST(new Request("https://www.fitmesh.fit/api/v1/oauth/garmin/exchange", {
      method: "POST", body: JSON.stringify({ code: "codice-sintetico" }),
    }));
    const testo = await res.text();
    expect(res.status).toBe(410);
    expect(testo).toContain("endpoint_ritirato");
    expect(testo).not.toContain(SEGRETO_UPSTREAM);
    expect(fetchFinto).not.toHaveBeenCalled();
  });

  it("refresh senza JWT: ritirata (410), nessuna chiamata a Garmin", async () => {
    const { POST } = await import("./refresh/route");
    const res = await POST(new Request("https://www.fitmesh.fit/api/v1/oauth/garmin/refresh", {
      method: "POST", body: JSON.stringify({ refresh_token: "refresh-sintetico" }),
    }));
    expect(res.status).toBe(410);
    expect(await res.text()).not.toContain(SEGRETO_UPSTREAM);
    expect(fetchFinto).not.toHaveBeenCalled();
  });

  it("webhook dailies: non disponibile e nessun corpo salute nei log", async () => {
    const { POST } = await import("../../garmin/webhook/dailies/route");
    const res = await POST(new Request("https://www.fitmesh.fit/api/v1/garmin/webhook/dailies", {
      method: "POST",
      headers: { "x-webhook-secret": "webhook-secret-sintetico" },
      body: JSON.stringify({ dailies: [{ userId: "utente-sintetico", steps: BATTITO }] }),
    }));
    expect(res.status).toBe(503);
    expect(scriviTutto(spie)).not.toContain(BATTITO);
  });
});

// Prima di GARMIN-01 queste due prove giravano contro
// lib/oauth/garmin-backend.ts#exchangeGarminCode (rimosso): verifier
// opzionale e risposta incompleta accettata con scadenza di un'ora inventata.
// Rosso registrato in log/rosso-prima-ritiro.log. Ora puntano al client nuovo.
describe("GARMIN-01: verifier PKCE obbligatorio e risposta token validata", () => {
  const cred = { clientId: "client-id-sintetico", clientSecret: "client-secret-sintetico", metodo: "body" as const };

  it("uno scambio senza verifier (o con verifier fuori specifica) non deve nemmeno partire", async () => {
    const { scambiaCodice } = await import("@/lib/garmin/client-oauth");
    const trasporto = vi.fn(async () => ({ status: 200, testo: "{}" }));
    await expect(scambiaCodice(trasporto, cred, "codice-sintetico", "")).rejects.toThrow();
    await expect(scambiaCodice(trasporto, cred, "codice-sintetico", "corto")).rejects.toThrow();
    await expect(scambiaCodice(trasporto, cred, "codice-sintetico", "v".repeat(42) + "!")).rejects.toThrow();
    expect(trasporto).not.toHaveBeenCalled();
  });

  it("una risposta token senza expires_in e refresh_token e' un errore, non un'ora inventata", async () => {
    const { scambiaCodice } = await import("@/lib/garmin/client-oauth");
    const trasporto = vi.fn(async () => ({ status: 200, testo: JSON.stringify({ access_token: "access-sintetico" }) }));
    await expect(scambiaCodice(trasporto, cred, "codice-sintetico", "v".repeat(43))).rejects.toThrow(
      "garmin_risposta_non_valida",
    );
  });
});
