/**
 * GARMIN-02: orchestrazione del turno con un deposito finto (lease persa,
 * errori, rinvii). Lease vere, concorrenza e riavvio sono provati su Postgres
 * isolato in ingestione.pg.test.ts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DepositoIngestione, VocePresa } from "./deposito-ingestione";
import { daily } from "./prova-ingestione";
import { eseguiTurno, POLITICA_WORKER, ritardoTentativo } from "./worker";

const ora = () => new Date("2026-10-27T10:00:00.000Z");

function finto(voci: VocePresa[], applica: DepositoIngestione["applica"]) {
  return {
    ricevi: vi.fn(),
    prendi: vi.fn(async () => ({ voci, esaurite: 0 })),
    applica: vi.fn(applica),
    fallisci: vi.fn(async () => "ok" as const),
    pulisci: vi.fn(),
  } satisfies Record<keyof DepositoIngestione, unknown>;
}

beforeEach(() => { vi.spyOn(console, "info").mockImplementation(() => {}); });
afterEach(() => { vi.restoreAllMocks(); });

describe("turno del worker", () => {
  it("una lease per turno; ogni voce normalizzata e applicata con quella lease", async () => {
    const voci: VocePresa[] = [
      { id: 1, tipo: "dailies", corpo: daily("garmin-finto-utente-1"), tentativi: 1 },
      { id: 2, tipo: "dailies", corpo: { userId: "garmin-finto-utente-1" }, tentativi: 1 },
    ];
    const d = finto(voci, async (_id, _l, _o, norm) => norm.esito === "ok"
      ? { esito: "ok", stato: "elaborata", decisione: "nuovo", applicata: true }
      : { esito: "ok", stato: "scartata", decisione: norm.motivo, applicata: false });
    const conti = await eseguiTurno({ deposito: d, ora, uuid: () => "lease-unica" });
    expect(d.prendi).toHaveBeenCalledWith("lease-unica", ora(), POLITICA_WORKER.leaseS, POLITICA_WORKER.limite, POLITICA_WORKER.maxTentativi);
    expect(d.applica.mock.calls.map((c) => [c[0], c[1]])).toEqual([[1, "lease-unica"], [2, "lease-unica"]]);
    expect(d.applica.mock.calls[1][3]).toEqual({ esito: "rifiutata", motivo: "data_fonte_assente" });
    expect(conti).toMatchObject({ prese: 2, applicate: 1, elaborate: 1, scartate: 1, decisioni: { nuovo: 1, data_fonte_assente: 1 } });
  });

  it("lease persa: contata, nessun nuovo tentativo forzato", async () => {
    const d = finto([{ id: 1, tipo: "dailies", corpo: daily("garmin-finto-utente-1"), tentativi: 1 }],
      async () => ({ esito: "lease_persa" }));
    const conti = await eseguiTurno({ deposito: d, ora, uuid: () => "l" });
    expect(conti.lease_perse).toBe(1);
    expect(d.fallisci).not.toHaveBeenCalled();
  });

  it("errore durante l'applicazione: nuovo tentativo con attesa crescente; se anche quello fallisce, decide la lease", async () => {
    const d = finto([{ id: 9, tipo: "dailies", corpo: daily("garmin-finto-utente-1"), tentativi: 3 }],
      async () => { throw new Error("db"); });
    const conti = await eseguiTurno({ deposito: d, ora, uuid: () => "l" });
    expect(conti.errori).toBe(1);
    expect(d.fallisci).toHaveBeenCalledWith(9, "l", ora(), "errore_elaborazione", 300, POLITICA_WORKER.maxTentativi);
    d.fallisci.mockRejectedValueOnce(new Error("db ancora giu'"));
    await expect(eseguiTurno({ deposito: d, ora, uuid: () => "l" })).resolves.toMatchObject({ errori: 1 });
  });

  it("attese: 30 s al primo tentativo, 4 h oltre l'ottavo", () => {
    expect(ritardoTentativo(0)).toBe(30);
    expect(ritardoTentativo(1)).toBe(30);
    expect(ritardoTentativo(8)).toBe(14_400);
    expect(ritardoTentativo(50)).toBe(14_400);
  });
});
