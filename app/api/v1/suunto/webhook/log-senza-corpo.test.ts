import crypto from "node:crypto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST as activity } from "./activity/route";
import { POST as recovery } from "./recovery/route";
import { POST as sleep } from "./sleep/route";
import { POST as workout } from "./workout/route";

/**
 * 3/12/2026: i webhook Suunto in produzione ricevono notifiche vere e, a
 * firma valida, scrivevano nei log di Vercel i primi 200 caratteri del corpo.
 * Il corpo puo' contenere dati sulla salute e identificativi: nei log non deve
 * finire nessuna sua parte, con firma valida o no. Resta solo l'esito e la
 * lunghezza in byte.
 */
const SEGRETO = "segreto-finto-webhook-suunto-NONREALE";
const SENTINELLA = "SENTINELLA-CORPO-SUUNTO-7c1e";
const corpo = JSON.stringify({
  username: `utente-${SENTINELLA}`,
  workoutKey: `w-${SENTINELLA}`,
  hr: { avg: 141, max: 178 },
});

const route = [
  ["activity", activity],
  ["recovery", recovery],
  ["sleep", sleep],
  ["workout", workout],
] as const;

function richiesta(nome: string, firmata: boolean): Request {
  const firma = crypto.createHmac("sha256", SEGRETO).update(corpo, "utf8").digest("hex");
  return new Request(`https://www.fitmesh.fit/api/v1/suunto/webhook/${nome}`, {
    method: "POST",
    headers: firmata ? { "x-suunto-signature": `sha256=${firma}` } : {},
    body: corpo,
  });
}

const metodi = ["log", "info", "warn", "error", "debug"] as const;
let spie: ReturnType<typeof vi.spyOn>[] = [];

function testoScrittoNeiLog(): string {
  return spie.flatMap((s) => s.mock.calls.flat().map((a) => String(a))).join("\n");
}

beforeEach(() => {
  vi.stubEnv("SUUNTO_WEBHOOK_SECRET", SEGRETO);
  spie = metodi.map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("webhook Suunto: nessuna parte del corpo nei log", () => {
  for (const [nome, POST] of route) {
    it(`${nome}, firma valida: 200 e log senza corpo`, async () => {
      const res = await POST(richiesta(nome, true));
      expect(res.status).toBe(200);
      const log = testoScrittoNeiLog();
      expect(log).not.toContain(SENTINELLA);
      expect(log).not.toContain(corpo.slice(0, 20));
      // L'esito resta osservabile: un rigo con la lunghezza, non il contenuto.
      expect(log).toContain(`[suunto/webhook/${nome}] verified`);
      expect(log).toContain(String(Buffer.byteLength(corpo, "utf8")));
    });

    it(`${nome}, firma assente: 200 e log senza corpo`, async () => {
      const res = await POST(richiesta(nome, false));
      expect(res.status).toBe(200);
      expect(testoScrittoNeiLog()).not.toContain(SENTINELLA);
    });

    it(`${nome}, segreto non configurato: 200 e log senza corpo`, async () => {
      vi.stubEnv("SUUNTO_WEBHOOK_SECRET", "");
      const res = await POST(richiesta(nome, true));
      expect(res.status).toBe(200);
      expect(testoScrittoNeiLog()).not.toContain(SENTINELLA);
    });
  }
});
