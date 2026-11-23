/**
 * GARMIN-02: nucleo di ricezione (prima dell'ACK) e cancello pubblico.
 *
 * Il deposito qui e' finto: serve a provare ORDINE e CONFINI (verifica prima
 * del corpo, ACK solo dopo la persistenza, nessun ACK se la persistenza
 * fallisce). La persistenza vera e' provata in ingestione.pg.test.ts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DepositoIngestione, EsitoRicevi, VoceDaRicevere } from "./deposito-ingestione";
import { allenamento, consegnaDiProva, corpoPush, daily, SENTINELLE, VERIFICATORE_SOLO_TEST } from "./prova-ingestione";
import { dividiVoci, LIMITI_RICEZIONE, riceviNotifica } from "./ricezione";
import { NESSUN_VERIFICATORE, verificatoreDiProduzione, type VerificatoreMittente } from "./verificatore";

const U1 = "garmin-finto-utente-1";
const U2 = "garmin-finto-utente-2";
const ora = () => new Date("2026-10-27T10:00:00.000Z");

type Chiamata = { tipo: string; hash: string; dimensione: number; voci: VoceDaRicevere[]; scartate: Record<string, number> };

function depositoFinto(o: { ricevi?: () => Promise<EsitoRicevi> } = {}) {
  const chiamate: Chiamata[] = [];
  const dep = {
    ricevi: vi.fn(async (tipo, hash, dimensione, voci, scartate) => {
      chiamate.push({ tipo, hash, dimensione, voci, scartate });
      if (o.ricevi) return o.ricevi();
      return { esito: "accodata" as const, ricevutaId: 1, accodate: voci.length, scartate };
    }),
    prendi: vi.fn(), applica: vi.fn(), fallisci: vi.fn(), pulisci: vi.fn(),
  } as unknown as DepositoIngestione & { ricevi: ReturnType<typeof vi.fn> };
  return { dep, chiamate };
}

let log: string[] = [];
beforeEach(() => {
  log = [];
  for (const m of ["info", "log", "warn", "error"] as const) {
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => { log.push(a.map(String).join(" ")); });
  }
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("confine del verificatore", () => {
  it("in produzione c'e' solo NESSUN_VERIFICATORE, qualunque variabile d'ambiente", async () => {
    for (const [k, v] of Object.entries({
      GARMIN_DIRECT_ENABLED: "true", GARMIN_INGESTIONE_ENABLED: "true", GARMIN_WEBHOOK_SECRET: "segreto-finto",
      GARMIN_WEBHOOK_VERIFY: "false", GARMIN_PUSH_TRUST: "true", NODE_ENV: "development",
    })) vi.stubEnv(k, v);
    const v = verificatoreDiProduzione(null);
    expect(v).toBe(NESSUN_VERIFICATORE);
    expect(v.meccanismo).toBe("nessuno");
    expect(await v.verifica({ intestazioni: new Headers({ "garmin-client-id": "client-id-finto-garmin01" }), corpo: null }))
      .toEqual({ ok: false, motivo: "mittente_non_verificabile", dettaglio: "nessun_verificatore" });
    expect(Object.isFrozen(NESSUN_VERIFICATORE)).toBe(true);
  });

  it("NESSUN_VERIFICATORE: 503 senza leggere il corpo e senza creare il deposito", async () => {
    const creaDeposito = vi.fn(() => { throw new Error("non deve essere creato"); });
    const req = new Request("https://banco.locale.invalid/x", { method: "POST", body: JSON.stringify(corpoPush("dailies", [daily(U1)])) });
    const r = await riceviNotifica("dailies", req, { verificatore: NESSUN_VERIFICATORE, deposito: creaDeposito, ora });
    expect(r.status).toBe(503);
    expect(await r.json()).toMatchObject({ error: "ingestione_non_attiva", riprovabile: true });
    expect(req.bodyUsed).toBe(false);
    expect(creaDeposito).not.toHaveBeenCalled();
  });

  it("un verificatore che rifiuta un mittente non valido: 401, deposito mai creato", async () => {
    const rifiuta: VerificatoreMittente = { meccanismo: "solo_test", richiedeCorpo: true,
      verifica: async () => ({ ok: false, motivo: "mittente_non_valido" }) };
    const creaDeposito = vi.fn();
    const r = await riceviNotifica("dailies", new Request("https://banco.locale.invalid/x", { method: "POST", body: "{}" }),
      { verificatore: rifiuta, deposito: creaDeposito, ora });
    expect(r.status).toBe(401);
    expect(creaDeposito).not.toHaveBeenCalled();
  });
});

describe("cancello pubblico: le tre route restano a 503 anche con il collegamento abilitato", () => {
  it.each(["dailies", "sleeps", "activities"])("%s: 503, corpo non letto, nessuna chiamata", async (tipo) => {
    vi.stubEnv("GARMIN_DIRECT_ENABLED", "true");
    vi.stubEnv("GARMIN_CLIENT_ID", "client-id-finto-garmin01");
    vi.stubEnv("GARMIN_CLIENT_SECRET", "client-secret-finto-NONREALE");
    vi.stubEnv("GARMIN_TOKEN_ENC_KEY", Buffer.alloc(32, 7).toString("base64"));
    vi.stubEnv("GARMIN_INGESTIONE_ENABLED", "true");
    vi.stubEnv("GARMIN_WEBHOOK_SECRET", "segreto-finto");
    const fetchFinto = vi.fn(async () => { throw new Error("nessuna rete"); });
    vi.stubGlobal("fetch", fetchFinto);
    const moduli: Record<string, () => Promise<{ POST: (r?: Request) => Promise<Response> }>> = {
      dailies: () => import("../../../app/api/v1/garmin/webhook/dailies/route"),
      sleeps: () => import("../../../app/api/v1/garmin/webhook/sleeps/route"),
      activities: () => import("../../../app/api/v1/garmin/webhook/activities/route"),
    };
    const mod = await moduli[tipo]();
    const req = new Request(`https://www.fitmesh.fit/api/v1/garmin/webhook/${tipo}`, {
      method: "POST",
      headers: { "content-type": "application/json", "garmin-client-id": "client-id-finto-garmin01" },
      body: JSON.stringify(corpoPush(tipo as "dailies", [daily(U1)])),
    });
    const r: Response = await mod.POST(req);
    expect(r.status).toBe(503);
    expect((await r.json()).error).toBe("ingestione_non_attiva");
    expect(req.bodyUsed).toBe(false);
    expect(fetchFinto).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe("ricevuta prima dell'ACK (trasporto controllato)", () => {
  it("200 solo dopo che il deposito ha confermato", async () => {
    let conferma!: (e: EsitoRicevi) => void;
    const { dep } = depositoFinto({ ricevi: () => new Promise<EsitoRicevi>((ok) => { conferma = ok; }) });
    let risposta: Response | null = null;
    const p = consegnaDiProva("dailies", corpoPush("dailies", [daily(U1)]), { deposito: dep, ora })
      .then((r) => { risposta = r; return r; });
    await new Promise((ok) => setTimeout(ok, 20));
    expect(risposta).toBeNull();
    conferma({ esito: "accodata", ricevutaId: 7, accodate: 1, scartate: {} });
    const r = await p;
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ contractVersion: 1, esito: "accodata" });
  });

  it("persistenza fallita: 503 riprovabile, nessun ACK", async () => {
    const { dep } = depositoFinto({ ricevi: async () => { throw new Error("db giu'"); } });
    const r = await consegnaDiProva("dailies", corpoPush("dailies", [daily(U1)]), { deposito: dep, ora });
    expect(r.status).toBe(503);
    expect(await r.json()).toMatchObject({ error: "ricevuta_non_persistita", riprovabile: true });
  });

  it("divide per utente; voci senza userId, non oggetto o troppo grandi solo contate", async () => {
    const { dep, chiamate } = depositoFinto();
    const grande = daily(U2, { riempitivo: "x".repeat(LIMITI_RICEZIONE.voceMaxByte) });
    const r = await consegnaDiProva("dailies", corpoPush("dailies", [daily(U1), daily(U2), { steps: 1 }, 42, grande]),
      { deposito: dep, ora });
    expect(r.status).toBe(200);
    expect(chiamate).toHaveLength(1);
    expect(chiamate[0].voci.map((v) => v.garminUserId)).toEqual([U1, U2]);
    expect(chiamate[0].scartate).toEqual({ utente_assente: 1, voce_non_oggetto: 1, voce_troppo_grande: 1 });
    expect(chiamate[0].hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("corpo oltre il limite: 413 (sia dichiarato sia letto a flusso), deposito mai chiamato", async () => {
    const { dep } = depositoFinto();
    const enorme = "x".repeat(LIMITI_RICEZIONE.corpoMaxByte + 1);
    const r1 = await consegnaDiProva("dailies", null, { deposito: dep, ora }, { grezzo: enorme });
    expect(r1.status).toBe(413);
    const flusso = new ReadableStream<Uint8Array>({
      start(c) {
        for (let i = 0; i < 5; i += 1) c.enqueue(new Uint8Array(LIMITI_RICEZIONE.corpoMaxByte / 4));
        c.close();
      },
    });
    const req = new Request("https://banco.locale.invalid/x", { method: "POST", body: flusso, duplex: "half" } as RequestInit);
    const r2 = await riceviNotifica("dailies", req, { verificatore: VERIFICATORE_SOLO_TEST, deposito: () => dep, ora });
    expect(r2.status).toBe(413);
    expect(dep.ricevi).not.toHaveBeenCalled();
  });

  it("JSON malformato, UTF-8 non valido, lista sbagliata o chiavi in piu': 400, deposito mai chiamato", async () => {
    const { dep } = depositoFinto();
    for (const grezzo of ['{"dailies":[', '{"sleeps":[]}', '{"dailies":[],"altro":1}', '[]', '{"dailies":{}}']) {
      const r = await consegnaDiProva("dailies", null, { deposito: dep, ora }, { grezzo });
      expect(r.status, grezzo).toBe(400);
    }
    const req = new Request("https://banco.locale.invalid/x", { method: "POST", body: new Uint8Array([0x7b, 0xff, 0x7d]) });
    expect((await riceviNotifica("dailies", req, { verificatore: VERIFICATORE_SOLO_TEST, deposito: () => dep, ora })).status).toBe(400);
    expect(dividiVoci("dailies", { dailies: Array.from({ length: LIMITI_RICEZIONE.vociMax + 1 }, () => ({})) })).toBeNull();
    expect(dep.ricevi).not.toHaveBeenCalled();
  });

  it("log: solo codici e conteggi, mai ID Garmin, valori o nomi", async () => {
    const { dep } = depositoFinto();
    await consegnaDiProva("dailies", corpoPush("dailies", [daily(U1, { steps: SENTINELLE.passi })]), { deposito: dep, ora });
    await consegnaDiProva("activities", corpoPush("activities", [allenamento(U2)]), { deposito: dep, ora });
    await consegnaDiProva("dailies", null, { deposito: dep, ora }, { grezzo: `{"dailies":[{"userId":"${U1}"` });
    const tutto = log.join("\n");
    expect(log.length).toBeGreaterThan(0);
    for (const s of [U1, U2, String(SENTINELLE.passi), SENTINELLE.nomeAttivita, SENTINELLE.dispositivo, String(SENTINELLE.latitudine)]) {
      expect(tutto).not.toContain(s);
    }
  });
});

describe("log dell'esito del verificatore (193): leggibile in produzione, senza indirizzo", () => {
  const CLIENT = "client-id-finto-193";
  const IP_DENTRO = "198.233.176.200";
  const IP_FUORI = "8.8.8.8";
  const voce = (l: string) => JSON.parse(l) as Record<string, unknown>;
  const righe = (evento: string) => log.filter((l) => l.includes(`"garmin":"${evento}"`)).map(voce);

  it("mittente accettato: verifica_mittente esito ok con meccanismo e indice di rete, poi notifica_ricevuta", async () => {
    const { dep } = depositoFinto();
    const req = new Request("https://banco.locale.invalid/x", {
      method: "POST",
      headers: { "x-forwarded-for": IP_DENTRO, "x-vercel-forwarded-for": IP_DENTRO, "garmin-client-id": CLIENT },
      body: JSON.stringify(corpoPush("dailies", [daily(U1)])),
    });
    const r = await riceviNotifica("dailies", req, { verificatore: verificatoreDiProduzione(CLIENT), deposito: () => dep, ora });
    expect(r.status).toBe(200);
    expect(righe("verifica_mittente")).toEqual([
      { garmin: "verifica_mittente", tipo: "dailies", meccanismo: "rete_garmin_pubblicata", esito: "ok", rete_indice: 6,
        client_id_presente: true, client_id_uguale: true },
    ]);
    expect(righe("notifica_ricevuta")).toHaveLength(1);
    expect(righe("webhook_rifiutato")).toHaveLength(0);
    expect(log.join("\n")).not.toContain(IP_DENTRO);
    expect(log.join("\n")).not.toContain(CLIENT);
  });

  it.each([
    [{ "x-forwarded-for": IP_FUORI, "x-vercel-forwarded-for": IP_FUORI }, 401, "mittente_non_valido", "fuori_rete", false, false],
    [{ "x-forwarded-for": IP_DENTRO, "x-vercel-forwarded-for": IP_DENTRO, "garmin-client-id": "client-id-sbagliato" }, 401, "mittente_non_valido", "client_id_diverso", true, false],
    [{ "x-forwarded-for": IP_DENTRO, "x-vercel-forwarded-for": IP_DENTRO, "garmin-client-id": "" }, 401, "mittente_non_valido", "client_id_diverso", true, false],
    [{ "x-forwarded-for": IP_FUORI, "x-vercel-forwarded-for": IP_DENTRO, "garmin-client-id": CLIENT }, 401, "mittente_non_valido", "header_discordanti", true, true],
    [{ "x-vercel-forwarded-for": IP_DENTRO }, 503, "mittente_non_verificabile", "header_assente", false, false],
    [{ "x-forwarded-for": IP_DENTRO, "x-real-ip": IP_DENTRO }, 503, "mittente_non_verificabile", "header_vercel_assente", false, false],
  ] as const)("mittente rifiutato %j: %i, verifica_mittente rifiutato con dettaglio e diagnosi del client ID, webhook_rifiutato, nessun deposito",
    async (h, stato, motivo, dettaglio, presente, uguale) => {
      const creaDeposito = vi.fn();
      const req = new Request("https://banco.locale.invalid/x", { method: "POST", headers: h, body: "{\"prova\":[]}" });
      const r = await riceviNotifica("sleeps", req, { verificatore: verificatoreDiProduzione(CLIENT), deposito: creaDeposito, ora });
      expect(r.status).toBe(stato);
      expect(creaDeposito).not.toHaveBeenCalled();
      expect(req.bodyUsed).toBe(false);
      expect(righe("verifica_mittente")).toEqual([
        { garmin: "verifica_mittente", tipo: "sleeps", meccanismo: "rete_garmin_pubblicata", esito: "rifiutato", motivo, dettaglio,
          client_id_presente: presente, client_id_uguale: uguale },
      ]);
      expect(log.join("\n")).not.toContain(CLIENT);
      expect(righe("webhook_rifiutato")).toEqual([{ garmin: "webhook_rifiutato", tipo: "sleeps", motivo }]);
      expect(log.join("\n")).not.toContain(IP_DENTRO);
      expect(log.join("\n")).not.toContain(IP_FUORI);
      expect(log.join("\n")).not.toContain("client-id-sbagliato");
    });

  it("NESSUN_VERIFICATORE: verifica_mittente con meccanismo nessuno", async () => {
    const req = new Request("https://banco.locale.invalid/x", { method: "POST", body: "{}" });
    await riceviNotifica("activities", req, { verificatore: NESSUN_VERIFICATORE, deposito: vi.fn(), ora });
    expect(righe("verifica_mittente")).toEqual([
      { garmin: "verifica_mittente", tipo: "activities", meccanismo: "nessuno", esito: "rifiutato",
        motivo: "mittente_non_verificabile", dettaglio: "nessun_verificatore" },
    ]);
  });
});

describe("tipo nei log del nucleo: in minuscolo come in lib/garmin/webhook.ts (193)", () => {
  it("userPermissionsChange non diventa «redatto» nei log del nucleo", async () => {
    const req = new Request("https://banco.locale.invalid/x", { method: "POST", headers: { "x-forwarded-for": "8.8.8.8", "x-vercel-forwarded-for": "8.8.8.8" }, body: "{}" });
    await riceviNotifica("userPermissionsChange", req, { verificatore: verificatoreDiProduzione("client-id-finto-193"), deposito: vi.fn(), ora });
    const tipi = log.map((l) => (JSON.parse(l) as { tipo?: string }).tipo);
    expect(tipi).toEqual(["userpermissionschange", "userpermissionschange"]);
    expect(log.join("\n")).not.toContain("redatto");
  });
});
