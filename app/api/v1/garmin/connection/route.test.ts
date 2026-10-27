/**
 * GARMIN-01: i FILE route.ts reali, a flag spento. Nessun client service_role
 * creato, nessun fetch, nessuna verifica JWT. Il flag vale solo se "true".
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { creaAdmin, requireUser } = vi.hoisted(() => ({
  creaAdmin: vi.fn(() => { throw new Error("createAdminClient non deve essere chiamato"); }),
  requireUser: vi.fn(async () => { throw new Error("requireUser non deve essere chiamato"); }),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: creaAdmin }));
vi.mock("@/lib/api/auth-helpers", () => ({ requireUser }));

const fetchFinto = vi.fn(async () => { throw new Error("nessuna rete"); });

beforeEach(() => {
  vi.stubGlobal("fetch", fetchFinto);
  vi.spyOn(console, "info").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const URL_BASE = "https://www.fitmesh.fit/api/v1/garmin/connection";
const req = (m: string, path = "") =>
  new Request(URL_BASE + path, { method: m, headers: { authorization: "Bearer jwt-finto" }, body: m === "GET" ? undefined : "{}" });

describe.each([undefined, "", "false", "TRUE", "1", "yes", " true"])("flag GARMIN_DIRECT_ENABLED=%s", (valore) => {
  it("tutte le route: non disponibile, zero chiamate", async () => {
    if (valore !== undefined) vi.stubEnv("GARMIN_DIRECT_ENABLED", valore);
    vi.stubEnv("GARMIN_CLIENT_ID", "client-id-finto");
    vi.stubEnv("GARMIN_CLIENT_SECRET", "client-secret-finto");

    const radice = await import("./route");
    const g = await radice.GET(req("GET"));
    expect(g.status).toBe(200);
    expect(await g.json()).toMatchObject({ disponibile: false, connessione: { stato: "non_disponibile" } });
    const d = await radice.DELETE(req("DELETE"));
    expect(d.status).toBe(503);

    const moduli = {
      start: () => import("./start/route"), cancel: () => import("./cancel/route"),
      complete: () => import("./complete/route"), verify: () => import("./verify/route"),
    };
    for (const [p, carica] of Object.entries(moduli)) {
      const mod = await carica();
      const r: Response = await mod.POST(req("POST", `/${p}`));
      expect(r.status).toBe(503);
      expect(await r.json()).toMatchObject({ contractVersion: 1, error: "garmin_non_disponibile" });
    }
    const cb = await import("../../oauth/garmin/callback/route");
    const page = await cb.GET(new Request("https://www.fitmesh.fit/api/v1/oauth/garmin/callback?code=c&state=s"));
    expect(await page.text()).toContain("fitmeshsync://garmin/callback?esito=non_disponibile");

    const webhook = {
      dailies: () => import("../webhook/dailies/route"), sleeps: () => import("../webhook/sleeps/route"),
      activities: () => import("../webhook/activities/route"),
    };
    for (const [t, carica] of Object.entries(webhook)) {
      const w = await carica();
      const r: Response = await w.POST(new Request(`https://www.fitmesh.fit/api/v1/garmin/webhook/${t}`, { method: "POST", body: "{}" }));
      expect(r.status).toBe(503);
      expect((await r.json()).error).toBe("garmin_non_disponibile");
    }
    expect(creaAdmin).not.toHaveBeenCalled();
    expect(requireUser).not.toHaveBeenCalled();
    expect(fetchFinto).not.toHaveBeenCalled();
  });
});

describe("flag acceso, ingestione non implementata", () => {
  it("webhook: 503 ingestione_non_attiva, corpo non letto", async () => {
    vi.stubEnv("GARMIN_DIRECT_ENABLED", "true");
    const w = await import("../webhook/dailies/route");
    const corpo = new Request("https://www.fitmesh.fit/api/v1/garmin/webhook/dailies", { method: "POST", body: "{\"dailies\":[]}" });
    const r: Response = await w.POST(corpo);
    expect(r.status).toBe(503);
    expect((await r.json()).error).toBe("ingestione_non_attiva");
    expect(corpo.bodyUsed).toBe(false);
  });

  it("flag acceso senza chiave di cifratura: configurazione incompleta, nessuna verifica JWT", async () => {
    vi.stubEnv("GARMIN_DIRECT_ENABLED", "true");
    vi.stubEnv("GARMIN_CLIENT_ID", "client-id-finto");
    vi.stubEnv("GARMIN_CLIENT_SECRET", "client-secret-finto");
    const mod = await import("./start/route");
    const r: Response = await mod.POST(req("POST", "/start"));
    expect(r.status).toBe(503);
    expect((await r.json()).error).toBe("garmin_configurazione_incompleta");
    expect(requireUser).not.toHaveBeenCalled();
    expect(creaAdmin).not.toHaveBeenCalled();
  });
});
