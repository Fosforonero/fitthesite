/**
 * 193: cablaggio di produzione della ricezione Garmin.
 *
 * Il deposito SQL dell'ingestione e' cablato, ma il cancello resta il
 * verificatore di produzione (NESSUN_VERIFICATORE): con quello il client
 * service_role non viene MAI creato e il corpo non viene letto, per tutte e
 * cinque le route pubbliche, anche con flag e credenziali presenti.
 * La seconda parte prova che la fabbrica, quando verra' usata, parla davvero
 * con le funzioni `garmin_ing_*` (stessa mappatura provata su Postgres in
 * ingestione.pg.test.ts).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { creaAdmin } = vi.hoisted(() => ({
  creaAdmin: vi.fn(() => { throw new Error("createAdminClient non deve essere chiamato"); }),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: creaAdmin }));

import { depositoIngestioneProduzione, dipendenzeRicezioneProduzione } from "../webhook";
import { corpoPush, daily, SENTINELLE } from "./prova-ingestione";
import { NESSUN_VERIFICATORE } from "./verificatore";

const U1 = "garmin-finto-utente-1";
const fetchFinto = vi.fn(async () => { throw new Error("nessuna rete"); });
let log: string[] = [];

function abilita() {
  vi.stubEnv("GARMIN_DIRECT_ENABLED", "true");
  vi.stubEnv("GARMIN_CLIENT_ID", "client-id-finto-193");
  vi.stubEnv("GARMIN_CLIENT_SECRET", "client-secret-finto-NONREALE");
  vi.stubEnv("GARMIN_TOKEN_ENC_KEY", Buffer.alloc(32, 9).toString("base64"));
}

beforeEach(() => {
  log = [];
  vi.stubGlobal("fetch", fetchFinto);
  for (const m of ["info", "log", "warn", "error"] as const) {
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => { log.push(a.map(String).join(" ")); });
  }
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  creaAdmin.mockClear();
});

const ROUTE = {
  dailies: () => import("../../../app/api/v1/garmin/webhook/dailies/route"),
  sleeps: () => import("../../../app/api/v1/garmin/webhook/sleeps/route"),
  activities: () => import("../../../app/api/v1/garmin/webhook/activities/route"),
  deregistrations: () => import("../../../app/api/v1/garmin/webhook/deregistrations/route"),
  "user-permissions": () => import("../../../app/api/v1/garmin/webhook/user-permissions/route"),
} as const;

describe("route pubbliche con il verificatore di produzione", () => {
  it.each(Object.keys(ROUTE))("%s: 503 ingestione_non_attiva, corpo non letto, client mai creato, nessuna rete", async (nome) => {
    abilita();
    const mod = await ROUTE[nome as keyof typeof ROUTE]();
    const req = new Request(`https://www.fitmesh.fit/api/v1/garmin/webhook/${nome}`, {
      method: "POST",
      headers: { "content-type": "application/json", "garmin-client-id": "client-id-finto-193" },
      body: JSON.stringify(corpoPush("dailies", [daily(U1)])),
    });
    const r = await mod.POST(req);
    expect(r.status).toBe(503);
    expect(await r.json()).toMatchObject({ error: "ingestione_non_attiva", riprovabile: true });
    expect(req.bodyUsed).toBe(false);
    expect(creaAdmin).not.toHaveBeenCalled();
    expect(fetchFinto).not.toHaveBeenCalled();
    const tutto = log.join("\n");
    expect(tutto).not.toContain(U1);
    expect(tutto).not.toContain(String(SENTINELLE.passi));
    expect(tutto).not.toContain("client-secret-finto");
  });

  it.each(Object.keys(ROUTE))("%s a flag spento: 503 garmin_non_disponibile, nessun client", async (nome) => {
    const mod = await ROUTE[nome as keyof typeof ROUTE]();
    const r = await mod.POST(new Request("https://www.fitmesh.fit/x", { method: "POST", body: "{}" }));
    expect(r.status).toBe(503);
    expect((await r.json()).error).toBe("garmin_non_disponibile");
    expect(creaAdmin).not.toHaveBeenCalled();
  });
});

describe("dipendenze di produzione del nucleo", () => {
  it("il verificatore e' NESSUN_VERIFICATORE e la fabbrica del deposito non tocca il client finche' non serve", () => {
    const fabbrica = vi.fn(() => ({ rpc: vi.fn() }));
    const d = dipendenzeRicezioneProduzione(fabbrica);
    expect(d.verificatore).toBe(NESSUN_VERIFICATORE);
    expect(fabbrica).not.toHaveBeenCalled();
  });

  it("la fabbrica parla con garmin_ing_ricevi con la mappatura del deposito SQL", async () => {
    const rpc = vi.fn(async () => ({
      data: { esito: "accodata", ricevuta_id: 3, accodate: 1, scartate: {} },
      error: null,
    }));
    const dep = depositoIngestioneProduzione(() => ({ rpc }));
    const ora = new Date("2026-11-23T10:00:00.000Z");
    const r = await dep.ricevi("dailies", "a".repeat(64), 10, [{ garminUserId: U1, corpo: { x: 1 } }], {}, ora);
    expect(r).toEqual({ esito: "accodata", ricevutaId: 3, accodate: 1, scartate: {} });
    expect(rpc).toHaveBeenCalledWith("garmin_ing_ricevi", {
      p_tipo: "dailies", p_hash: "a".repeat(64), p_dimensione: 10,
      p_voci: [{ garmin_user_id: U1, corpo: { x: 1 } }], p_scartate: {}, p_ora: ora.toISOString(),
    });
  });

  it("errore RPC: il deposito lancia un codice, mai il testo del database", async () => {
    const rpc = vi.fn(async () => ({ data: null, error: { message: "dettaglio-db-segreto" } }));
    const dep = depositoIngestioneProduzione(() => ({ rpc }));
    await expect(dep.ricevi("dailies", "b".repeat(64), 1, [], {}, new Date())).rejects.toThrow("deposito_errore_rpc");
  });
});
