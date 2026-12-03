/**
 * GET /api/cron/polar-revoche: chiuso senza segreto del cron, chiuso senza
 * configurazione Polar, nessuna rete e nessun archivio in quei casi.
 * L'archivio e' sostituito: nessun database, nessun segreto reale.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const creaAdmin = vi.fn();
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => creaAdmin() }));

import { GET } from "./route";

const SEGRETO_CRON = "segreto-cron-sintetico";
const chiamata = (auth?: string) =>
  new Request("https://www.fitmesh.fit/api/cron/polar-revoche", {
    headers: auth ? { authorization: auth } : {},
  });

let rete: unknown;
let log: unknown[];

beforeEach(() => {
  creaAdmin.mockReset();
  vi.stubEnv("CRON_SECRET", SEGRETO_CRON);
  vi.stubEnv("POLAR_CLIENT_ID", "client-id-sintetico");
  vi.stubEnv("POLAR_CLIENT_SECRET", "SEGRETO-SINTETICO");
  vi.stubEnv("POLAR_TOKEN_ENC_KEY", Buffer.alloc(32, 7).toString("base64"));
  vi.stubEnv("POLAR_ACCOUNT_REF_KEY", Buffer.alloc(32, 11).toString("base64"));
  rete = vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response("{}", { status: 204 }));
  log = [
    vi.spyOn(console, "log").mockImplementation(() => undefined),
    vi.spyOn(console, "error").mockImplementation(() => undefined),
  ];
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("cron delle revoche Polar: accesso", () => {
  it.each([
    ["senza header", undefined],
    ["con un segreto sbagliato", "Bearer altro"],
    ["con lo schema sbagliato", `Basic ${SEGRETO_CRON}`],
  ])("%s: 401, nessun archivio, nessuna rete", async (_n, auth) => {
    const r = await GET(chiamata(auth));
    expect(r.status).toBe(401);
    expect(creaAdmin).not.toHaveBeenCalled();
    expect(rete).not.toHaveBeenCalled();
  });

  it("CRON_SECRET non configurato: 401 anche con 'Bearer ' vuoto", async () => {
    vi.stubEnv("CRON_SECRET", "");
    const r = await GET(chiamata("Bearer "));
    expect(r.status).toBe(401);
    expect(creaAdmin).not.toHaveBeenCalled();
  });

  it("CRON_SECRET assente: 401 anche con 'Bearer undefined' (il confronto non si fa sul testo vuoto)", async () => {
    vi.stubEnv("CRON_SECRET", undefined as unknown as string);
    const r = await GET(chiamata("Bearer undefined"));
    expect(r.status).toBe(401);
    expect(creaAdmin).not.toHaveBeenCalled();
    expect(rete).not.toHaveBeenCalled();
  });
});

describe("cron delle revoche Polar: fail-closed sulla configurazione", () => {
  it.each(["POLAR_CLIENT_ID", "POLAR_CLIENT_SECRET", "POLAR_TOKEN_ENC_KEY", "POLAR_ACCOUNT_REF_KEY"])(
    "%s mancante: 503, nessun archivio, nessuna rete, nessun nome di variabile nel corpo",
    async (nome) => {
      vi.stubEnv(nome, "");
      const r = await GET(chiamata(`Bearer ${SEGRETO_CRON}`));
      const testo = await r.text();
      expect(r.status).toBe(503);
      expect(JSON.parse(testo)).toEqual({ error: "polar_configurazione_incompleta" });
      expect(testo).not.toContain("POLAR_");
      expect(creaAdmin).not.toHaveBeenCalled();
      expect(rete).not.toHaveBeenCalled();
    },
  );

  it("POLAR_TOKEN_ENC_KEY_PRECEDENTE non valida: fail-closed 503", async () => {
    vi.stubEnv("POLAR_TOKEN_ENC_KEY_PRECEDENTE", Buffer.alloc(16, 2).toString("base64"));
    const r = await GET(chiamata(`Bearer ${SEGRETO_CRON}`));
    expect(r.status).toBe(503);
    expect(creaAdmin).not.toHaveBeenCalled();
  });

  it("service role non disponibile: 503 senza rete", async () => {
    creaAdmin.mockImplementation(() => {
      throw new Error("SUPABASE_SERVICE_ROLE_KEY mancante");
    });
    const r = await GET(chiamata(`Bearer ${SEGRETO_CRON}`));
    expect(r.status).toBe(503);
    expect(rete).not.toHaveBeenCalled();
  });

  it("il flag del collegamento spento NON ferma le revoche (coda vuota: 200, zero chiamate)", async () => {
    vi.stubEnv("POLAR_DIRECT_ENABLED", "false");
    const vuoto = { data: [], error: null };
    // 1/12: a fine giro anche la DELETE delle voci oltre il tetto di durata.
    const filtri: Array<[string, string, unknown]> = [];
    const q: Record<string, unknown> = {
      select: () => q,
      order: () => q,
      limit: () => Promise.resolve(vuoto),
      delete: () => { filtri.push(["delete", "", null]); return q; },
      lt: (c: string, v: unknown) => { filtri.push(["lt", c, v]); return q; },
      then: (ok: (v: typeof vuoto) => unknown) => Promise.resolve(vuoto).then(ok),
    };
    creaAdmin.mockReturnValue({ from: () => q });
    const r = await GET(chiamata(`Bearer ${SEGRETO_CRON}`));
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ esaminate: 0, scadute: 0 });
    expect(rete).not.toHaveBeenCalled();
    expect(filtri.map(([op, c]) => `${op}:${c}`)).toEqual(["delete:", "lt:creata_il"]);
  });

  it("errore dell'archivio: 500 errore_interno, log solo con il codice", async () => {
    const q = {
      select: () => q,
      order: () => q,
      limit: () => Promise.resolve({ data: null, error: { message: "relation polar_revoche_pendenti does not exist" } }),
    };
    creaAdmin.mockReturnValue({ from: () => q });
    const r = await GET(chiamata(`Bearer ${SEGRETO_CRON}`));
    const testo = await r.text();
    expect(r.status).toBe(500);
    expect(testo).not.toContain("relation");
    const [, errLog] = log as Array<{ mock: { calls: unknown[][] } }>;
    expect(errLog.mock.calls).toEqual([["[polar] revoche: errore_interno"]]);
  });
});
