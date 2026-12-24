/**
 * Giro completo contro un finto Strava CON STATO (194, R1-B e R2, 3/12):
 * scambio -> rinnovo -> revoca attraverso le tre rotte vere del sito.
 *
 * Il finto applica le regole documentate in
 * https://developers.strava.com/docs/authentication/:
 * - un rinnovo emette un refresh token nuovo e «the older refresh token is
 *   invalidated immediately»; l'access token precedente no: «both the newer
 *   and older access tokens can be used until they expire»;
 * - /oauth/revoke risponde 200 «whether or not the token was found»;
 *   revocare un refresh token revoca anche gli access token associati, e
 *   viceversa.
 * Dove la documentazione tace (se revocare un token GIA' sostituito tolga
 * l'autorizzazione) il finto e' pessimista: non la toglie. «FitMesh compare
 * tra le app autorizzate» = l'atleta ha ancora almeno un token valido.
 *
 * Il registro di cio' che transita (richieste a Strava, risposte all'app) si
 * scrive su file solo se STRAVA_REGISTRO_TRANSITO indica un percorso: serve
 * al rapporto TRANSITA-DA-VERCEL.md, non al verdetto.
 */
import { writeFileSync } from "node:fs";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getUser = vi.fn();
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ auth: { getUser: (t: string) => getUser(t) } }),
}));

import { POST as exchange } from "./exchange/route";
import { POST as refresh } from "./refresh/route";
import { POST as revoke } from "./revoke/route";

const CLIENT_ID = "4242";
const SECRET = "SEGRETO-STRAVA-xyz987";
const JWT = "JWT-UTENTE-jjj999";
const UTENTE = "0b6f1c2a-7d1e-4c55-9a51-3f0e8b2d9c11";
const REDIRECT = "https://www.fitmesh.fit/oauth/strava-callback";

type Coppia = { generazione: number; accesso: string; rinnovo: string };

/** Finto Strava con stato: un atleta, una autorizzazione per FitMesh. */
class FintoStrava {
  generazione = 0;
  accessiValidi = new Map<string, number>(); // token -> generazione
  rinnoviValidi = new Map<string, number>();
  registro: { url: string; header: string[]; corpo: Record<string, string> }[] = [];
  /** Se impostato, la risposta del rinnovo aspetta questa promessa (rinnovo «in volo»). */
  trattieniRinnovo: Promise<void> | null = null;

  autorizzata(): boolean {
    return this.accessiValidi.size + this.rinnoviValidi.size > 0;
  }

  accessoValido(t: string): boolean {
    return this.accessiValidi.has(t);
  }

  /** L'access token arriva alla sua scadenza (sei ore dall'emissione). */
  scade(accesso: string): void {
    this.accessiValidi.delete(accesso);
  }

  private emetti(): Coppia {
    this.generazione++;
    const c = {
      generazione: this.generazione,
      accesso: `ACCESSO-${this.generazione}`,
      rinnovo: `RINNOVO-${this.generazione}`,
    };
    this.accessiValidi.set(c.accesso, c.generazione);
    this.rinnoviValidi.set(c.rinnovo, c.generazione);
    return c;
  }

  private rispostaToken(c: Coppia): Response {
    return new Response(
      JSON.stringify({
        token_type: "Bearer",
        expires_at: 1900000000 + c.generazione,
        expires_in: 21600,
        refresh_token: c.rinnovo,
        access_token: c.accesso,
        athlete: { id: 123456, username: "MeowTheCat", firstname: "Meow", lastname: "TheCat", city: "Bologna", sex: "F" },
      }),
      { status: 200 },
    );
  }

  fetch = async (url: string, init: RequestInit): Promise<Response> => {
    const h = new Headers(init.headers);
    const ct = h.get("content-type") ?? "";
    const corpo: Record<string, string> = ct.includes("json")
      ? JSON.parse(String(init.body))
      : Object.fromEntries(new URLSearchParams(String(init.body)));
    this.registro.push({ url, header: [...h.keys()].sort(), corpo });

    if (url === "https://www.strava.com/api/v3/oauth/token") {
      if (corpo.client_id !== CLIENT_ID || corpo.client_secret !== SECRET) return new Response("{}", { status: 401 });
      if (corpo.grant_type === "authorization_code") return this.rispostaToken(this.emetti());
      if (corpo.grant_type === "refresh_token") {
        if (!this.rinnoviValidi.has(corpo.refresh_token)) {
          return new Response(JSON.stringify({ message: "Bad Request" }), { status: 400 });
        }
        // Emissione del nuovo: il vecchio refresh token muore SUBITO, anche
        // se la risposta all'app e' ancora in viaggio.
        this.rinnoviValidi.delete(corpo.refresh_token);
        const nuova = this.emetti();
        if (this.trattieniRinnovo) await this.trattieniRinnovo;
        return this.rispostaToken(nuova);
      }
      return new Response("{}", { status: 400 });
    }

    if (url === "https://www.strava.com/oauth/revoke") {
      const atteso = `Basic ${Buffer.from(`${CLIENT_ID}:${SECRET}`).toString("base64")}`;
      if (h.get("authorization") !== atteso) return new Response("", { status: 401 });
      if (!corpo.token) return new Response("", { status: 400 });
      const g = this.accessiValidi.get(corpo.token) ?? this.rinnoviValidi.get(corpo.token);
      if (g !== undefined) {
        // Revoca del token e dei suoi associati (stessa emissione).
        for (const m of [this.accessiValidi, this.rinnoviValidi]) {
          for (const [t, gen] of m) if (gen === g) m.delete(t);
        }
      }
      return new Response("", { status: 200 }); // trovato o no, 200
    }
    return new Response("", { status: 404 });
  };
}

