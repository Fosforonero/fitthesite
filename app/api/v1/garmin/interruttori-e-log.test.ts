/**
 * 194 (3/12/2026, compito B3): Garmin diretto e Polar diretto restano spenti
 * finche' le variabili del server non li accendono, e nessuna route o modulo
 * Garmin/Polar scrive nei log il corpo della richiesta, token o errori grezzi.
 *
 * (b) Interruttori, verificati SENZA cambiarli:
 *  - GARMIN_DIRECT_ENABLED (lib/garmin/config.ts readGarminConfig): acceso
 *    solo con la stringa esatta "true"; GARMIN_INGESTIONE_ENABLED separato
 *    per i webhook; GARMIN_TESTER_USER_IDS / GARMIN_APERTURA_PUBBLICA: nessuno
 *    ammesso per default;
 *  - POLAR_DIRECT_ENABLED (lib/polar/cablaggio.ts polarAbilitato) e
 *    POLAR_TESTER_USER_IDS / POLAR_APERTURA_PUBBLICA (lib/polar/disponibilita.ts):
 *    stesso schema. La prova a variabile ASSENTE per tutte le route Polar e'
 *    app/api/v1/polar/cablaggio-rotte.test.ts («flag spento»);
 *  - le route Garmin gia' provate a variabile assente in
 *    connection/route.test.ts (radice, start, cancel, complete, verify,
 *    callback, webhook dailies/sleeps/activities). Qui le altre: data,
 *    webhook deregistrations e user-permissions, oauth exchange e refresh
 *    (ritirate), e il cron garmin-ingestione dal suo route.ts.
 *
 * (a) Log: su main (a9461268) i vecchi webhook scrivevano `raw.slice(0, 200)`
 * dopo la firma; in questo ramo i webhook passano da lib/garmin/webhook.ts,
 * che non legge il corpo prima della verifica e logga solo codici
 * (registro.ts). La prova statica sotto fa rosso se una route o un modulo
 * Garmin/Polar torna a passare a console.* il corpo, il testo, un token o un
 * errore grezzo (mutante: la riga di main rimessa nel webhook dailies).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { creaAdmin, requireUser } = vi.hoisted(() => ({
  creaAdmin: vi.fn(() => { throw new Error("createAdminClient non deve essere chiamato"); }),
  requireUser: vi.fn(async () => { throw new Error("requireUser non deve essere chiamato"); }),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: creaAdmin }));
vi.mock("@/lib/api/auth-helpers", () => ({ requireUser }));

const fetchFinto = vi.fn(async () => { throw new Error("nessuna rete"); });
/** Tutte le variabili che accendono o abilitano Garmin: assenti. */
const VARIABILI_GARMIN = ["GARMIN_DIRECT_ENABLED", "GARMIN_INGESTIONE_ENABLED", "GARMIN_TESTER_USER_IDS",
  "GARMIN_APERTURA_PUBBLICA", "GARMIN_CLIENT_ID", "GARMIN_CLIENT_SECRET", "GARMIN_TOKEN_ENC_KEY"];

