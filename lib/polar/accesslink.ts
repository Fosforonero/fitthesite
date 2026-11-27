/**
 * Client minimo per Polar AccessLink v3.
 *
 * Le URL, il flusso (token con Basic, registrazione con `member-id`,
 * deregistrazione con `DELETE /users/{id}`, elenco esercizi) seguono il kit
 * ufficiale polarofficial/accesslink-example-python (MIT, copyright (c) 2017
 * Polar Electro Oy, commit 1bc8b890ce3d86dc9310939323dbef156cff5617). Il testo
 * della licenza e' in docs/third-party/polar-accesslink-example-python.LICENSE.txt.
 * Qui il codice e' riscritto in TypeScript e adattato al contratto FitMesh:
 *
 *  - ogni esito e' TIPIZZATO e chiuso: mai il corpo, mai il testo e mai lo
 *    stato HTTP di Polar escono verso chi chiama (contratto, principio 1);
 *  - nessun valore mancante e' sostituito da un valore inventato;
 *  - timeout su ogni chiamata; 429 distinto, con attesa limitata;
 *  - il `member-id` e' un identificativo OPACO generato dal backend.
 */
import {
  POLAR_ACCESSLINK_URL,
  POLAR_ACCESS_TOKEN_URL,
} from "./costanti";

export type FallimentoPolar =
  | "rifiutato" // 4xx che non ha un significato proprio
  | "non_autorizzato" // 401
  | "non_consentito" // 403
  | "non_trovato" // 404
  | "conflitto" // 409
  | "limite" // 429
  | "server" // 5xx
  | "rete" // timeout, DNS, connessione
  | "non_valida"; // risposta 2xx con forma inattesa

export type EsitoPolar<T> =
  | { ok: true; dati: T }
  | { ok: false; tipo: FallimentoPolar; attesaSec?: number };

export interface CredenzialiPolar {
  clientId: string;
  clientSecret: string;
}

export interface RispostaToken {
  accessToken: string;
  /** Identificativo Polar dell'utente: resta nel backend, non va all'app. */
  polarUserId: string;
  /** Secondi, solo se Polar lo dichiara e e' un intero positivo. */
  scadeTraSec: number | null;
}

const TIMEOUT_MS = 10_000;

/** Risposta di Polar gia' letta per intero (stato, intestazioni, testo). */
interface RispostaLetta {
  status: number;
  ok: boolean;
  headers: Headers;
  testo: string;
}

/** JSON del corpo gia' letto, o undefined se non e' JSON. */
function jsonDi(testo: string): unknown {
  try {
    return JSON.parse(testo);
  } catch {
    return undefined;
  }
}
const ATTESA_MASSIMA_SEC = 15 * 60;

function classifica(status: number): FallimentoPolar {
  if (status === 401) return "non_autorizzato";
  if (status === 403) return "non_consentito";
  if (status === 404) return "non_trovato";
  if (status === 409) return "conflitto";
  if (status === 429) return "limite";
  if (status >= 500) return "server";
  return "rifiutato";
}

/** Un intero, o la coppia «breve, lunga» della documentazione AccessLink. */
function coppiaDi(raw: string | null | undefined): [number, number] | null {
  const m = /^\s*(\d+)\s*,\s*(\d+)\s*$/.exec(raw ?? "");
  return m ? [Number.parseInt(m[1], 10), Number.parseInt(m[2], 10)] : null;
}

/**
 * Attesa dopo un 429. Polar AccessLink v3, sezione «Rate limiting»
 * (https://www.polar.com/accesslink-api/): RateLimit-Usage, RateLimit-Limit e
 * RateLimit-Reset portano due interi separati da virgola, prima la finestra di
 * 15 minuti e poi quella di 24 ore; Reset = secondi al rinnovo. Si aspetta la
 * finestra esaurita; se Usage/Limit non dicono quale, la piu' lunga. Sempre
 * entro ATTESA_MASSIMA_SEC. Retry-After, se c'e', resta la prima fonte.
 */
function attesaDa(res: RispostaLetta): number | undefined {
  const limita = (n: number) => (Number.isFinite(n) && n > 0 ? Math.min(n, ATTESA_MASSIMA_SEC) : undefined);
  for (const header of ["retry-after", "ratelimit-reset"] as const) {
    const raw = res.headers.get(header)?.trim();
    if (raw && /^\d+$/.test(raw)) {
      const n = limita(Number.parseInt(raw, 10));
      if (n !== undefined) return n;
      continue;
    }
    if (header !== "ratelimit-reset") continue;
    const reset = coppiaDi(raw);
    if (!reset) continue;
    const uso = coppiaDi(res.headers.get("ratelimit-usage"));
    const tetto = coppiaDi(res.headers.get("ratelimit-limit"));
    let scelta: number;
    if (uso && tetto && uso[1] >= tetto[1]) scelta = reset[1];
    else if (uso && tetto && uso[0] >= tetto[0]) scelta = reset[0];
    else scelta = Math.max(reset[0], reset[1]);
    return limita(scelta);
  }
  return undefined;
}

export class ClientAccessLink {
  constructor(private readonly fetchImpl: typeof fetch = fetch) {}

