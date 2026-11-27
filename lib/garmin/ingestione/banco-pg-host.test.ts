/**
 * 27/11/2026 (revisione M2): la suite PG di Garmin sull'host scrive come
 * `postgres`. Deve accettare SOLO il PostgreSQL usa-e-getta creato da
 * supabase/tests/garmin/prova-ingestione-pg-host.sh: socket in /tmp/garsock.*,
 * porta nell'intervallo dello script, database dedicato e una marca casuale
 * scritta dallo script nel commento del database. Mai un socket qualunque.
 *
 * Nessun database qui: si prova la guardia (dichiarazione + identita').
 */
import { describe, expect, it, vi } from "vitest";

import { bancoHostDichiarato, DB_BANCO_HOST, verificaIdentitaBancoHost } from "./banco-pg-host";

const MARCA = "0123456789abcdef0123456789abcdef";
const BUONO = {
  GARMIN02_PG_HOST_SOCKET: "/tmp/garsock.Ab12Cd",
  GARMIN02_PG_HOST_PORT: "55123",
  GARMIN02_PG_HOST_DB: DB_BANCO_HOST,
  GARMIN02_PG_HOST_MARCA: MARCA,
};

describe("dichiarazione del banco PG dell'host", () => {
  it("le variabili dello script: banco dichiarato", () => {
    expect(bancoHostDichiarato(BUONO)).toEqual({ socket: "/tmp/garsock.Ab12Cd", porta: "55123", db: DB_BANCO_HOST, marca: MARCA });
  });

  it.each([
    ["nessuna variabile", {}],
    ["socket generico /tmp", { ...BUONO, GARMIN02_PG_HOST_SOCKET: "/tmp" }],
    ["socket di sistema", { ...BUONO, GARMIN02_PG_HOST_SOCKET: "/var/run/postgresql" }],
    ["socket di Homebrew", { ...BUONO, GARMIN02_PG_HOST_SOCKET: "/opt/homebrew/var/run/postgresql" }],
    ["prefisso giusto ma percorso annidato", { ...BUONO, GARMIN02_PG_HOST_SOCKET: "/tmp/garsock.Ab12Cd/../x" }],
    ["prefisso giusto con suffisso diverso", { ...BUONO, GARMIN02_PG_HOST_SOCKET: "/tmp/garsock.prod" }],
    ["porta standard 5432", { ...BUONO, GARMIN02_PG_HOST_PORT: "5432" }],
    ["porta Supabase locale 54322", { ...BUONO, GARMIN02_PG_HOST_PORT: "54322" }],
    ["porta fuori intervallo 55900", { ...BUONO, GARMIN02_PG_HOST_PORT: "55900" }],
    ["database postgres", { ...BUONO, GARMIN02_PG_HOST_DB: "postgres" }],
    ["database assente", { ...BUONO, GARMIN02_PG_HOST_DB: undefined }],
    ["marca assente", { ...BUONO, GARMIN02_PG_HOST_MARCA: undefined }],
    ["marca corta", { ...BUONO, GARMIN02_PG_HOST_MARCA: "abc" }],
  ])("%s: rifiutato (la suite resta spenta)", (_n, env) => {
    expect(bancoHostDichiarato(env as Record<string, string | undefined>)).toBeNull();
  });
});

describe("identita' del server raggiunto (prima di ogni scrittura)", () => {
  const banco = bancoHostDichiarato(BUONO)!;
  const server = (o: Record<string, unknown> = {}) => vi.fn(async () => JSON.stringify({
    db: DB_BANCO_HOST, commento: `prova-ingestione-pg-host.sh ${MARCA}`,
    dati: "/var/folders/xy/T/garmin-pg.Qw12Er/dati", socket: "/tmp/garsock.Ab12Cd", listen: "", ...o,
  }));

  it("il cluster creato dallo script: accettato", async () => {
    const q = server();
    await expect(verificaIdentitaBancoHost(banco, q)).resolves.toBeUndefined();
    expect(q).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["marca diversa (altro cluster, stesse variabili)", { commento: `prova-ingestione-pg-host.sh ${"f".repeat(32)}` }],
    ["nessun commento", { commento: null }],
    ["database diverso", { db: "postgres" }],
    ["cartella dati non usa-e-getta", { dati: "/opt/homebrew/var/postgresql@17" }],
    ["socket diverso da quello dichiarato", { socket: "/tmp" }],
    ["in ascolto su TCP", { listen: "localhost" }],
  ])("%s: la suite si rifiuta", async (_n, o) => {
    await expect(verificaIdentitaBancoHost(banco, server(o))).rejects.toThrow(/banco PG non riconosciuto/);
  });
});
