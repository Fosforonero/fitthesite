/**
 * GARMIN-01: i FILE route.ts reali, a flag spento. Nessun client service_role
 * creato, nessun fetch, nessuna verifica JWT. Il flag vale solo se "true".
 * 193 (24/11): GET e DELETE con un JWT lo verificano anche a flag spento, per
 * mostrare e chiudere una connessione esistente (integrazione-spenta.test.ts).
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
// 194 (3/12/2026 notte): le richieste dei test sono quelle dell'app con l'informativa Garmin
// approvata (lib/garmin/config.ts, GARMIN_INFORMATIVA_HEADER); la vecchia app e' in
// lib/garmin/informativa-app.test.ts.
const INFORMATIVA = { "x-fitmesh-garmin-informativa": "2" };
const req = (m: string, path = "") =>
  new Request(URL_BASE + path, {
    method: m, headers: { authorization: "Bearer jwt-finto", ...INFORMATIVA }, body: m === "GET" ? undefined : "{}",
  });
/** 193 (24/11): GET e DELETE senza Authorization, come prima: zero chiamate. */
const senzaJwt = (m: string) => new Request(URL_BASE, { method: m, body: m === "GET" ? undefined : "{}" });

describe.each([undefined, "", "false", "TRUE", "1", "yes", " true"])("flag GARMIN_DIRECT_ENABLED=%s", (valore) => {
  it("tutte le route: non disponibile, zero chiamate", async () => {
    if (valore !== undefined) vi.stubEnv("GARMIN_DIRECT_ENABLED", valore);
    vi.stubEnv("GARMIN_CLIENT_ID", "client-id-finto");
    vi.stubEnv("GARMIN_CLIENT_SECRET", "client-secret-finto");

    const radice = await import("./route");
    const g = await radice.GET(senzaJwt("GET"));
    expect(g.status).toBe(200);
    expect(await g.json()).toMatchObject({ disponibile: false, connessione: { stato: "non_disponibile" } });
    const d = await radice.DELETE(senzaJwt("DELETE"));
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

describe("flag spento, GET e DELETE con un JWT (193, 24/11): si verifica il JWT, il deposito solo dopo", () => {
  it("JWT rifiutato da Supabase: 401 con disponibile=false (GET) e 401 (DELETE), nessun client service_role, nessuna rete", async () => {
    vi.stubEnv("GARMIN_DIRECT_ENABLED", "false");
    const rifiuto = (async () =>
      new Response(JSON.stringify({ error: "invalid_or_expired_token" }), { status: 401 })) as never;
    // Implementazione ripristinata in ogni caso: non deve passare ai test successivi.
    const predefinita = requireUser.getMockImplementation()!;
    requireUser.mockImplementation(rifiuto);
    let g: Response;
    let d: Response;
    try {
      const radice = await import("./route");
      g = await radice.GET(req("GET"));
      d = await radice.DELETE(req("DELETE"));
    } finally {
      requireUser.mockImplementation(predefinita);
    }
    expect(g.status).toBe(401);
    expect(await g.json()).toMatchObject({ disponibile: false, connessione: { stato: "non_disponibile" } });
    expect(d.status).toBe(401);
    expect(requireUser).toHaveBeenCalledTimes(2);
    expect(creaAdmin).not.toHaveBeenCalled();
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

// 193 scelta A: i route.ts reali leggono elenco e apertura dall'ambiente del
// server. Flag acceso e configurazione completa, JWT VALIDO di un account fuori
// elenco: nessun client service_role (quindi nessuna lettura ne' scrittura nel
// database), nessun fetch.
describe("scelta A: account fuori elenco sui route.ts reali", () => {
  const FUORI = "cccccccc-0000-4000-8000-00000000000c";
  const accendi = (tester?: string) => {
    vi.stubEnv("GARMIN_DIRECT_ENABLED", "true");
    vi.stubEnv("GARMIN_CLIENT_ID", "client-id-finto");
    vi.stubEnv("GARMIN_CLIENT_SECRET", "client-secret-finto");
    vi.stubEnv("GARMIN_TOKEN_ENC_KEY", Buffer.alloc(32, 3).toString("base64"));
    if (tester !== undefined) vi.stubEnv("GARMIN_TESTER_USER_IDS", tester);
  };

  // Un indirizzo per caso: il limite di frequenza (in memoria, per IP) viene prima del JWT.
  let ip = 0;
  const reqIp = (m: string, path: string) => new Request(URL_BASE + path, {
    method: m, body: "{}", headers: { authorization: "Bearer jwt-finto", "x-forwarded-for": `198.51.100.${++ip}`, ...INFORMATIVA },
  });

  it.each([undefined, "", "aaaaaaaa-0000-4000-8000-00000000000a"])("elenco=%s: start/cancel/complete/verify/data 503 garmin_non_disponibile", async (tester) => {
    accendi(tester);
    requireUser.mockImplementation(async () => ({ userId: FUORI }) as never);
    const moduli = {
      start: () => import("./start/route"), cancel: () => import("./cancel/route"),
      complete: () => import("./complete/route"), verify: () => import("./verify/route"),
    };
    for (const [p, carica] of Object.entries(moduli)) {
      const r: Response = await (await carica()).POST(reqIp("POST", `/${p}`));
      expect(r.status, p).toBe(503);
      expect((await r.json()).error, p).toBe("garmin_non_disponibile");
    }
    const dati = await import("../data/route");
    const d = await dati.GET(new Request("https://www.fitmesh.fit/api/v1/garmin/data?dal=2026-11-01&al=2026-11-02",
      { headers: { authorization: "Bearer jwt-finto" } }));
    expect((await d.json()).error).toBe("garmin_non_disponibile");
    expect(creaAdmin).not.toHaveBeenCalled();
    expect(fetchFinto).not.toHaveBeenCalled();
    requireUser.mockReset();
  });

  it("exchange e refresh con JWT fuori elenco: ritirate (410) come a flag spento, nessuna lettura", async () => {
    accendi();
    for (const carica of [() => import("../../oauth/garmin/exchange/route"), () => import("../../oauth/garmin/refresh/route")]) {
      const r: Response = await (await carica()).POST(req("POST", ""));
      expect(r.status).toBe(410);
      expect((await r.json()).error).toBe("endpoint_ritirato");
    }
    expect(requireUser).not.toHaveBeenCalled();
    expect(creaAdmin).not.toHaveBeenCalled();
    expect(fetchFinto).not.toHaveBeenCalled();
  });

  it("elenco vuoto e apertura spenta: la callback non tocca il database", async () => {
    accendi();
    const cb = await import("../../oauth/garmin/callback/route");
    const page = await cb.GET(new Request(`https://www.fitmesh.fit/api/v1/oauth/garmin/callback?code=c&state=${"s".repeat(43)}`));
    expect(await page.text()).toContain("fitmeshsync://garmin/callback?esito=non_disponibile");
    expect(creaAdmin).not.toHaveBeenCalled();
  });
});
