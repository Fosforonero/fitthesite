import { describe, expect, it } from "vitest";

import {
  accountRef,
  chiaveDaBase64,
  cifra,
  CustodiaError,
  decifra,
  hashOpaco,
  idChiave,
  nuovoMemberId,
  nuovoTokenOpaco,
} from "./custodia";

const chiave = Buffer.alloc(32, 3);
const chiavePrecedente = Buffer.alloc(32, 8);

describe("custodia a riposo", () => {
  it("cifra e decifra con lo stesso AAD; formato v1.<kid>.<iv>.<tag>.<ct> e nessun chiaro nel blob", () => {
    const blob = cifra(chiave, "segreto-sintetico", "utente|polar-token");
    expect(blob).not.toContain("segreto-sintetico");
    expect(blob.startsWith(`v1.${idChiave(chiave)}.`)).toBe(true);
    expect(blob.split(".")).toHaveLength(5);
    expect(decifra(chiave, blob, "utente|polar-token")).toBe("segreto-sintetico");
  });

  it("due cifrature dello stesso chiaro sono diverse (IV casuale)", () => {
    expect(cifra(chiave, "x", "a")).not.toBe(cifra(chiave, "x", "a"));
  });

  it("AAD diverso (altro proprietario o altro scopo): non si apre", () => {
    const blob = cifra(chiave, "x", "A|polar-token");
    expect(() => decifra(chiave, blob, "B|polar-token")).toThrow(CustodiaError);
    expect(() => decifra(chiave, blob, "A|polar-uid")).toThrow(CustodiaError);
  });

  it("chiave diversa, blob manomesso, formato sbagliato: non si apre e l'errore non rivela il motivo", () => {
    const blob = cifra(chiave, "x", "a");
    expect(() => decifra(Buffer.alloc(32, 4), blob, "a")).toThrow("apertura_fallita");
    const parti = blob.split(".");
    parti[4] = Buffer.from("manomesso").toString("base64url");
    expect(() => decifra(chiave, parti.join("."), "a")).toThrow("apertura_fallita");
    expect(() => decifra(chiave, "v1.a.b", "a")).toThrow("formato_non_valido");
    expect(() => decifra(chiave, "v9.a.b.c", "a")).toThrow("formato_non_valido");
  });

  it("R5 rotazione chiavi: decifra blob v1.<kid> (5 parti) e legacy (4 parti) cifrati con la chiave precedente", async () => {
    const blobNuovo = cifra(chiavePrecedente, "tok-vecchio", "u|polar-token");
    expect(blobNuovo.startsWith(`v1.${idChiave(chiavePrecedente)}.`)).toBe(true);
    expect(
      decifra({ corrente: chiave, precedente: chiavePrecedente }, blobNuovo, "u|polar-token"),
    ).toBe("tok-vecchio");
    expect(() => decifra(chiave, blobNuovo, "u|polar-token")).toThrow("apertura_fallita");

    // Retrocompatibilita' blob pre-R5 a 4 segmenti: v1.<iv>.<tag>.<ct>
    const { createCipheriv, randomBytes } = await import("node:crypto");
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", chiavePrecedente, iv);
    cipher.setAAD(Buffer.from("u|polar-token", "utf8"));
    const ct = Buffer.concat([cipher.update("tok-legacy", "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    const blobLegacy = ["v1", iv.toString("base64url"), tag.toString("base64url"), ct.toString("base64url")].join(".");
    expect(
      decifra({ corrente: chiave, precedente: chiavePrecedente }, blobLegacy, "u|polar-token"),
    ).toBe("tok-legacy");
  });

  it("chiave non da 32 byte: errore esplicito", () => {
    expect(() => cifra(Buffer.alloc(16), "x", "a")).toThrow("chiave_non_valida");
    expect(chiaveDaBase64(undefined)).toBeNull();
    expect(chiaveDaBase64("")).toBeNull();
    expect(chiaveDaBase64(Buffer.alloc(16).toString("base64"))).toBeNull();
    expect(chiaveDaBase64(Buffer.alloc(32).toString("base64"))).toHaveLength(32);
  });

  it("token opachi: 43 caratteri base64url, tutti diversi; hash stabile; member-id di 32 esadecimali", () => {
    const a = nuovoTokenOpaco();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(nuovoTokenOpaco()).not.toBe(a);
    expect(hashOpaco(a)).toBe(hashOpaco(a));
    expect(hashOpaco(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(nuovoMemberId()).toMatch(/^[0-9a-f]{32}$/);
  });

  it("accountRef: stabile, 16 esadecimali, dipende dalla chiave e non rivela l'id", () => {
    const r = accountRef(chiave, "987654321");
    expect(r).toMatch(/^[0-9a-f]{16}$/);
    expect(accountRef(chiave, "987654321")).toBe(r);
    expect(accountRef(Buffer.alloc(32, 9), "987654321")).not.toBe(r);
    expect(accountRef(chiave, "987654322")).not.toBe(r);
    expect(r).not.toContain("987654321");
  });
});