let strava: FintoStrava;
let ip = 0;
let risposteAllApp: { rotta: string; stato: number; corpo: unknown }[];

function richiesta(rotta: string, body: unknown, conJwt: boolean): Request {
  ip++;
  return new Request(`https://www.fitmesh.fit/api/v1/oauth/strava/${rotta}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": `10.34.0.${ip}`,
      ...(conJwt ? { authorization: `Bearer ${JWT}` } : {}),
    },
    body: JSON.stringify(body),
  });
}

async function chiama(rotta: "exchange" | "refresh" | "revoke", body: unknown) {
  const handler = { exchange, refresh, revoke }[rotta];
  const res = await handler(richiesta(rotta, body, rotta !== "refresh"));
  const corpo = await res.json();
  risposteAllApp.push({ rotta, stato: res.status, corpo });
  return { stato: res.status, corpo: corpo as Record<string, unknown> };
}

beforeEach(() => {
  process.env.STRAVA_CLIENT_ID = CLIENT_ID;
  process.env.STRAVA_CLIENT_SECRET = SECRET;
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.example.invalid";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-di-prova";
  // 194 (9/12): lo scambio vuole JWT e account in elenco (../tester.test.ts).
  process.env.STRAVA_TESTER_USER_IDS = UTENTE;
  getUser.mockImplementation(async (t: string) =>
    t === JWT ? { data: { user: { id: UTENTE, email: null } }, error: null } : { data: { user: null }, error: {} },
  );
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  strava = new FintoStrava();
  risposteAllApp = [];
  vi.stubGlobal("fetch", (url: string, init: RequestInit) => strava.fetch(url, init));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.STRAVA_CLIENT_ID;
  delete process.env.STRAVA_CLIENT_SECRET;
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  delete process.env.STRAVA_TESTER_USER_IDS;
});

describe("giro finto Strava: scambio, rinnovo, revoca", () => {
  it("giro semplice: dopo la revoca del refresh token FitMesh non e' piu' autorizzata", async () => {
    const t = await chiama("exchange", { code: "CODICE-1", redirect_uri: REDIRECT });
    expect(t.corpo).toEqual({ access_token: "ACCESSO-1", refresh_token: "RINNOVO-1", expires_at: 1900000001 });
    expect(strava.autorizzata()).toBe(true);

    const r = await chiama("revoke", { token: t.corpo.refresh_token, token_type_hint: "refresh_token" });
    expect(r).toEqual({ stato: 200, corpo: { esito: "revocata" } });
    expect(strava.autorizzata()).toBe(false);
    // L'access token associato e' morto con il refresh token.
    expect(strava.accessoValido("ACCESSO-1")).toBe(false);

  });

  it("CORSA, rinnovo in volo + Disconnetti col vecchio refresh token: «revocata» non basta, il token nuovo va revocato", async () => {
    const t = await chiama("exchange", { code: "CODICE-1", redirect_uri: REDIRECT });

    // Il rinnovo parte e Strava emette RINNOVO-2 (RINNOVO-1 muore subito),
    // ma la risposta all'app e' ancora in viaggio.
    let rilascia!: () => void;
    strava.trattieniRinnovo = new Promise<void>((ok) => (rilascia = ok));
    const inVolo = chiama("refresh", { refresh_token: t.corpo.refresh_token });
    await vi.waitFor(() => expect(strava.generazione).toBe(2));

    // Disconnetti: l'app revoca il token che ha (RINNOVO-1, gia' sostituito).
    const r1 = await chiama("revoke", { token: "RINNOVO-1", token_type_hint: "refresh_token" });
    // Strava risponde 200 anche per un token non trovato: il sito non puo'
    // sapere che l'autorizzazione e' ancora viva con RINNOVO-2.
    expect(r1).toEqual({ stato: 200, corpo: { esito: "revocata" } });
    expect(strava.autorizzata()).toBe(true);

    // Il rinnovo arriva all'app: la regola per l'app e' revocare anche il
    // token emesso da un rinnovo che era in volo al momento di Disconnetti.
    rilascia();
    const nuovo = await inVolo;
    expect(nuovo.corpo).toEqual({ access_token: "ACCESSO-2", refresh_token: "RINNOVO-2", expires_at: 1900000002 });
    const r2 = await chiama("revoke", { token: nuovo.corpo.refresh_token, token_type_hint: "refresh_token" });
    expect(r2).toEqual({ stato: 200, corpo: { esito: "revocata" } });
    // Il vecchio access token (l'app rinnova quando mancano meno di due
    // minuti) e' ancora valido: la documentazione non dice che la revoca di
    // RINNOVO-2 lo tocchi, e il finto e' pessimista.
    expect(strava.accessoValido("ACCESSO-1")).toBe(true);
    expect(strava.autorizzata()).toBe(true);
    // Quindi l'app revoca anche l'access token che aveva: ora non resta nulla.
    const r3 = await chiama("revoke", { token: t.corpo.access_token, token_type_hint: "access_token" });
    expect(r3).toEqual({ stato: 200, corpo: { esito: "revocata" } });
    expect(strava.autorizzata()).toBe(false);
  });

  it("CORSA con l'access token: revocare il vecchio access token non tocca la coppia emessa dal rinnovo in volo", async () => {
    const t = await chiama("exchange", { code: "CODICE-1", redirect_uri: REDIRECT });
    let rilascia!: () => void;
    strava.trattieniRinnovo = new Promise<void>((ok) => (rilascia = ok));
    const inVolo = chiama("refresh", { refresh_token: t.corpo.refresh_token });
    await vi.waitFor(() => expect(strava.generazione).toBe(2));

    const r1 = await chiama("revoke", { token: t.corpo.access_token, token_type_hint: "access_token" });
    expect(r1.corpo).toEqual({ esito: "revocata" });
    expect(strava.autorizzata()).toBe(true);

    rilascia();
    const nuovo = await inVolo;
    await chiama("revoke", { token: nuovo.corpo.refresh_token, token_type_hint: "refresh_token" });
    expect(strava.autorizzata()).toBe(false);
  });

  it("revoca col token nuovo prima che la risposta del rinnovo arrivi all'app: impossibile, l'app non lo ha ancora", async () => {
    // Questo test fissa il motivo per cui il sito da solo non chiude la
    // corsa: l'unico token che toglie l'autorizzazione e' quello che l'app
    // riceve DOPO. Con il solo token vecchio l'autorizzazione resta.
    const t = await chiama("exchange", { code: "CODICE-1", redirect_uri: REDIRECT });
    let rilascia!: () => void;
    strava.trattieniRinnovo = new Promise<void>((ok) => (rilascia = ok));
    const inVolo = chiama("refresh", { refresh_token: t.corpo.refresh_token });
    await vi.waitFor(() => expect(strava.generazione).toBe(2));
    await chiama("revoke", { token: t.corpo.refresh_token, token_type_hint: "refresh_token" });
    await chiama("revoke", { token: t.corpo.access_token, token_type_hint: "access_token" });
    expect(strava.autorizzata()).toBe(true);
    rilascia();
    await inVolo;
  });

  it("registro: a Strava non arriva mai il JWT dell'utente, all'app non arriva mai l'atleta", async () => {
    const t = await chiama("exchange", { code: "CODICE-1", redirect_uri: REDIRECT });
    // Rinnovo ordinario: l'app rinnova quando l'access token e' scaduto.
    strava.scade(String(t.corpo.access_token));
    await chiama("refresh", { refresh_token: t.corpo.refresh_token });
    await chiama("revoke", { token: "RINNOVO-2", token_type_hint: "refresh_token" });
    expect(JSON.stringify(strava.registro)).not.toContain(JWT);
    expect(strava.registro.map((r) => [r.url, Object.keys(r.corpo).sort()])).toEqual([
      ["https://www.strava.com/api/v3/oauth/token", ["client_id", "client_secret", "code", "grant_type", "redirect_uri"]],
      ["https://www.strava.com/api/v3/oauth/token", ["client_id", "client_secret", "grant_type", "refresh_token"]],
      ["https://www.strava.com/oauth/revoke", ["token", "token_type_hint"]],
    ]);
    const versoApp = JSON.stringify(risposteAllApp);
    for (const s of ["athlete", "Meow", "Bologna", "123456", "token_type", SECRET]) expect(versoApp).not.toContain(s);
    expect(strava.autorizzata()).toBe(false);
    const voce = process.env.STRAVA_REGISTRO_TRANSITO;
    if (voce) {
      writeFileSync(voce, JSON.stringify({ richiesteAStrava: strava.registro, risposteAllApp }, null, 2));
    }
  });
});