  /**
   * Una chiamata intera, CORPO COMPRESO, entro TIMEOUT_MS (revisione R6): il
   * timer si spegne solo dopo aver letto il testo. Un corpo che non si chiude
   * vale come guasto di rete; null = rete, timeout o corpo illeggibile.
   */
  private async chiama(url: string, init: RequestInit): Promise<RispostaLetta | null> {
    const ctrl = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const scaduto = new Promise<null>((risolvi) => {
      timer = setTimeout(() => {
        ctrl.abort();
        risolvi(null);
      }, TIMEOUT_MS);
    });
    const lettura = (async (): Promise<RispostaLetta | null> => {
      try {
        const res = await this.fetchImpl(url, { ...init, signal: ctrl.signal });
        const testo = await res.text();
        return { status: res.status, ok: res.ok, headers: res.headers, testo };
      } catch {
        return null;
      }
    })();
    try {
      return await Promise.race([lettura, scaduto]);
    } finally {
      clearTimeout(timer);
    }
  }

  private fallito<T>(res: RispostaLetta): EsitoPolar<T> {
    const tipo = classifica(res.status);
    const attesaSec = tipo === "limite" ? attesaDa(res) : undefined;
    return attesaSec === undefined ? { ok: false, tipo } : { ok: false, tipo, attesaSec };
  }

  /** Scambia il codice di autorizzazione. Il codice e' monouso: nessun secondo tentativo. */
  async scambiaCodice(
    codice: string,
    redirectUri: string,
    cred: CredenzialiPolar,
  ): Promise<EsitoPolar<RispostaToken>> {
    const basic = Buffer.from(`${cred.clientId}:${cred.clientSecret}`).toString("base64");
    const res = await this.chiama(POLAR_ACCESS_TOKEN_URL, {
      method: "POST",
      headers: {
        Authorization: `Basic ${basic}`,
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: codice,
        redirect_uri: redirectUri,
      }).toString(),
    });
    if (!res) return { ok: false, tipo: "rete" };
    if (!res.ok) return this.fallito(res);

    const corpo = jsonDi(res.testo);
    if (corpo === undefined) return { ok: false, tipo: "non_valida" };
    if (typeof corpo !== "object" || corpo === null) return { ok: false, tipo: "non_valida" };
    const c = corpo as Record<string, unknown>;
    const token = c.access_token;
    const tipoToken = c.token_type;
    const uid = c.x_user_id;
    if (typeof token !== "string" || token.length === 0) return { ok: false, tipo: "non_valida" };
    if (typeof tipoToken !== "string" || tipoToken.toLowerCase() !== "bearer") {
      return { ok: false, tipo: "non_valida" };
    }
    if (!(typeof uid === "number" && Number.isFinite(uid)) && !(typeof uid === "string" && uid.length > 0)) {
      return { ok: false, tipo: "non_valida" };
    }
    const exp = c.expires_in;
    let scadeTraSec: number | null = null;
    if (exp !== undefined && exp !== null) {
      if (typeof exp !== "number" || !Number.isInteger(exp) || exp <= 0) {
        return { ok: false, tipo: "non_valida" };
      }
      scadeTraSec = exp;
    }
    return { ok: true, dati: { accessToken: token, polarUserId: String(uid), scadeTraSec } };
  }

  /**
   * Registra l'utente su AccessLink. 200 = registrato; 409 = gia' registrato
   * (il chiamante decide se e' un successo: dipende da chi possiede l'account).
   */
  async registraUtente(
    accessToken: string,
    memberId: string,
  ): Promise<EsitoPolar<"registrato" | "gia_registrato">> {
    const res = await this.chiama(`${POLAR_ACCESSLINK_URL}/users`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ "member-id": memberId }),
    });
    if (!res) return { ok: false, tipo: "rete" };
    if (res.status === 409) return { ok: true, dati: "gia_registrato" };
    if (!res.ok) return this.fallito(res);
    return { ok: true, dati: "registrato" };
  }

  /** Deregistra l'utente (revoca il token). 2xx = revoca confermata. */
  async deregistraUtente(polarUserId: string, accessToken: string): Promise<EsitoPolar<true>> {
    const res = await this.chiama(
      `${POLAR_ACCESSLINK_URL}/users/${encodeURIComponent(polarUserId)}`,
      { method: "DELETE", headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" } },
    );
    if (!res) return { ok: false, tipo: "rete" };
    if (!res.ok) return this.fallito(res);
    return { ok: true, dati: true };
  }

  /**
   * Elenco degli esercizi disponibili (GET /v3/exercises, non transazionale).
   * Restituisce solo oggetti: un elemento che non lo e' rende non valida
   * l'intera risposta (non si scarta in silenzio un pezzo).
   */
  async elencaEsercizi(accessToken: string): Promise<EsitoPolar<Record<string, unknown>[]>> {
    const res = await this.chiama(`${POLAR_ACCESSLINK_URL}/exercises`, {
      method: "GET",
      headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
    });
    if (!res) return { ok: false, tipo: "rete" };
    if (res.status === 204) return { ok: true, dati: [] };
    if (!res.ok) return this.fallito(res);
    const corpo = jsonDi(res.testo);
    if (corpo === undefined) return { ok: false, tipo: "non_valida" };
    if (!Array.isArray(corpo)) return { ok: false, tipo: "non_valida" };
    const out: Record<string, unknown>[] = [];
    for (const e of corpo) {
      if (typeof e !== "object" || e === null || Array.isArray(e)) {
        return { ok: false, tipo: "non_valida" };
      }
      out.push(e as Record<string, unknown>);
    }
    return { ok: true, dati: out };
  }
}
