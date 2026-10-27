/**
 * GARMIN-01: prove unitarie di configurazione, PKCE, cifratura, margine, log.
 */
import crypto from "node:crypto";

import { afterEach, describe, expect, it, vi } from "vitest";

import { margineRinnovoS, readGarminConfig } from "./config";
import { accountRef, challengeS256, cifra, decifra, generaVerifier, RE_VERIFIER } from "./cripto";
import { sanifica } from "./registro";
import { derivaConnessione } from "./servizio";

const chiave = Buffer.alloc(32, 3);
const env = {
  GARMIN_DIRECT_ENABLED: "true", GARMIN_CLIENT_ID: "client-id-finto", GARMIN_CLIENT_SECRET: "secret-finto",
  GARMIN_TOKEN_ENC_KEY: chiave.toString("base64"),
};

describe("configurazione", () => {
  it("il flag vale solo se esattamente 'true'", () => {
    for (const v of [undefined, "", "TRUE", "1", "yes", " true "]) {
      expect(readGarminConfig({ ...env, GARMIN_DIRECT_ENABLED: v }).enabled).toBe(false);
    }
    expect(readGarminConfig(env)).toMatchObject({ enabled: true, completa: true, tokenAuthMethod: "body" });
  });
  it("chiave assente, corta o metodo sconosciuto: configurazione incompleta", () => {
    expect(readGarminConfig({ ...env, GARMIN_TOKEN_ENC_KEY: undefined })).toEqual({ enabled: true, completa: false });
    expect(readGarminConfig({ ...env, GARMIN_TOKEN_ENC_KEY: Buffer.alloc(16).toString("base64") }))
      .toEqual({ enabled: true, completa: false });
    expect(readGarminConfig({ ...env, GARMIN_TOKEN_AUTH_METHOD: "entrambi" })).toEqual({ enabled: true, completa: false });
    expect(readGarminConfig({ ...env, GARMIN_TOKEN_AUTH_METHOD: "basic" })).toMatchObject({ tokenAuthMethod: "basic" });
  });
});

describe("PKCE S256", () => {
  it("verifier di 43 caratteri nell'alfabeto ammesso, challenge = base64url(sha256)", () => {
    const v = generaVerifier();
    expect(v).toMatch(RE_VERIFIER);
    expect(v).toHaveLength(43);
    expect(challengeS256(v)).toBe(crypto.createHash("sha256").update(v).digest("base64url"));
    // vettore RFC 7636 appendice B
    expect(challengeS256("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });
  it("verifier fuori specifica: rifiutato", () => {
    for (const v of ["", "a".repeat(42), "a".repeat(129), "a".repeat(42) + "+"]) {
      expect(() => challengeS256(v)).toThrow();
    }
  });
});

describe("cifratura a riposo", () => {
  it("andata e ritorno; un cifrato spostato a un altro utente o scopo non si decifra", () => {
    const c = cifra(chiave, "k1", "access", "utente-a", "access-finto-123");
    expect(c).not.toContain("access-finto-123");
    expect(decifra(chiave, "k1", "access", "utente-a", c)).toBe("access-finto-123");
    expect(() => decifra(chiave, "k1", "access", "utente-b", c)).toThrow();
    expect(() => decifra(chiave, "k1", "refresh", "utente-a", c)).toThrow();
    expect(() => decifra(chiave, "k2", "access", "utente-a", c)).toThrow();
    expect(() => decifra(Buffer.alloc(32, 4), "k1", "access", "utente-a", c)).toThrow();
  });
  it("accountRef: 16 esadecimali, stabile, non contiene l'ID", () => {
    const r = accountRef(chiave, "garmin-finto-1");
    expect(r).toMatch(/^[0-9a-f]{16}$/);
    expect(accountRef(chiave, "garmin-finto-1")).toBe(r);
    expect(accountRef(chiave, "garmin-finto-2")).not.toBe(r);
  });
});

describe("margine di rinnovo (politica esplicita)", () => {
  it("600 s per durate >= 1200 s, altrimenti meta' durata", () => {
    expect(margineRinnovoS(86400)).toBe(600);
    expect(margineRinnovoS(1200)).toBe(600);
    expect(margineRinnovoS(1199)).toBe(599);
    expect(margineRinnovoS(900)).toBe(450);
    expect(margineRinnovoS(1)).toBe(0);
  });
});

describe("log sanificati", () => {
  afterEach(() => vi.restoreAllMocks());
  it("solo codici minuscoli; il resto diventa 'redatto'", () => {
    expect(sanifica({ esito: "confermata", n: 3, ok: true, token: "access-finto-123", URL: "x" }))
      .toEqual({ esito: "confermata", n: 3, ok: true, token: "redatto" });
  });
});

describe("stato derivato", () => {
  const ora = new Date("2026-10-27T10:00:00Z");
  const riga = {
    stato: "attiva" as const, generazione: 1, accountRef: "0123456789abcdef", permessi: ["HEALTH_EXPORT"],
    permessiVerificatiIl: ora, collegataIl: ora, scollegamentoIniziatoIl: null, primoDatoIl: null,
    ultimoDatoIl: null, ultimoErrore: "testo libero non dell'enum",
  };
  it("scollegamento in corso da oltre 60 s e' riportato come incerto; errore fuori enum non esce", () => {
    expect(derivaConnessione({ ...riga, stato: "scollegamento_in_corso", scollegamentoIniziatoIl: new Date(ora.getTime() - 61_000) }, null, ora).stato)
      .toBe("scollegamento_incerto");
    expect(derivaConnessione({ ...riga, stato: "scollegamento_in_corso", scollegamentoIniziatoIl: new Date(ora.getTime() - 5_000) }, null, ora).stato)
      .toBe("scollegamento_in_corso");
    expect(derivaConnessione(riga, null, ora).ultimoErrore).toBeNull();
    expect(derivaConnessione(null, new Date(ora.getTime() + 1000), ora).stato).toBe("in_corso");
  });
});
