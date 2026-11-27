/**
 * GARMIN-01: casualita', PKCE S256, hash e cifratura dei segreti a riposo.
 *
 * PKCE (OAuth2 PKCE 2.0 §1): verifier di 43-128 caratteri [A-Za-z0-9-._~],
 * challenge = base64url(sha256(verifier)), metodo S256 obbligatorio.
 *
 * Cifratura: AES-256-GCM con chiave del server (`GARMIN_TOKEN_ENC_KEY`). I dati
 * aggiuntivi autenticati legano ogni cifrato al suo scopo e al proprietario:
 * un token copiato nella riga di un altro utente non si decifra.
 */
import crypto from "node:crypto";

/** 32 byte casuali in base64url senza padding (43 caratteri, 256 bit). */
export function casuale43(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export const RE_HANDLE_43 = /^[A-Za-z0-9_-]{43}$/;
export const RE_VERIFIER = /^[A-Za-z0-9\-._~]{43,128}$/;

export function sha256Hex(v: string): string {
  return crypto.createHash("sha256").update(v, "utf8").digest("hex");
}

export function generaVerifier(): string {
  return casuale43();
}

/** Challenge S256. Rifiuta un verifier fuori specifica invece di «aggiustarlo». */
export function challengeS256(verifier: string): string {
  if (!RE_VERIFIER.test(verifier)) {
    throw new Error("verifier_non_valido");
  }
  return crypto.createHash("sha256").update(verifier, "ascii").digest("base64url");
}

/**
 * `revoca_access` / `revoca_refresh` (27/11/2026): token nella coda delle
 * revoche, legati all'ID della RIGA e non all'account (che puo' non esistere piu').
 */
export type ScopoCifrato = "verifier" | "codice" | "access" | "refresh" | "revoca_access" | "revoca_refresh";

function aad(scopo: ScopoCifrato, owner: string): Buffer {
  return Buffer.from(`garmin:${scopo}:${owner}`, "utf8");
}

/** Formato: v1.<chiaveId>.<iv>.<cifrato>.<tag> (base64url). */
export function cifra(
  chiave: Buffer,
  chiaveId: string,
  scopo: ScopoCifrato,
  owner: string,
  chiaro: string,
): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", chiave, iv);
  c.setAAD(aad(scopo, owner));
  const ct = Buffer.concat([c.update(chiaro, "utf8"), c.final()]);
  const tag = c.getAuthTag();
  return ["v1", chiaveId, iv.toString("base64url"), ct.toString("base64url"), tag.toString("base64url")].join(".");
}

export function decifra(
  chiave: Buffer,
  chiaveId: string,
  scopo: ScopoCifrato,
  owner: string,
  cifrato: string,
): string {
  const parti = cifrato.split(".");
  if (parti.length !== 5 || parti[0] !== "v1" || parti[1] !== chiaveId) {
    throw new Error("cifrato_non_riconosciuto");
  }
  const d = crypto.createDecipheriv("aes-256-gcm", chiave, Buffer.from(parti[2], "base64url"));
  d.setAAD(aad(scopo, owner));
  d.setAuthTag(Buffer.from(parti[4], "base64url"));
  return Buffer.concat([d.update(Buffer.from(parti[3], "base64url")), d.final()]).toString("utf8");
}

/**
 * Impronta opaca e stabile dell'account Garmin da mostrare all'app al posto
 * dell'ID grezzo. Chiave derivata (HKDF) da quella di cifratura: ruotare la
 * chiave cambia l'impronta (documentato nel contratto).
 */
export function accountRef(chiave: Buffer, garminUserId: string): string {
  const k = Buffer.from(crypto.hkdfSync("sha256", chiave, Buffer.alloc(0), "garmin-account-ref", 32));
  return crypto.createHmac("sha256", k).update(garminUserId, "utf8").digest("hex").slice(0, 16);
}
