/**
 * 193: cablaggio di produzione della ricezione Garmin.
 *
 * Il deposito SQL dell'ingestione e' cablato dietro quattro cancelli, tutti
 * prima del corpo: flag del collegamento, interruttore della ricezione,
 * credenziali, verificatore di rete Garmin (specifiche 2.1). Un mittente
 * rifiutato non fa creare il client service_role e non fa leggere il corpo,
 * per tutte e cinque le route pubbliche. Dalla rete Garmin la voce arriva a
 * garmin_ing_ricevi e solo dopo la conferma la risposta e' 200.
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

const TIPO_ROUTE: Record<keyof typeof ROUTE, string> = {
  dailies: "dailies", sleeps: "sleeps", activities: "activities",
  deregistrations: "deregistrations", "user-permissions": "userPermissionsChange",
};
const NOMI = Object.keys(ROUTE) as (keyof typeof ROUTE)[];

function richiesta(nome: keyof typeof ROUTE, intestazioni: Record<string, string> = {}) {
  const tipo = TIPO_ROUTE[nome];
  const voce = tipo === "dailies" ? daily(U1) : { userId: U1, summaryId: "garmin-finto-1" };
  return new Request(`https://www.fitmesh.fit/api/v1/garmin/webhook/${nome}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...intestazioni },
    body: JSON.stringify(tipo === "dailies" ? corpoPush("dailies", [daily(U1)]) : { [tipo]: [voce] }),
  });
}

function nessunaFuga() {
  const tutto = log.join("\n");
  expect(tutto).not.toContain(U1);
  expect(tutto).not.toContain(String(SENTINELLE.passi));
  expect(tutto).not.toContain("client-secret-finto");
}

describe("route pubbliche: cancelli prima del corpo", () => {
  it.each(NOMI)("%s a flag spento: 503 garmin_non_disponibile, nessun client", async (nome) => {
    const mod = await ROUTE[nome]();
    const req = richiesta(nome, { "x-forwarded-for": "204.77.162.10", "x-vercel-forwarded-for": "204.77.162.10" });
    const r = await mod.POST(req);
    expect(r.status).toBe(503);
    expect((await r.json()).error).toBe("garmin_non_disponibile");
    expect(req.bodyUsed).toBe(false);
    expect(creaAdmin).not.toHaveBeenCalled();
  });

  // 194 (3/12/2026 notte): a ricezione spenta si fermano i soli webhook dei dati salute; gli
  // eventi d'account restano attivi (webhook-ingestione-spenta.test.ts).
  it.each(NOMI.filter((n) => n !== "deregistrations" && n !== "user-permissions"))("%s col collegamento acceso ma ricezione spenta: 503 ingestione_non_attiva anche da rete Garmin", async (nome) => {
    abilita();
    const mod = await ROUTE[nome]();
    const req = richiesta(nome, { "x-forwarded-for": "204.77.162.10", "x-vercel-forwarded-for": "204.77.162.10" });
    const r = await mod.POST(req);
    expect(r.status).toBe(503);
    expect(await r.json()).toMatchObject({ error: "ingestione_non_attiva", riprovabile: true });
    expect(req.bodyUsed).toBe(false);
    expect(creaAdmin).not.toHaveBeenCalled();
    expect(fetchFinto).not.toHaveBeenCalled();
  });

  it.each(NOMI)("%s con ricezione accesa ma senza l'header di Vercel: 503, corpo non letto, client mai creato", async (nome) => {
    abilita(); vi.stubEnv("GARMIN_INGESTIONE_ENABLED", "true");
    const mod = await ROUTE[nome]();
    const req = richiesta(nome, { "x-forwarded-for": "204.77.162.10", "garmin-client-id": "client-id-finto-193" });
    const r = await mod.POST(req);
    expect(r.status).toBe(503);
    expect((await r.json()).error).toBe("ingestione_non_attiva");
    expect(req.bodyUsed).toBe(false);
    expect(creaAdmin).not.toHaveBeenCalled();
    nessunaFuga();
  });

  it.each(NOMI)("%s da una rete non Garmin: 401 mittente_non_valido, corpo non letto, client mai creato", async (nome) => {
    abilita(); vi.stubEnv("GARMIN_INGESTIONE_ENABLED", "true");
    const mod = await ROUTE[nome]();
    const req = richiesta(nome, { "x-forwarded-for": "8.8.8.8", "x-vercel-forwarded-for": "8.8.8.8" });
    const r = await mod.POST(req);
    expect(r.status).toBe(401);
    expect((await r.json()).error).toBe("mittente_non_valido");
    expect(req.bodyUsed).toBe(false);
    expect(creaAdmin).not.toHaveBeenCalled();
    nessunaFuga();
  });

  it.each(NOMI)("%s dalla rete Garmin con client ID diverso: 401, client mai creato", async (nome) => {
    abilita(); vi.stubEnv("GARMIN_INGESTIONE_ENABLED", "true");
    const mod = await ROUTE[nome]();
    const req = richiesta(nome, { "x-forwarded-for": "204.77.162.10", "x-vercel-forwarded-for": "204.77.162.10", "garmin-client-id": "altro-client" });
    const r = await mod.POST(req);
    expect(r.status).toBe(401);
    expect(req.bodyUsed).toBe(false);
    expect(creaAdmin).not.toHaveBeenCalled();
  });

  it.each(NOMI)("%s con x-vercel-forwarded-for falsificato sulla rete Garmin e x-forwarded-for esterno: 401, corpo non letto, client mai creato", async (nome) => {
    abilita(); vi.stubEnv("GARMIN_INGESTIONE_ENABLED", "true");
    const mod = await ROUTE[nome]();
    const req = richiesta(nome, { "x-forwarded-for": "8.8.8.8", "x-vercel-forwarded-for": "204.77.162.10", "garmin-client-id": "client-id-finto-193" });
    const r = await mod.POST(req);
    expect(r.status).toBe(401);
    expect((await r.json()).error).toBe("mittente_non_valido");
    expect(req.bodyUsed).toBe(false);
    expect(creaAdmin).not.toHaveBeenCalled();
    nessunaFuga();
  });

  it.each(NOMI)("%s con il solo x-vercel-forwarded-for sulla rete Garmin: 503, corpo non letto, client mai creato", async (nome) => {
    abilita(); vi.stubEnv("GARMIN_INGESTIONE_ENABLED", "true");
    const mod = await ROUTE[nome]();
    const req = richiesta(nome, { "x-vercel-forwarded-for": "204.77.162.10", "garmin-client-id": "client-id-finto-193" });
    const r = await mod.POST(req);
    expect(r.status).toBe(503);
    expect((await r.json()).error).toBe("ingestione_non_attiva");
    expect(req.bodyUsed).toBe(false);
    expect(creaAdmin).not.toHaveBeenCalled();
    nessunaFuga();
  });

  it.each(NOMI)("%s accesa, credenziali incomplete: 503 configurazione incompleta, nessun client", async (nome) => {
    vi.stubEnv("GARMIN_DIRECT_ENABLED", "true"); vi.stubEnv("GARMIN_INGESTIONE_ENABLED", "true");
    const mod = await ROUTE[nome]();
    const req = richiesta(nome, { "x-forwarded-for": "204.77.162.10", "x-vercel-forwarded-for": "204.77.162.10" });
    const r = await mod.POST(req);
    expect(r.status).toBe(503);
    expect((await r.json()).error).toBe("garmin_configurazione_incompleta");
    expect(req.bodyUsed).toBe(false);
    expect(creaAdmin).not.toHaveBeenCalled();
  });

  it.each(NOMI)("%s dalla rete Garmin: ricevuta durevole via garmin_ing_ricevi e poi 200", async (nome) => {
    abilita(); vi.stubEnv("GARMIN_INGESTIONE_ENABLED", "true");
    const rpc = vi.fn(async (_fn: string, a: Record<string, unknown>) => ({
      data: { esito: "accodata", ricevuta_id: 1, accodate: (a.p_voci as unknown[]).length, scartate: {} },
      error: null,
    }));
    creaAdmin.mockImplementationOnce(() => ({ rpc }) as never);
    const mod = await ROUTE[nome]();
    const req = richiesta(nome, { "x-forwarded-for": "198.233.176.40", "x-vercel-forwarded-for": "198.233.176.40", "garmin-client-id": "client-id-finto-193" });
    const r = await mod.POST(req);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ contractVersion: 1, esito: "accodata" });
    expect(creaAdmin).toHaveBeenCalledTimes(1);
    // 27/11/2026: dopo una deregistrazione SALVATA, la chiusura delle revoche
    // pendenti di quell'utente Garmin, sullo stesso client.
    expect(rpc).toHaveBeenCalledTimes(nome === "deregistrations" ? 2 : 1);
    const [fn, args] = rpc.mock.calls[0];
    expect(fn).toBe("garmin_ing_ricevi");
    expect(args).toMatchObject({ p_tipo: TIPO_ROUTE[nome], p_voci: [{ garmin_user_id: U1 }] });
    if (nome === "deregistrations") {
      expect(rpc.mock.calls[1][0]).toBe("garmin_revoche_deregistrate");
      expect(rpc.mock.calls[1][1]).toMatchObject({ p_garmin_ids: [U1] });
    }
    expect(fetchFinto).not.toHaveBeenCalled();
    nessunaFuga();
  });

  it("persistenza fallita dalla rete Garmin: 503 ricevuta_non_persistita (Garmin ritenta), nessun dettaglio", async () => {
    abilita(); vi.stubEnv("GARMIN_INGESTIONE_ENABLED", "true");
    const rpc = vi.fn(async () => ({ data: null, error: { message: "dettaglio-db-segreto" } }));
    creaAdmin.mockImplementationOnce(() => ({ rpc }) as never);
    const mod = await ROUTE.dailies();
    const r = await mod.POST(richiesta("dailies", { "x-forwarded-for": "204.77.162.10", "x-vercel-forwarded-for": "204.77.162.10" }));
    expect(r.status).toBe(503);
    expect((await r.json()).error).toBe("ricevuta_non_persistita");
    expect(log.join("\n")).not.toContain("dettaglio-db-segreto");
    nessunaFuga();
  });
});

describe("dipendenze di produzione del nucleo", () => {
  it("senza client ID il verificatore e' NESSUN_VERIFICATORE; con client ID quello di rete Garmin; la fabbrica non tocca il client", () => {
    const fabbrica = vi.fn(() => ({ rpc: vi.fn() }));
    expect(dipendenzeRicezioneProduzione(fabbrica, null).verificatore).toBe(NESSUN_VERIFICATORE);
    expect(dipendenzeRicezioneProduzione(fabbrica, "client-id-finto-193").verificatore.meccanismo).toBe("rete_garmin_pubblicata");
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
