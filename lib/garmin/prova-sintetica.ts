/**
 * GARMIN-01: strumenti di prova SINTETICI (solo test). Un «Garmin finto»
 * dietro l'interfaccia del trasporto: verifica davvero PKCE S256, consumo
 * singolo del codice, redirect_uri, credenziali del client e rotazione dei
 * refresh token. Nessuna rete. Tutti i valori sono riconoscibili come finti.
 */
import crypto from "node:crypto";

import {
  GARMIN_INFORMATIVA_HEADER,
  GARMIN_INFORMATIVA_VERSIONE,
  GARMIN_PERMISSIONS_URL,
  GARMIN_REDIRECT_URI,
  GARMIN_REGISTRATION_URL,
  GARMIN_TOKEN_URL,
  GARMIN_USER_ID_URL,
  type DisponibilitaGarmin,
  type GarminConfig,
  type GarminConfigCompleta,
} from "./config";
import { DepositoMemoria } from "./deposito-memoria";
import type { DepositoGarminCompleto } from "./deposito";
import type { DipendenzeRoute } from "./http";
import { ErroreTrasporto, type RichiestaGarmin, type RispostaGarmin } from "./trasporto";

export const CLIENT_ID_FINTO = "client-id-finto-garmin01";
export const CLIENT_SECRET_FINTO = "client-secret-finto-garmin01-NONREALE";
export const CHIAVE_FINTA = Buffer.alloc(32, 7);
export const SENTINELLA_UPSTREAM = "CORPO-UPSTREAM-SENTINELLA-9f8e";

export const UTENTE_A = "aaaaaaaa-0000-4000-8000-00000000000a";
export const UTENTE_B = "bbbbbbbb-0000-4000-8000-00000000000b";
/** 193 scelta A: account FitMesh con JWT valido ma FUORI dall'elenco tester. */
export const UTENTE_C = "cccccccc-0000-4000-8000-00000000000c";
export const GARMIN_UTENTE_1 = "garmin-finto-utente-1";
export const GARMIN_UTENTE_2 = "garmin-finto-utente-2";

export function configFinta(metodo: "body" | "basic" = "body"): GarminConfig {
  return {
    enabled: true, completa: true, clientId: CLIENT_ID_FINTO, clientSecret: CLIENT_SECRET_FINTO,
    chiave: CHIAVE_FINTA, chiaveId: "k1", tokenAuthMethod: metodo,
  };
}

export class Orologio {
  constructor(public t = new Date("2026-10-27T09:00:00.000Z")) {}
  ora = () => new Date(this.t.getTime());
  avanza(s: number) { this.t = new Date(this.t.getTime() + s * 1000); }
}

type Guasto = { status: number; corpo?: string } | "timeout" | "rete";
type Utente = { permessi: string[]; consensoRitirato: boolean };

export class GarminFinto {
  readonly richieste: RichiestaGarmin[] = [];
  readonly segretiEmessi = new Set<string>();
  private codici = new Map<string, { challenge: string; utente: string; redirect: string; usato: boolean }>();
  private access = new Map<string, string>();
  private refresh = new Map<string, { utente: string; valido: boolean }>();
  readonly utenti = new Map<string, Utente>();
  durataAccessS = 86400;
  durataRefreshS = 7775998;
  metodoAtteso: "body" | "basic" = "body";
  /** Guasti programmati per URL (consumati uno alla volta). */
  guasti = new Map<string, Guasto[]>();
  /** Sostituisce il corpo JSON della risposta token (per risposte incomplete). */
  rispostaTokenForzata: Record<string, unknown> | null = null;
  /** Ritardo artificiale (ms) sul token endpoint, per i rinnovi concorrenti. */
  ritardoTokenMs = 0;
  revocheRicevute = 0;

  utente(id: string, permessi: string[] = ["ACTIVITY_EXPORT", "HEALTH_EXPORT"]) {
    this.utenti.set(id, { permessi, consensoRitirato: false });
  }

  private nuovo(prefisso: string): string {
    const v = `${prefisso}-${crypto.randomBytes(12).toString("hex")}`;
    this.segretiEmessi.add(v);
    return v;
  }

  /** Simula il consenso dell'utente sulla pagina Garmin: restituisce l'URL di callback. */
  autorizza(authorizeUrl: string, utente: string): string {
    const u = new URL(authorizeUrl);
    if (u.searchParams.get("code_challenge_method") !== "S256") throw new Error("finto: S256 obbligatorio");
    const challenge = u.searchParams.get("code_challenge");
    if (!challenge || !/^[A-Za-z0-9_-]{43}$/.test(challenge)) throw new Error("finto: challenge assente");
    if (u.searchParams.get("client_id") !== CLIENT_ID_FINTO) throw new Error("finto: client id");
    const redirect = u.searchParams.get("redirect_uri") ?? "";
    const registrato = this.utenti.get(utente);
    if (registrato) registrato.consensoRitirato = false;
    const code = this.nuovo("codice-finto");
    this.codici.set(code, { challenge, utente, redirect, usato: false });
    const cb = new URL(GARMIN_REDIRECT_URI);
    cb.searchParams.set("code", code);
    cb.searchParams.set("state", u.searchParams.get("state") ?? "");
    return cb.toString();
  }

