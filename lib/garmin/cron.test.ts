/**
 * 193: i due lavori pianificati Garmin (ingestione e cancellazioni).
 * Autorizzazione PRIMA di ogni dipendenza, flag/credenziali prima del
 * database, conteggi senza ID ne' token, retry delegato al deposito.
 * Le route reali sono provate con il client service_role finto.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { creaAdmin } = vi.hoisted(() => ({
  creaAdmin: vi.fn(() => { throw new Error("createAdminClient non deve essere chiamato"); }),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: creaAdmin }));

import { cronAutorizzato, gestisciCronCancellazioni, gestisciCronIngestione, TURNI_MAX_PER_CRON } from "./cron";
import type { DepositoIngestione, VocePresa } from "./ingestione/deposito-ingestione";
import { daily } from "./ingestione/prova-ingestione";
import { POLITICA_WORKER, ritardoTentativo } from "./ingestione/worker";

const SEGRETO = "cron-segreto-finto-193";
const ENV_ON = {
  CRON_SECRET: SEGRETO,
  GARMIN_DIRECT_ENABLED: "true",
  GARMIN_CLIENT_ID: "client-id-finto-193",
  GARMIN_CLIENT_SECRET: "client-secret-finto-NONREALE",
  GARMIN_TOKEN_ENC_KEY: Buffer.alloc(32, 5).toString("base64"),
};
const req = (auth?: string) =>
  new Request("https://www.fitmesh.fit/api/cron/x", { headers: auth ? { authorization: auth } : {} });

let log: string[] = [];
beforeEach(() => {
  log = [];
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("nessuna rete"); }));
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

function depositoFinto(code: VocePresa[][], applica?: DepositoIngestione["applica"]) {
  let i = 0;
  return {
    ricevi: vi.fn(),
    prendi: vi.fn(async () => ({ voci: code[i++] ?? [], esaurite: 0 })),
    applica: vi.fn(applica ?? (async () => ({ esito: "ok" as const, stato: "elaborata" as const, decisione: "nuovo", applicata: true }))),
    fallisci: vi.fn(async () => "ok" as const),
    pulisci: vi.fn(async () => ({ voci: 0, ricevute: 0 })),
  };
}

describe("autorizzazione dei cron", () => {
  it.each([
    ["nessun CRON_SECRET", {}, `Bearer ${SEGRETO}`],
    ["header assente", { CRON_SECRET: SEGRETO }, undefined],
    ["segreto sbagliato", { CRON_SECRET: SEGRETO }, "Bearer altro"],
    ["senza Bearer", { CRON_SECRET: SEGRETO }, SEGRETO],
    ["prefisso del segreto", { CRON_SECRET: SEGRETO }, `Bearer ${SEGRETO.slice(0, -1)}`],
  ])("%s: rifiutato", (_n, env, auth) => {
    expect(cronAutorizzato(req(auth), env)).toBe(false);
  });
  it("segreto giusto: autorizzato", () => {
    expect(cronAutorizzato(req(`Bearer ${SEGRETO}`), { CRON_SECRET: SEGRETO })).toBe(true);
  });
});

describe("cron ingestione", () => {
  it("non autorizzato: 401 e nessun deposito creato", async () => {
    const fabbrica = vi.fn();
    const r = await gestisciCronIngestione(req("Bearer no"), { env: ENV_ON, deposito: fabbrica });
    expect(r.status).toBe(401);
    expect(fabbrica).not.toHaveBeenCalled();
  });

  it.each([undefined, "false", "1"])("flag %s: 503 garmin_non_disponibile e nessun deposito", async (flag) => {
    const fabbrica = vi.fn();
    const r = await gestisciCronIngestione(req(`Bearer ${SEGRETO}`), {
      env: { ...ENV_ON, GARMIN_DIRECT_ENABLED: flag }, deposito: fabbrica,
    });
    expect(r.status).toBe(503);
    expect((await r.json()).error).toBe("garmin_non_disponibile");
    expect(fabbrica).not.toHaveBeenCalled();
  });

  it("turni finche' la coda si svuota, poi pulizia; conteggi senza ID", async () => {
    const voce = (id: number): VocePresa => ({ id, tipo: "dailies", corpo: daily("garmin-finto-utente-1"), tentativi: 1 });
    const dep = depositoFinto([[voce(1), voce(2)], [voce(3)], []]);
    const r = await gestisciCronIngestione(req(`Bearer ${SEGRETO}`), {
      env: ENV_ON, deposito: () => dep, uuid: () => "lease-finta",
    });
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j).toMatchObject({ turni: 3, prese: 3, applicate: 3, elaborate: 3, errori: 0 });
    expect(dep.pulisci).toHaveBeenCalledTimes(1);
    expect(log.join("\n")).not.toContain("garmin-finto-utente-1");
  });

  it("errore di elaborazione: la voce torna in coda con il ritardo del tentativo (retry nel database)", async () => {
    const dep = depositoFinto(
      [[{ id: 9, tipo: "dailies", corpo: daily("garmin-finto-utente-1"), tentativi: 3 }], []],
      async () => { throw new Error("guasto"); },
    );
    const r = await gestisciCronIngestione(req(`Bearer ${SEGRETO}`), { env: ENV_ON, deposito: () => dep });
    expect(r.status).toBe(200);
    expect((await r.json()).errori).toBe(1);
    expect(dep.fallisci).toHaveBeenCalledWith(9, expect.any(String), expect.any(Date), "errore_elaborazione",
      ritardoTentativo(3), POLITICA_WORKER.maxTentativi);
  });

  it("al massimo TURNI_MAX_PER_CRON turni per invocazione", async () => {
    const piena = Array.from({ length: 20 }, (_, i) => [{ id: i, tipo: "dailies" as const, corpo: daily("garmin-finto-utente-1"), tentativi: 1 }]);
    const dep = depositoFinto(piena);
    const r = await gestisciCronIngestione(req(`Bearer ${SEGRETO}`), { env: ENV_ON, deposito: () => dep });
    expect((await r.json()).turni).toBe(TURNI_MAX_PER_CRON);
  });

  it("fabbrica del deposito che fallisce (service role assente): 503 configurazione incompleta", async () => {
    const r = await gestisciCronIngestione(req(`Bearer ${SEGRETO}`), {
      env: ENV_ON, deposito: () => { throw new Error("SUPABASE_SERVICE_ROLE_KEY assente"); },
    });
    expect(r.status).toBe(503);
    expect((await r.json()).error).toBe("garmin_configurazione_incompleta");
    expect(log.join("\n")).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
  });
});

describe("cron cancellazioni", () => {
  it("non autorizzato: 401, nessun client", async () => {
    const fabbrica = vi.fn();
    const r = await gestisciCronCancellazioni(req(), { env: ENV_ON, creaAdmin: fabbrica });
    expect(r.status).toBe(401);
    expect(fabbrica).not.toHaveBeenCalled();
  });

  it("credenziali incomplete: 503 senza client ne' rete", async () => {
    const fabbrica = vi.fn();
    const r = await gestisciCronCancellazioni(req(`Bearer ${SEGRETO}`), {
      env: { CRON_SECRET: SEGRETO, GARMIN_CLIENT_ID: "x" }, creaAdmin: fabbrica,
    });
    expect(r.status).toBe(503);
    expect(fabbrica).not.toHaveBeenCalled();
  });

  it("a flag SPENTO con credenziali: gira lo stesso (le revoche non dipendono dal flag)", async () => {
    const rpc = vi.fn(async (fn: string) => {
      if (fn === "garmin_cancellazioni_da_revocare") return { data: { esito: "ok", utenti: [] }, error: null };
      throw new Error(`rpc inattesa ${fn}`);
    });
    const r = await gestisciCronCancellazioni(req(`Bearer ${SEGRETO}`), {
      env: { ...ENV_ON, GARMIN_DIRECT_ENABLED: undefined }, creaAdmin: () => ({ rpc }),
    });
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ confermata: 0, errori: 0 });
    expect(rpc).toHaveBeenCalledWith("garmin_cancellazioni_da_revocare", { p_limite: 50 });
  });

  it("errore del database: 500 con codice, nessun dettaglio", async () => {
    const rpc = vi.fn(async () => ({ data: null, error: { message: "dettaglio-db-segreto" } }));
    const r = await gestisciCronCancellazioni(req(`Bearer ${SEGRETO}`), { env: ENV_ON, creaAdmin: () => ({ rpc }) });
    expect(r.status).toBe(500);
    const testo = await r.text();
    expect(testo).not.toContain("dettaglio-db-segreto");
    expect(log.join("\n")).not.toContain("dettaglio-db-segreto");
  });
});

describe("route cron reali", () => {
  it("garmin-ingestione e garmin-cancellazioni: 401 senza segreto, client mai creato", async () => {
    vi.stubEnv("CRON_SECRET", SEGRETO);
    for (const carica of [
      () => import("../../app/api/cron/garmin-ingestione/route"),
      () => import("../../app/api/cron/garmin-cancellazioni/route"),
    ]) {
      const mod = await carica();
      const r = await mod.GET(req("Bearer sbagliato"));
      expect(r.status).toBe(401);
    }
    expect(creaAdmin).not.toHaveBeenCalled();
  });

  it("garmin-ingestione a flag spento con segreto giusto: 503, client mai creato", async () => {
    vi.stubEnv("CRON_SECRET", SEGRETO);
    const mod = await import("../../app/api/cron/garmin-ingestione/route");
    const r = await mod.GET(req(`Bearer ${SEGRETO}`));
    expect(r.status).toBe(503);
    expect(creaAdmin).not.toHaveBeenCalled();
  });
});

describe("aggancio in vercel.json (193, piano Pro)", () => {
  // Cadenza decisa nel runbook: ingestione ogni 10 minuti, cancellazioni una
  // volta al giorno PRIMA di gdpr_process_deletions. Vercel Cron chiama in GET
  // e manda da solo `Authorization: Bearer <CRON_SECRET>`.
  const ATTESI = [
    { path: "/api/cron/garmin-ingestione", schedule: "*/10 * * * *", modulo: "garmin-ingestione" },
    { path: "/api/cron/garmin-cancellazioni", schedule: "15 3 * * *", modulo: "garmin-cancellazioni" },
  ] as const;
  // Piano Pro con Fluid compute: tetto 800 s; si resta molto sotto.
  const TETTO_PRO_SECONDI = 800;

  it("i due cron Garmin sono registrati una volta sola, con la cadenza prevista", async () => {
    const { readFileSync } = await import("node:fs");
    const path = await import("node:path");
    const cfg = JSON.parse(readFileSync(path.resolve(__dirname, "../../vercel.json"), "utf8")) as {
      crons?: Array<{ path: string; schedule: string }>;
    };
    for (const a of ATTESI) {
      const voci = (cfg.crons ?? []).filter((c) => c.path === a.path);
      expect(voci, a.path).toHaveLength(1);
      expect(voci[0].schedule, a.path).toBe(a.schedule);
    }
  });

  it("le route rispondono solo in GET, con maxDuration entro il piano Pro, e senza Bearer danno 401", async () => {
    for (const a of ATTESI) {
      const mod = (await import(`../../app/api/cron/${a.modulo}/route`)) as Record<string, unknown>;
      expect(typeof mod.GET, a.modulo).toBe("function");
      for (const verbo of ["POST", "PUT", "PATCH", "DELETE"]) expect(mod[verbo], `${a.modulo} ${verbo}`).toBeUndefined();
      expect(typeof mod.maxDuration).toBe("number");
      expect(mod.maxDuration as number).toBeGreaterThan(0);
      expect(mod.maxDuration as number).toBeLessThanOrEqual(TETTO_PRO_SECONDI);
      vi.stubEnv("CRON_SECRET", SEGRETO);
      const r = await (mod.GET as (r: Request) => Promise<Response>)(req());
      expect(r.status, a.modulo).toBe(401);
      expect(creaAdmin).not.toHaveBeenCalled();
    }
  });
});
