import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST as activities } from "./activities/route";
import { POST as dailies } from "./dailies/route";
import { POST as sleeps } from "./sleeps/route";

/**
 * 10/12/2026, correzione di produzione separata dalla 194.
 *
 * I tre stub dei dati Garmin (dailies, sleeps, activities) leggevano il corpo
 * e, con GARMIN_WEBHOOK_SECRET impostato e una credenziale valida, ne
 * scrivevano i primi 200 caratteri nei log di Vercel. Il corpo puo' contenere
 * dati sulla salute e identificativi dell'utente Garmin.
 *
 * Ora i tre percorsi sono chiusi: 404 subito, senza leggere il corpo, senza
 * log, con o senza segreto e credenziale. E' lo stesso esito della Fase 1
 * (194/garmin-fase1-senza-dati), dove questi dati non passano da Vercel.
 */
const SEGRETO = "segreto-finto-webhook-garmin-NONREALE";
const SENTINELLA = "SENTINELLA-CORPO-GARMIN-4b9d";
const corpo = JSON.stringify({
  dailies: [{ userId: `utente-${SENTINELLA}`, steps: 8123, restingHeartRateInBeatsPerMinute: 52 }],
});

const route = [
  ["dailies", dailies],
  ["sleeps", sleeps],
  ["activities", activities],
] as const;

type Prova = { req: Request; corpoLetto: () => boolean };

/**
 * Richiesta con un corpo a flusso che registra se qualcuno lo tira: req.text(),
 * req.json(), req.arrayBuffer() e la lettura di req.body passano tutti da pull().
 */
function richiesta(nome: string, credenziale: "header" | "query" | "nessuna"): Prova {
  let letto = false;
  const flusso = new ReadableStream<Uint8Array>({
    pull(controller) {
      letto = true;
      controller.enqueue(new TextEncoder().encode(corpo));
      controller.close();
    },
  }, { highWaterMark: 0 }); // 0: niente lettura anticipata, pull() solo se qualcuno legge.
  const url = new URL(`https://www.fitmesh.fit/api/v1/garmin/webhook/${nome}`);
  if (credenziale === "query") url.searchParams.set("s", SEGRETO);
  const req = new Request(url, {
    method: "POST",
    headers: credenziale === "header" ? { "x-fm-webhook-secret": SEGRETO } : {},
    body: flusso,
    // @ts-expect-error -- richiesto da undici per i corpi a flusso, non nei tipi DOM.
    duplex: "half",
  });
  return { req, corpoLetto: () => letto || req.bodyUsed };
}

const metodi = ["log", "info", "warn", "error", "debug"] as const;
let spie: ReturnType<typeof vi.spyOn>[] = [];
// Solo le chiamate registrate: le firme di write() non entrano nel tipo generico delle spie.
let scritture: { mock: { calls: unknown[][] } }[] = [];

function chiamateAiLog(): unknown[][] {
  return [...spie, ...scritture].flatMap((s) => s.mock.calls);
}

beforeEach(() => {
  vi.stubEnv("GARMIN_WEBHOOK_SECRET", SEGRETO);
  spie = metodi.map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
  // Anche i canali che non passano da console: nei log di Vercel finiscono pure loro.
  scritture = [process.stdout, process.stderr].map((c) =>
    vi.spyOn(c, "write").mockImplementation(() => true),
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("webhook dati Garmin chiusi in produzione", () => {
  for (const [nome, POST] of route) {
    for (const credenziale of ["header", "query", "nessuna"] as const) {
      it(`${nome}, credenziale ${credenziale}: 404, corpo non letto, nessun log`, async () => {
        const { req, corpoLetto } = richiesta(nome, credenziale);
        const res = await (POST as (r: Request) => Promise<Response> | Response)(req);
        expect(res.status).toBe(404);
        expect(res.headers.get("cache-control")).toBe("no-store");
        expect(await res.text()).toBe("");
        expect(corpoLetto()).toBe(false);
        expect(chiamateAiLog()).toEqual([]);
      });
    }

    it(`${nome}, segreto non configurato: 404, corpo non letto, nessun log`, async () => {
      vi.stubEnv("GARMIN_WEBHOOK_SECRET", "");
      const { req, corpoLetto } = richiesta(nome, "header");
      const res = await (POST as (r: Request) => Promise<Response> | Response)(req);
      expect(res.status).toBe(404);
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(await res.text()).toBe("");
      expect(corpoLetto()).toBe(false);
      expect(chiamateAiLog()).toEqual([]);
    });

    it(`${nome}: il gestore non riceve la richiesta (nessun parametro)`, () => {
      // Con zero parametri il corpo non e' raggiungibile dal codice della route.
      expect(POST.length).toBe(0);
    });
  }
});