  private emettiToken(utente: string): RispostaGarmin {
    const access = this.nuovo("access-finto");
    const refresh = this.nuovo("refresh-finto");
    this.access.set(access, utente);
    this.refresh.set(refresh, { utente, valido: true });
    const corpo = this.rispostaTokenForzata ?? {
      access_token: access, expires_in: this.durataAccessS, token_type: "bearer",
      refresh_token: refresh, scope: "PARTNER_WRITE PARTNER_READ CONNECT_READ CONNECT_WRITE",
      jti: crypto.randomUUID(), refresh_token_expires_in: this.durataRefreshS,
    };
    return { status: 200, testo: JSON.stringify(corpo) };
  }

  private errore(status: number): RispostaGarmin {
    return { status, testo: JSON.stringify({ errorMessage: SENTINELLA_UPSTREAM }) };
  }

  /**
   * Errore del token endpoint nella forma di RFC 6749 §5.2 (`error` +
   * `error_description`). Garmin non documenta i propri errori: il finto segue
   * lo standard, e la descrizione e' la sentinella (non deve mai uscire).
   */
  private erroreOAuth(status: number, codice: string): RispostaGarmin {
    return { status, testo: JSON.stringify({ error: codice, error_description: SENTINELLA_UPSTREAM }) };
  }

  private credenzialiOk(r: RichiestaGarmin, form: URLSearchParams): boolean {
    if (this.metodoAtteso === "basic") {
      const atteso = "Basic " + Buffer.from(`${CLIENT_ID_FINTO}:${CLIENT_SECRET_FINTO}`).toString("base64");
      return r.headers.authorization === atteso && !form.has("client_secret");
    }
    return form.get("client_id") === CLIENT_ID_FINTO && form.get("client_secret") === CLIENT_SECRET_FINTO
      && !r.headers.authorization;
  }

  private utenteDaBearer(r: RichiestaGarmin): string | null {
    const m = /^Bearer (.+)$/.exec(r.headers.authorization ?? "");
    return m ? this.access.get(m[1]) ?? null : null;
  }

  trasporto = async (r: RichiestaGarmin): Promise<RispostaGarmin> => {
    this.richieste.push(r);
    const coda = this.guasti.get(r.url);
    const g = coda?.shift();
    if (g === "timeout") throw new ErroreTrasporto("timeout");
    if (g === "rete") throw new ErroreTrasporto("rete");
    if (g) return { status: g.status, testo: g.corpo ?? SENTINELLA_UPSTREAM };

    if (r.url === GARMIN_TOKEN_URL && r.method === "POST") {
      if (this.ritardoTokenMs) await new Promise((ok) => setTimeout(ok, this.ritardoTokenMs));
      const form = new URLSearchParams(r.body ?? "");
      if (!this.credenzialiOk(r, form)) return this.erroreOAuth(401, "invalid_client");
      if (form.get("grant_type") === "authorization_code") {
        const c = this.codici.get(form.get("code") ?? "");
        const v = form.get("code_verifier") ?? "";
        const hash = crypto.createHash("sha256").update(v, "ascii").digest("base64url");
        if (!c || c.usato || hash !== c.challenge || form.get("redirect_uri") !== c.redirect) {
          return this.erroreOAuth(400, "invalid_grant");
        }
        c.usato = true;
        return this.emettiToken(c.utente);
      }
      if (form.get("grant_type") === "refresh_token") {
        const rt = this.refresh.get(form.get("refresh_token") ?? "");
        if (!rt || !rt.valido || this.utenti.get(rt.utente)?.consensoRitirato) return this.erroreOAuth(400, "invalid_grant");
        // Rotazione nel caso peggiore: OAuth2 PKCE 2.0 §3 dice che a ogni
        // rinnovo arriva un refresh NUOVO, non che il vecchio resti valido;
        // RFC 6749 §6 permette di revocarlo. Il finto lo invalida.
        rt.valido = false;
        return this.emettiToken(rt.utente);
      }
      return this.erroreOAuth(400, "unsupported_grant_type");
    }
    const utente = this.utenteDaBearer(r);
    const u = utente ? this.utenti.get(utente) : undefined;
    if (!utente || !u || u.consensoRitirato) return this.errore(403);
    if (r.url === GARMIN_USER_ID_URL && r.method === "GET") {
      return { status: 200, testo: JSON.stringify({ userId: utente }) };
    }
    if (r.url === GARMIN_PERMISSIONS_URL && r.method === "GET") {
      return { status: 200, testo: JSON.stringify({ permissions: u.permessi }) };
    }
    if (r.url === GARMIN_REGISTRATION_URL && r.method === "DELETE") {
      this.revocheRicevute += 1;
      u.consensoRitirato = true;
      return { status: 204, testo: "" };
    }
    return this.errore(404);
  };
}

