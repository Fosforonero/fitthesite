/** Porta d'ingresso delle notifiche: cosa entra, cosa esce, cosa finisce nei log. */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { contraffatto, firmato, firmatoSenzaRete, notifica, rinnovo, transazione } from "@/test/apple-finta";

const mocks = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@apple/app-store-server-library", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@apple/app-store-server-library")>();
  const { creaVerificatoreFinto } = await import("@/test/apple-finta");
  return { ...actual, SignedDataVerifier: creaVerificatoreFinto(actual) };
});
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc: mocks.rpc }) }));

import { POST } from "./route";

const log: string[] = [];
beforeEach(() => {
  mocks.rpc.mockReset();
  mocks.rpc.mockResolvedValue({ data: { outcome: "non_rivendicato" }, error: null });
  log.length = 0;
  for (const m of ["info", "warn", "error", "log"] as const) {
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void log.push(a.map(String).join(" ")));
  }
});

const manda = (body: BodyInit | null) =>
  POST(new Request("https://www.fitmesh.fit/api/v1/billing/notifications/apple", { method: "POST", body }));
const mandaFirmata = (signedPayload: unknown) => manda(JSON.stringify({ signedPayload }));

describe("cosa non entra", () => {
  it.each([
    ["corpo vuoto", null],
    ["non JSON", "ciao"],
    ["JSON null", "null"],
    ["senza signedPayload", "{}"],
    ["signedPayload non testo", '{"signedPayload":1}'],
    ["non e' un JWS", '{"signedPayload":"a.b"}'],
  ])("%s: 400, database intatto", async (_n, body) => {
    expect((await manda(body)).status).toBe(400);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("corpo oltre il limite: 413, anche se la lunghezza non e' dichiarata", async () => {
    expect((await manda("x".repeat(256 * 1024 + 1))).status).toBe(413);
    let inviati = 0;
    const flusso = new ReadableStream<Uint8Array>({
      pull(c) {
        inviati++;
        c.enqueue(new Uint8Array(64 * 1024));
      },
    });
    const req = new Request("https://www.fitmesh.fit/x", { method: "POST", body: flusso, duplex: "half" } as RequestInit);
    expect((await POST(req)).status).toBe(413);
    expect(inviati).toBeLessThan(10); // si ferma, non legge all'infinito
  });

  it("firma falsa, fuori o dentro: 400", async () => {
    const dati = { bundleId: "com.fitmeshsync.app", environment: "Production", appAppleId: 6779751708 };
    expect((await mandaFirmata(contraffatto({ notificationType: "TEST", data: dati }))).status).toBe(400);
    const annidata = notifica({ tipo: "DID_RENEW", dati: { signedTransactionInfo: contraffatto(transazione()) } });
    expect((await mandaFirmata(annidata)).status).toBe(400);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("altra app, altro app id, transazione di un altro ambiente: 400", async () => {
    for (const dati of [
      { bundleId: "altra.app" },
      { appAppleId: 1 },
      { signedTransactionInfo: firmato(transazione({ environment: "Sandbox" })) },
    ]) {
      expect((await mandaFirmata(notifica({ tipo: "DID_RENEW", dati }))).status).toBe(400);
    }
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});

describe("cosa risponde ad Apple", () => {
  it("TEST in produzione e in Sandbox: 200 senza toccare il database", async () => {
    for (const environment of ["Production", "Sandbox"] as const) {
      expect((await mandaFirmata(notifica({ tipo: "TEST", environment }))).status).toBe(200);
    }
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("altro prodotto, tipo incrociato, nessuna transazione: 200 senza scrivere", async () => {
    for (const tx of [
      transazione({ productId: "altro" }),
      transazione({ type: "Non-Consumable" }),
      transazione({ productId: "fitmesh_pro_lifetime" }),
      undefined,
    ]) {
      expect((await mandaFirmata(notifica({ tipo: "DID_RENEW", tx }))).status).toBe(200);
    }
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("rete assente o database fermo: 503, Apple ripete", async () => {
    expect((await mandaFirmata(firmatoSenzaRete({ data: {} }))).status).toBe(503);
    const buona = notifica({ tipo: "DID_RENEW", tx: transazione(), rinnovo: rinnovo() });
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "57014" } });
    expect((await mandaFirmata(buona)).status).toBe(503);
    mocks.rpc.mockRejectedValue(new Error("rete"));
    expect((await mandaFirmata(buona)).status).toBe(503);
  });

  it("rinnovo di un'altra catena: ignorato, la transazione vale lo stesso", async () => {
    await mandaFirmata(notifica({ tipo: "DID_RENEW", tx: transazione(), rinnovo: rinnovo({ originalTransactionId: "2" }) }));
    expect(mocks.rpc).toHaveBeenCalledWith(
      "record_apple_subscription_evidence",
      expect.objectContaining({ p_auto_renewing: null, p_owner_user_id: null, p_app_account_token: null }),
    );
  });

  it("lifetime rimborsato e non rivendicato: la revoca resta in attesa", async () => {
    mocks.rpc.mockImplementation(async (fn: string) =>
      fn === "apple_purchase_owner"
        ? { data: null, error: null }
        : { data: { outcome: "unknown_purchase", pendingRegistrata: true }, error: null },
    );
    const tx = transazione({ productId: "fitmesh_pro_lifetime", type: "Non-Consumable", revocationDate: Date.now() });
    expect((await mandaFirmata(notifica({ tipo: "REFUND", tx }))).status).toBe(200);
    expect(mocks.rpc.mock.calls.map((c) => c[0])).toEqual(["apple_purchase_owner", "record_store_purchase_revocation"]);
  });
});

it("nei log e nella risposta: niente payload, transazioni, account", async () => {
  const token = "4a1c7f9e-4b7a-4c3d-9f21-8b6d5e2a1c40";
  const tx = transazione({ transactionId: "900000000000777", originalTransactionId: "900000000000777", appAccountToken: token });
  const payload = notifica({ tipo: "DID_RENEW", tx });
  const testi: string[] = [];
  testi.push(await (await mandaFirmata(payload)).text());
  mocks.rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: `chiave 900000000000777 ${token}` } });
  testi.push(await (await mandaFirmata(payload)).text());
  mocks.rpc.mockRejectedValue(new Error(payload));
  testi.push(await (await mandaFirmata(payload)).text());
  expect(log.length).toBeGreaterThanOrEqual(3);
  const tutto = [...log, ...testi].join("\n");
  for (const vietato of ["900000000000777", token, payload.slice(0, 40), "eyJ"]) {
    expect(tutto).not.toContain(vietato);
  }
});
