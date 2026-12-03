/**
 * 194 (3/12/2026 notte, decisione 2 di Matteo): primo collaudo reale con i
 * webhook dei DATI SALUTE (riepiloghi giornalieri, sonno, attivita') spenti
 * nel portale Garmin E bloccati lato server prima della lettura del corpo.
 *
 * Con `GARMIN_INGESTIONE_ENABLED` diverso da "true" (e il collegamento acceso):
 *  - dailies, sleeps, activities: 503 `ingestione_non_attiva` senza toccare il
 *    corpo (nessun body, text, json, arrayBuffer, blob, formData, clone), senza
 *    client del database e senza rete;
 *  - deregistrations e user-permissions (eventi d'account, nessun dato salute:
 *    lib/garmin/ingestione/normalizza.ts `normalizzaVoce`) restano attivi: stessi
 *    cancelli di prima (verificatore della rete Garmin PRIMA del corpo), poi la
 *    ricevuta durevole; cosi' una revoca fatta in Garmin Connect arriva anche
 *    durante il collaudo.
 *
 * La richiesta «trappola» lancia un errore a ogni lettura del corpo e la
 * registra: la prova di controllo (ricezione accesa) mostra che la trappola
 * scatta davvero quando il codice il corpo lo legge.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { creaAdmin } = vi.hoisted(() => ({
  creaAdmin: vi.fn(() => { throw new Error("createAdminClient non deve essere chiamato"); }),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: creaAdmin }));

import { normalizzaVoce } from "./normalizza";
import { corpoPush, daily } from "./prova-ingestione";

const U1 = "garmin-finto-utente-1";
const RETE_GARMIN = { "x-forwarded-for": "204.77.162.10", "x-vercel-forwarded-for": "204.77.162.10", "garmin-client-id": "client-id-finto-194" };
const fetchFinto = vi.fn(async () => { throw new Error("nessuna rete"); });

/** Request che registra e rifiuta ogni lettura del corpo. */
class RichiestaTrappola extends Request {
  readonly letture: string[] = [];
  private scatta(come: string): never {
    this.letture.push(come);
    throw new Error(`corpo letto con ${come}`);
  }
  override get body(): Request["body"] { return this.scatta("body"); }
  override text(): Promise<string> { return this.scatta("text"); }
  override json(): Promise<unknown> { return this.scatta("json"); }
  override arrayBuffer(): Promise<ArrayBuffer> { return this.scatta("arrayBuffer"); }
  override blob(): Promise<Blob> { return this.scatta("blob"); }
  override formData(): Promise<FormData> { return this.scatta("formData"); }
  override clone(): Request { return this.scatta("clone"); }
}

const ROUTE = {
  dailies: () => import("../../../app/api/v1/garmin/webhook/dailies/route"),
  sleeps: () => import("../../../app/api/v1/garmin/webhook/sleeps/route"),
  activities: () => import("../../../app/api/v1/garmin/webhook/activities/route"),
  deregistrations: () => import("../../../app/api/v1/garmin/webhook/deregistrations/route"),
  "user-permissions": () => import("../../../app/api/v1/garmin/webhook/user-permissions/route"),
} as const;
type Nome = keyof typeof ROUTE;
const DATI_SALUTE: Nome[] = ["dailies", "sleeps", "activities"];
const EVENTI_ACCOUNT: Nome[] = ["deregistrations", "user-permissions"];
const TIPO: Record<Nome, string> = {
  dailies: "dailies", sleeps: "sleeps", activities: "activities",
  deregistrations: "deregistrations", "user-permissions": "userPermissionsChange",
};

function corpo(nome: Nome): string {
  if (nome === "dailies") return JSON.stringify(corpoPush("dailies", [daily(U1)]));
  if (nome === "user-permissions") {
    return JSON.stringify({ userPermissionsChange: [
      { userId: U1, summaryId: "garmin-finto-1", permissions: ["ACTIVITY_EXPORT"], changeTimeInSeconds: 1764720000 },
    ] });
  }
  return JSON.stringify({ [TIPO[nome]]: [{ userId: U1, summaryId: "garmin-finto-1" }] });
}

const trappola = (nome: Nome, intestazioni: Record<string, string> = RETE_GARMIN) =>
  new RichiestaTrappola(`https://www.fitmesh.fit/api/v1/garmin/webhook/${nome}`, {
    method: "POST", headers: { "content-type": "application/json", ...intestazioni }, body: corpo(nome),
  });
