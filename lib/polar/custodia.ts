/**
 * Custodia dei segreti Polar a riposo: AES-256-GCM, chiave solo in ambiente,
 * AAD che lega il testo cifrato al proprietario e allo scopo. Un testo cifrato
 * spostato in un'altra riga o presentato per un altro scopo non si apre.
 *
 * Formato: "v1.<iv>.<tag>.<testo>" in base64url. Mai nei log, mai in una
 * risposta, mai verso l'app (contratto, principio 1).
 */
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

export class CustodiaError extends Error {
  constructor(motivo: string) {
    super(motivo);
    this.name = "CustodiaError";
  }
}

const IV_BYTES = 12;
const VERSIONE = "v1";

/** Legge la chiave da base64 (32 byte). Altrimenti null: configurazione incompleta. */
export function chiaveDaBase64(valore: string | undefined): Buffer | null {
  if (!valore) return null;
  let buf: Buffer;
  try {
    buf = Buffer.from(valore, "base64");
  } catch {
    return null;
  }
  return buf.length === 32 ? buf : null;
}

export function cifra(chiave: Buffer, chiaro: string, aad: string): string {
  if (chiave.length !== 32) throw new CustodiaError("chiave_non_valida");
  const iv = randomBytes(IV_BYTES);
  const cifrario = createCipheriv("aes-256-gcm", chiave, iv);
  cifrario.setAAD(Buffer.from(aad, "utf8"));
  const testo = Buffer.concat([cifrario.update(chiaro, "utf8"), cifrario.final()]);
  const tag = cifrario.getAuthTag();
  return [VERSIONE, iv.toString("base64url"), tag.toString("base64url"), testo.toString("base64url")].join(".");
}

export function decifra(chiave: Buffer, blob: string, aad: string): string {
  if (chiave.length !== 32) throw new CustodiaError("chiave_non_valida");
  const parti = blob.split(".");
  if (parti.length !== 4 || parti[0] !== VERSIONE) throw new CustodiaError("formato_non_valido");
  try {
    const iv = Buffer.from(parti[1], "base64url");
    const tag = Buffer.from(parti[2], "base64url");
    const testo = Buffer.from(parti[3], "base64url");
    if (iv.length !== IV_BYTES || tag.length !== 16) throw new CustodiaError("formato_non_valido");
    const decifrario = createDecipheriv("aes-256-gcm", chiave, iv);
    decifrario.setAAD(Buffer.from(aad, "utf8"));
    decifrario.setAuthTag(tag);
    return Buffer.concat([decifrario.update(testo), decifrario.final()]).toString("utf8");
  } catch (e) {
    if (e instanceof CustodiaError) throw e;
    // Mai il messaggio di OpenSSL: potrebbe dire troppo su cosa e' fallito.
    throw new CustodiaError("apertura_fallita");
  }
}

/** SHA-256 esadecimale: per `state` e `ritorno`, che si conservano solo come hash. */
export function hashOpaco(valore: string): string {
  return createHash("sha256").update(valore, "utf8").digest("hex");
}

/** Token opaco di 32 byte in base64url (43 caratteri). */
export function nuovoTokenOpaco(): string {
  return randomBytes(32).toString("base64url");
}

/** Identificativo opaco generato dal backend: NON auth.uid(), NON email, NON x_user_id. */
export function nuovoMemberId(): string {
  return randomBytes(16).toString("hex");
}

/**
 * Impronta opaca e stabile dell'account Polar (16 esadecimali), HMAC del
 * server con separazione di dominio. Non e' x_user_id e non lo rivela.
 */
export function accountRef(chiave: Buffer, polarUserId: string): string {
  return createHmac("sha256", chiave)
    .update(`polar-account-ref|${polarUserId}`, "utf8")
    .digest("hex")
    .slice(0, 16);
}

export function uguali(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
