/**
 * Custodia dei segreti Polar a riposo: AES-256-GCM, chiave solo in ambiente,
 * AAD che lega il testo cifrato al proprietario e allo scopo. Un testo cifrato
 * spostato in un'altra riga o presentato per un altro scopo non si apre.
 *
 * Formato: "v1.<kid>.<iv>.<tag>.<testo>" in base64url (accetta in lettura anche
 * il formato legacy pre-R5 "v1.<iv>.<tag>.<testo>"). Mai nei log, mai in una
 * risposta, mai verso l'app (contratto, principio 1).
 */
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

export class CustodiaError extends Error {
  constructor(motivo: string) {
    super(motivo);
    this.name = "CustodiaError";
  }
}

export interface PortachiaviPolar {
  corrente: Buffer;
  precedente?: Buffer;
}

export type ChiaveCustodia = Buffer | PortachiaviPolar;

const IV_BYTES = 12;
const VERSIONE = "v1";

/** Identificativo pubblico non segreto (8 hex) derivato dalla chiave. */
export function idChiave(chiave: Buffer): string {
  if (chiave.length !== 32) throw new CustodiaError("chiave_non_valida");
  return createHash("sha256").update("polar-kid|", "utf8").update(chiave).digest("hex").slice(0, 8);
}

function normalizzaPortachiavi(chiave: ChiaveCustodia): PortachiaviPolar {
  const p = Buffer.isBuffer(chiave) ? { corrente: chiave } : chiave;
  if (p.corrente.length !== 32) throw new CustodiaError("chiave_non_valida");
  if (p.precedente !== undefined && p.precedente.length !== 32) {
    throw new CustodiaError("chiave_non_valida");
  }
  return p;
}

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

export function cifra(chiave: ChiaveCustodia, chiaro: string, aad: string): string {
  const { corrente } = normalizzaPortachiavi(chiave);
  const iv = randomBytes(IV_BYTES);
  const cifrario = createCipheriv("aes-256-gcm", corrente, iv);
  cifrario.setAAD(Buffer.from(aad, "utf8"));
  const testo = Buffer.concat([cifrario.update(chiaro, "utf8"), cifrario.final()]);
  const tag = cifrario.getAuthTag();
  return [
    VERSIONE,
    idChiave(corrente),
    iv.toString("base64url"),
    tag.toString("base64url"),
    testo.toString("base64url"),
  ].join(".");
}

function apriGcm(chiave: Buffer, iv: Buffer, tag: Buffer, testo: Buffer, aad: string): string {
  const decifrario = createDecipheriv("aes-256-gcm", chiave, iv);
  decifrario.setAAD(Buffer.from(aad, "utf8"));
  decifrario.setAuthTag(tag);
  return Buffer.concat([decifrario.update(testo), decifrario.final()]).toString("utf8");
}

export function decifra(chiave: ChiaveCustodia, blob: string, aad: string): string {
  const { corrente, precedente } = normalizzaPortachiavi(chiave);
  const candidati = precedente ? [corrente, precedente] : [corrente];
  const parti = blob.split(".");
  if (parti[0] !== VERSIONE) throw new CustodiaError("formato_non_valido");

  let ivB64: string;
  let tagB64: string;
  let ctB64: string;
  let kidAtteso: string | null = null;
  if (parti.length === 5) {
    kidAtteso = parti[1];
    ivB64 = parti[2];
    tagB64 = parti[3];
    ctB64 = parti[4];
  } else if (parti.length === 4) {
    ivB64 = parti[1];
    tagB64 = parti[2];
    ctB64 = parti[3];
  } else {
    throw new CustodiaError("formato_non_valido");
  }

  const iv = Buffer.from(ivB64, "base64url");
  const tag = Buffer.from(tagB64, "base64url");
  const testo = Buffer.from(ctB64, "base64url");
  if (iv.length !== IV_BYTES || tag.length !== 16) throw new CustodiaError("formato_non_valido");

  if (kidAtteso !== null) {
    const match = candidati.find((k) => idChiave(k) === kidAtteso);
    if (!match) throw new CustodiaError("apertura_fallita");
    try {
      return apriGcm(match, iv, tag, testo, aad);
    } catch {
      // Mai il messaggio di OpenSSL: potrebbe dire troppo su cosa e' fallito.
      throw new CustodiaError("apertura_fallita");
    }
  }

  for (const k of candidati) {
    try {
      return apriGcm(k, iv, tag, testo, aad);
    } catch {
      // Prova eventuale chiave precedente sul formato legacy senza kid.
    }
  }
  throw new CustodiaError("apertura_fallita");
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
 * server con chiave derivata via HKDF (`info = "polar-account-ref"`).
 * Non e' x_user_id e non lo rivela.
 */
export function accountRef(chiave: Buffer, polarUserId: string): string {
  if (chiave.length !== 32) throw new CustodiaError("chiave_non_valida");
  const derivata = Buffer.from(
    hkdfSync("sha256", chiave, Buffer.alloc(0), Buffer.from("polar-account-ref", "utf8"), 32),
  );
  return createHmac("sha256", derivata)
    .update(`polar-account-ref|${polarUserId}`, "utf8")
    .digest("hex")
    .slice(0, 16);
}

export function uguali(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