const vera = (nome: Nome, intestazioni: Record<string, string> = RETE_GARMIN) =>
  new Request(`https://www.fitmesh.fit/api/v1/garmin/webhook/${nome}`, {
    method: "POST", headers: { "content-type": "application/json", ...intestazioni }, body: corpo(nome),
  });

function collegamentoAcceso(ingestione?: string) {
  vi.stubEnv("GARMIN_DIRECT_ENABLED", "true");
  vi.stubEnv("GARMIN_CLIENT_ID", "client-id-finto-194");
  vi.stubEnv("GARMIN_CLIENT_SECRET", "client-secret-finto-NONREALE");
  vi.stubEnv("GARMIN_TOKEN_ENC_KEY", Buffer.alloc(32, 9).toString("base64"));
  if (ingestione !== undefined) vi.stubEnv("GARMIN_INGESTIONE_ENABLED", ingestione);
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchFinto);
  for (const m of ["info", "log", "warn", "error"] as const) vi.spyOn(console, m).mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  creaAdmin.mockReset();
  creaAdmin.mockImplementation(() => { throw new Error("createAdminClient non deve essere chiamato"); });
});

describe("webhook dei dati salute a ricezione spenta: 503 prima di leggere il corpo", () => {
  for (const nome of DATI_SALUTE) {
    it.each([undefined, "", "false", "TRUE", "1", " true"])(`${nome}, GARMIN_INGESTIONE_ENABLED=%s`, async (v) => {
      collegamentoAcceso(v);
      const req = trappola(nome);
      const r = await (await ROUTE[nome]()).POST(req);
      expect(r.status).toBe(503);
      expect(await r.json()).toEqual({ contractVersion: 1, error: "ingestione_non_attiva", riprovabile: true });
      expect(req.letture).toEqual([]);
      expect(creaAdmin).not.toHaveBeenCalled();
      expect(fetchFinto).not.toHaveBeenCalled();
    });
  }

  it("prova di controllo: a ricezione accesa la trappola scatta (il corpo si legge dopo il mittente)", async () => {
    collegamentoAcceso("true");
    creaAdmin.mockImplementation(() => ({ rpc: vi.fn() }) as never);
    const req = trappola("dailies");
    const r = await (await ROUTE.dailies()).POST(req);
    expect(req.letture).toContain("body");
    expect(r.status).toBe(400);
  });
});

describe("eventi d'account a ricezione spenta: restano attivi con gli stessi cancelli", () => {
  it.each(EVENTI_ACCOUNT)("%s da una rete non Garmin: 401, corpo non letto, nessun client", async (nome) => {
    collegamentoAcceso();
    const req = trappola(nome, { "x-forwarded-for": "8.8.8.8", "x-vercel-forwarded-for": "8.8.8.8" });
    const r = await (await ROUTE[nome]()).POST(req);
    expect(r.status).toBe(401);
    expect((await r.json()).error).toBe("mittente_non_valido");
    expect(req.letture).toEqual([]);
    expect(creaAdmin).not.toHaveBeenCalled();
  });

  it.each(EVENTI_ACCOUNT)("%s dalla rete Garmin: ricevuta durevole (garmin_ing_ricevi) e 200", async (nome) => {
    collegamentoAcceso();
    const rpc = vi.fn(async (fn: string, a: Record<string, unknown>) => ({
      data: fn === "garmin_ing_ricevi"
        ? { esito: "accodata", ricevuta_id: 1, accodate: (a.p_voci as unknown[]).length, scartate: {} }
        : 0,
      error: null,
    }));
    creaAdmin.mockImplementation(() => ({ rpc }) as never);
    const r = await (await ROUTE[nome]()).POST(vera(nome));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ contractVersion: 1, esito: "accodata" });
    expect(rpc.mock.calls[0][0]).toBe("garmin_ing_ricevi");
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_tipo: TIPO[nome], p_voci: [{ garmin_user_id: U1 }] });
    expect(fetchFinto).not.toHaveBeenCalled();
  });

  it("cosa ne fa il worker: deregistrazione = solo il genere; permessi = elenco dei permessi e istante, nessun valore di salute", () => {
    expect(normalizzaVoce("deregistrations", { userId: U1, qualsiasi: 72 })).toEqual({ esito: "ok", genere: "deregistrazione" });
    expect(normalizzaVoce("userPermissionsChange", {
      userId: U1, summaryId: "x", permissions: ["HEALTH_EXPORT", "ACTIVITY_EXPORT"], changeTimeInSeconds: 1764720000,
    })).toEqual({ esito: "ok", genere: "permessi", permessi: ["ACTIVITY_EXPORT", "HEALTH_EXPORT"], cambio_s: 1764720000 });
  });
});