beforeEach(() => {
  vi.stubGlobal("fetch", fetchFinto);
  for (const v of VARIABILI_GARMIN) vi.stubEnv(v, undefined as unknown as string);
  for (const m of ["info", "log", "warn", "error"] as const) vi.spyOn(console, m).mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

const post = (p: string) => new Request(`https://www.fitmesh.fit${p}`, { method: "POST", body: "{}" });

describe("(b) senza variabili d'ambiente Garmin resta spento", () => {
  it("data, webhook deregistrations e user-permissions, exchange e refresh: non disponibili, zero client e zero rete", async () => {
    const dati = await import("./data/route");
    const r = await dati.GET(new Request("https://www.fitmesh.fit/api/v1/garmin/data?dal=2026-12-01&al=2026-12-02",
      { headers: { authorization: "Bearer jwt-finto" } }));
    expect(r.status).toBe(503);
    expect((await r.json()).error).toBe("garmin_non_disponibile");

    for (const [nome, carica] of [
      ["deregistrations", () => import("./webhook/deregistrations/route")],
      ["user-permissions", () => import("./webhook/user-permissions/route")],
    ] as const) {
      const w = await carica();
      const req = post(`/api/v1/garmin/webhook/${nome}`);
      const risposta = await w.POST(req);
      expect(risposta.status, nome).toBe(503);
      expect((await risposta.json()).error, nome).toBe("garmin_non_disponibile");
      expect(req.bodyUsed, nome).toBe(false);
    }
    for (const carica of [() => import("../oauth/garmin/exchange/route"), () => import("../oauth/garmin/refresh/route")]) {
      const mod = await carica();
      const req = post("/api/v1/oauth/garmin/x");
      expect((await mod.POST(req)).status).toBe(410);
      expect(req.bodyUsed).toBe(false);
    }
    expect(creaAdmin).not.toHaveBeenCalled();
    expect(requireUser).not.toHaveBeenCalled();
    expect(fetchFinto).not.toHaveBeenCalled();
  });

  it("cron garmin-ingestione autorizzato ma senza GARMIN_DIRECT_ENABLED: 503, nessun client", async () => {
    vi.stubEnv("CRON_SECRET", "segreto-cron-finto");
    const cron = await import("../../cron/garmin-ingestione/route");
    const r = await cron.GET(new Request("https://www.fitmesh.fit/api/cron/garmin-ingestione",
      { headers: { authorization: "Bearer segreto-cron-finto" } }));
    expect(r.status).toBe(503);
    expect((await r.json()).error).toBe("garmin_non_disponibile");
    expect(creaAdmin).not.toHaveBeenCalled();
    expect(fetchFinto).not.toHaveBeenCalled();
  });
});

/** File di produzione Garmin e Polar (route e moduli), senza prove. */
function sorgenti(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return sorgenti(p);
    return /\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n) ? [p] : [];
  });
}
const RADICI = ["app/api/v1/garmin", "app/api/v1/polar", "app/api/v1/oauth/garmin", "app/api/v1/oauth/polar",
  "app/api/cron/garmin-ingestione", "app/api/cron/garmin-cancellazioni", "app/api/cron/garmin-revoche",
  "app/api/cron/polar-revoche", "lib/garmin", "lib/polar"];
/** Gli argomenti di ogni chiamata console.*, fino alla parentesi che la chiude. */
function chiamateConsole(testo: string): string[] {
  const out: string[] = [];
  for (const m of testo.matchAll(/console\.(?:log|info|warn|error|debug)\(/g)) {
    let livello = 1;
    let i = (m.index ?? 0) + m[0].length;
    const inizio = i;
    while (i < testo.length && livello > 0) {
      if (testo[i] === "(") livello += 1;
      else if (testo[i] === ")") livello -= 1;
      i += 1;
    }
    out.push(testo.slice(inizio, i - 1));
  }
  return out;
}
/** Corpo, testo della richiesta, token, identificativi o errori grezzi. */
const VIETATO_NEI_LOG = /\braw\b|\bbody\b|\bcorpo\b|\.text\(|\.json\(|\breq\b|richiesta|token|access_token|x_user_id|userId|garminUserId|\berr\b|\berrore\b|\.message|\bstack\b/i;

describe("(a) log delle route e dei moduli Garmin e Polar", () => {
  it("nessuna chiamata console.* riceve il corpo, il testo della richiesta, token o errori grezzi", () => {
    const file = RADICI.flatMap((r) => sorgenti(join(process.cwd(), r)));
    expect(file.length).toBeGreaterThan(20);
    const trovate: string[] = [];
    for (const f of file) {
      for (const a of chiamateConsole(readFileSync(f, "utf8"))) {
        if (VIETATO_NEI_LOG.test(a)) trovate.push(`${f.slice(process.cwd().length + 1)}: ${a}`);
      }
    }
    expect(trovate).toEqual([]);
  });
});