export const JWT_A = "jwt-finto-utente-a";
export const JWT_B = "jwt-finto-utente-b";
export const JWT_C = "jwt-finto-utente-c";

/** Dipendenze di route con JWT finti: A, B e C validi (C fuori elenco), tutto il resto respinto. */
export function dipendenzeFinte<D extends DepositoGarminCompleto = DepositoMemoria>(o: {
  garmin: GarminFinto; deposito?: D; orologio?: Orologio; config?: GarminConfig;
  disponibilita?: () => DisponibilitaGarmin;
  /** 193 (24/11): credenziali per lo scollegamento a integrazione spenta; default = quelle finte. */
  credenziali?: () => GarminConfigCompleta | null;
}) {
  const deposito = (o.deposito ?? new DepositoMemoria()) as D;
  const orologio = o.orologio ?? new Orologio();
  const chiamate = { autentica: 0, deposito: 0 };
  const deps: DipendenzeRoute = {
    config: () => o.config ?? configFinta(),
    // 193 scelta A: per default A e B sono tester, C no, apertura pubblica spenta.
    disponibilita: o.disponibilita ?? (() => ({ pubblica: false, tester: new Set([UTENTE_A, UTENTE_B]) })),
    credenzialiScollegamento: o.credenziali ?? (() => configFinta() as GarminConfigCompleta),
    autentica: async (req) => {
      chiamate.autentica += 1;
      const h = req.headers.get("authorization");
      if (!h) return { errore: "missing_bearer_token" };
      if (h === `Bearer ${JWT_A}`) return { userId: UTENTE_A };
      if (h === `Bearer ${JWT_B}`) return { userId: UTENTE_B };
      if (h === `Bearer ${JWT_C}`) return { userId: UTENTE_C };
      return { errore: "invalid_or_expired_token" };
    },
    deposito: () => { chiamate.deposito += 1; return deposito; },
    trasporto: o.garmin.trasporto,
    ora: orologio.ora,
    limita: () => true,
  };
  return { deps, deposito, orologio, chiamate };
}

/**
 * Richiesta dell'app di oggi (194): manda l'intestazione dell'informativa
 * Garmin approvata (config.ts, GARMIN_INFORMATIVA_HEADER), come vuole il
 * contratto. `extra` puo' sovrascriverla.
 */
export function richiesta(metodo: string, path: string, jwt?: string, corpo?: unknown, extra: Record<string, string> = {}) {
  return richiestaVecchiaApp(metodo, path, jwt, corpo, { [GARMIN_INFORMATIVA_HEADER]: GARMIN_INFORMATIVA_VERSIONE, ...extra });
}

/**
 * Richiesta come la manda la 193 (tag v3.12.0+193, garmin_backend_bridge_http.dart):
 * `authorization` e `x-fitmesh-garmin-contract: 1`, nessuna intestazione
 * dell'informativa (salvo quelle passate in `extra`).
 */
export function richiestaVecchiaApp(
  metodo: string, path: string, jwt?: string, corpo?: unknown, extra: Record<string, string> = {},
) {
  const headers: Record<string, string> = { "x-fitmesh-garmin-contract": "1", ...extra };
  if (jwt) headers.authorization = `Bearer ${jwt}`;
  return new Request(`https://www.fitmesh.fit${path}`, {
    method: metodo, headers, body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
}

/** Estrae il deep link dalla pagina della callback. */
export async function deepLinkDaPagina(res: Response): Promise<URL> {
  const html = await res.text();
  const m = /<a href="([^"]+)">/.exec(html);
  if (!m) throw new Error("pagina senza link");
  return new URL(m[1].replace(/&amp;/g, "&"));
}

/**
 * 27/11/2026: collega `owner` all'utente Garmin finto `garminUser` passando
 * dalle funzioni del servizio (avvio, consenso finto, callback, scambio),
 * senza route ne' JWT: serve ai test del cron con molti utenti.
 */
export async function collegaDiretto(
  sd: import("./servizio").DipendenzeServizio,
  garmin: GarminFinto,
  owner: string,
  garminUser: string,
): Promise<void> {
  const s = await import("./servizio");
  if (!garmin.utenti.has(garminUser)) garmin.utente(garminUser);
  const { authorizeUrl } = await s.avviaCollegamento(sd, owner);
  const cb = new URL(garmin.autorizza(authorizeUrl, garminUser));
  const r = await s.gestisciCallback(sd, {
    state: cb.searchParams.get("state"), code: cb.searchParams.get("code"), error: null,
  });
  if (r.esito !== "autorizzata" || !r.ritorno) throw new Error(`finto: callback ${r.esito}`);
  await s.completaCollegamento(sd, owner, r.ritorno);
}

/** UUID sintetico e riconoscibile per l'utente FitMesh numero `i`. */
export function utenteSintetico(i: number): string {
  return `dddddddd-0000-4000-8000-${i.toString(16).padStart(12, "0")}`;
}
