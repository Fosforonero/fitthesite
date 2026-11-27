/**
 * 193 (27/11/2026 sera, revisione avversaria REVISIONE-REVOCA-GARMIN-27NOV):
 * correzioni alla revoca Garmin alla cancellazione dell'account.
 *
 *  I1 integrazione spenta (GARMIN_DIRECT_ENABLED diverso da "true") con le
 *     credenziali: la DELETE con `cancellazione_account` (app e sito) passa
 *     dalla STESSA coda; il cron orario la lavora a flag spento. Senza
 *     credenziali: nessuna chiamata, token conservati sulla connessione fino
 *     alla cascata, conteggio dedicato nel cron.
 *  M1 la pulizia delle righe scadute e l'avviso girano SEMPRE (anche senza
 *     credenziali e anche se un'altra fase del cron lancia).
 *  M2 richiesta mentre un rinnovo ordinario tiene la lease: la lease altrui non
 *     si azzera; si aspetta e i token si leggono DOPO il salvataggio del rinnovo.
 *  M4 401 sulla DELETE: prima un rinnovo col refresh della riga e un solo
 *     nuovo tentativo; `gia_deregistrata` solo col 404 o dopo il ritentativo.
 *     Garmin non documenta le risposte della DELETE registration.
 *  M5 la route accetta il JWT di sessione del browser con lo stesso controllo
 *     del token delle altre route (requireUser -> Supabase Auth /user), con un
 *     JWT HS256 firmato di prova come in supabase/tests/polar/prova-store-postgrest.ts.
 *
 * Tutto in memoria, Garmin finto, `fetch` finto (Supabase Auth finto per M5).
 */
import crypto from "node:crypto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { revocaGarminAllaRichiestaDiCancellazione } from "./cancellazione-sito";
import { rinnovaToken } from "./client-oauth";
import { GARMIN_REGISTRATION_URL, GARMIN_TOKEN_URL, POLITICA, type GarminConfig } from "./config";
import { gestisciCronRevoche } from "./cron";
import { casuale43, cifra, decifra } from "./cripto";
import type { DepositoGarmin } from "./deposito";
import { DepositoMemoria } from "./deposito-memoria";
import { dipendenzeGarmin } from "./dipendenze";
import { gestisciScollegamento, type DipendenzeRoute } from "./http";
import {
  CHIAVE_FINTA, CLIENT_ID_FINTO, CLIENT_SECRET_FINTO, GARMIN_UTENTE_1, GarminFinto, JWT_A, Orologio, UTENTE_A,
  collegaDiretto, configFinta, dipendenzeFinte, richiesta,
} from "./prova-sintetica";
import type { ConfigCompleta, DipendenzeServizio } from "./servizio";
import { ErroreTrasporto, type RichiestaGarmin, type RispostaGarmin } from "./trasporto";

const ORA = 3600;
const GIORNO = 86_400;
const SEGRETO = "cron-segreto-finto-revoche-r2";
const ENV_CRED = {
  CRON_SECRET: SEGRETO,
  GARMIN_CLIENT_ID: CLIENT_ID_FINTO,
  GARMIN_CLIENT_SECRET: CLIENT_SECRET_FINTO,
  GARMIN_TOKEN_ENC_KEY: CHIAVE_FINTA.toString("base64"),
};
/** Flag spento in modo esplicito: le revoche non devono dipenderne. */
const ENV_CRED_SPENTO = { ...ENV_CRED, GARMIN_DIRECT_ENABLED: "false" };
const ENV_SENZA_CRED = { CRON_SECRET: SEGRETO, GARMIN_DIRECT_ENABLED: "false" };
const SPENTA: GarminConfig = { enabled: false };

let garmin: GarminFinto;
let deposito: DepositoMemoria;
let orologio: Orologio;
let sd: DipendenzeServizio;
let log: string[];
let avvisi: string[];
let giuFinoMs = 0;
let t0: number;
/** Costo simulato di ogni chiamata a Garmin, in ms (il budget del cron conta sull'orologio finto). */
let costoMs: (r: RichiestaGarmin) => number;

const trasporto = async (r: RichiestaGarmin): Promise<RispostaGarmin> => {
  orologio.avanza(costoMs(r) / 1000);
  if (orologio.ora().getTime() < giuFinoMs && r.url === GARMIN_REGISTRATION_URL) {
    garmin.richieste.push(r);
    throw new ErroreTrasporto("timeout");
  }
  return garmin.trasporto(r);
};

beforeEach(() => {
  garmin = new GarminFinto();
  deposito = new DepositoMemoria();
  orologio = new Orologio();
  t0 = orologio.ora().getTime();
  giuFinoMs = 0;
  costoMs = () => 0;
  sd = {
    config: configFinta() as ConfigCompleta, deposito, trasporto, ora: orologio.ora,
    casuale: casuale43, uuid: () => crypto.randomUUID(),
  };
  log = [];
  avvisi = [];
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("nessuna rete"); }));
  for (const m of ["log", "info", "debug", "error"] as const) {
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => { log.push(a.map(String).join(" ")); });
  }
  vi.spyOn(console, "warn").mockImplementation((...a: unknown[]) => {
    const s = a.map(String).join(" ");
    log.push(s);
    avvisi.push(s);
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function collegaA() {
  await collegaDiretto(sd, garmin, UTENTE_A, GARMIN_UTENTE_1);
}

type OpzRoute = { config?: GarminConfig; credenziali?: () => ReturnType<typeof configFinta> | null; extra?: Partial<DipendenzeRoute> };

function depsRoute(o: OpzRoute = {}): DipendenzeRoute {
  const { deps } = dipendenzeFinte({ garmin, deposito, orologio, config: o.config, credenziali: o.credenziali as never });
  return { ...deps, trasporto, ...(o.extra ?? {}) };
}

/** La richiesta di cancellazione dell'app 193: DELETE /connection con motivo. */
async function cancellaDallApp(o: OpzRoute = {}) {
  const res = await gestisciScollegamento(
    richiesta("DELETE", "/api/v1/garmin/connection", JWT_A, { motivo: "cancellazione_account" }), depsRoute(o));
  return { status: res.status, j: (await res.json()) as Record<string, any> };
}

/** La pagina del sito: trigger su privacy_consents, poi la chiamata del browser alla stessa route. */
async function cancellaDalSito(o: OpzRoute = {}) {
  deposito.richiediCancellazione(UTENTE_A, orologio.ora());
  const deps = depsRoute(o);
  const f = async (u: string, init: RequestInit) => gestisciScollegamento(
    new Request(new URL(u, "https://www.fitmesh.fit"), init), deps);
  return revocaGarminAllaRichiestaDiCancellazione(JWT_A, { fetch: f as unknown as typeof fetch });
}

async function cron(env: Record<string, string> = ENV_CRED_SPENTO, attendi?: (ms: number) => Promise<void>) {
  const r = await gestisciCronRevoche(new Request("https://www.fitmesh.fit/api/cron/garmin-revoche", {
    headers: { authorization: `Bearer ${SEGRETO}` },
  }), {
    env, creaAdmin: () => { throw new Error("deposito iniettato"); }, creaDeposito: () => deposito,
    trasporto, ora: orologio.ora, adessoMs: () => orologio.ora().getTime(), attendi,
  });
  return { status: r.status, j: (await r.json()) as Record<string, any> };
}

async function cronOrario(ore: number, env: Record<string, string> = ENV_CRED_SPENTO) {
  const risposte: { status: number; j: Record<string, any> }[] = [];
  for (let i = 0; i < ore; i += 1) {
    orologio.avanza(ORA);
    risposte.push(await cron(env));
  }
  return risposte;
}

const deleteGarmin = () => garmin.richieste.filter((r) => r.url === GARMIN_REGISTRATION_URL).length;
const rinnoviGarmin = () => garmin.richieste.filter((r) => r.url === GARMIN_TOKEN_URL && r.body?.includes("refresh_token")).length;
const righe = () => [...deposito.revoche.values()];

// ── I1: integrazione spenta ────────────────────────────────────────────────

describe("I1 integrazione spenta con le credenziali: la cancellazione passa dalla stessa coda", () => {
  it("app: Garmin giu' -> riga in coda coi token ricifrati, nessun token perso; Garmin su -> il cron a flag spento revoca", async () => {
    await collegaA();
    giuFinoMs = t0 + 5 * ORA * 1000;
    const r = await cancellaDallApp({ config: SPENTA });
    expect(r.status).toBe(502);
    expect(r.j.error).toBe("revoca_remota_incerta");
    expect(r.j.riprovabile).toBe(false);
    expect(r.j.revocaGarmin).toEqual({
      stato: "in_corso", tentativiAutomaticiFinoAl: new Date(t0 + (7 * GIORNO - 3 * ORA) * 1000).toISOString(),
    });
    expect(deleteGarmin()).toBe(1); // il primo tentativo c'e' stato
    expect(deposito.revoche.size).toBe(1);
    const [riga] = righe();
    expect(decifra(CHIAVE_FINTA, "k1", "revoca_refresh", riga.riga, riga.refresh)).toMatch(/^refresh-finto-/);
    expect(deposito.conn.get(UTENTE_A)?.stato).toBe("chiusa");

    deposito.cancellaUtente(UTENTE_A); // delete_current_user subito dopo
    expect(deposito.esiti.get("persa_in_cascata")).toBeUndefined();
    const risposte = await cronOrario(8);
    expect(risposte.every((x) => x.status === 200)).toBe(true);
    expect(deposito.revoche.size).toBe(0);
    expect(garmin.revocheRicevute).toBe(1);
    expect(deposito.esiti.get("confermata")).toBe(1);
  });

  it("sito: trigger, poi la chiamata del browser a flag spento -> coda; dopo la cascata delle 24 ore il cron revoca", async () => {
    await collegaA();
    giuFinoMs = t0 + 30 * ORA * 1000;
    expect(await cancellaDalSito({ config: SPENTA })).toBe("in_corso");
    expect(deposito.revoche.size).toBe(1);
    const c = deposito.conn.get(UTENTE_A);
    expect(c?.stato).toBe("chiusa");
    expect(c?.refresh).toBeNull();
    await cronOrario(24);
    deposito.cancellaUtente(UTENTE_A); // gdpr_process_deletions a 24 ore
    expect(deposito.revoche.size).toBe(1);
    await cronOrario(10);
    expect(deposito.revoche.size).toBe(0);
    expect(garmin.revocheRicevute).toBe(1);
    expect(deposito.esiti.get("confermata")).toBe(1);
    expect(deposito.esiti.get("persa_in_cascata")).toBeUndefined();
  });

  it("flag spento e Garmin su: revoca confermata subito, come a flag acceso", async () => {
    await collegaA();
    const r = await cancellaDallApp({ config: SPENTA });
    expect(r.status).toBe(200);
    expect(r.j.esitoRevoca).toBe("confermata");
    expect(r.j.revocaGarmin).toEqual({ stato: "completata", tentativiAutomaticiFinoAl: null });
    expect(deposito.revoche.size).toBe(0);
    expect(garmin.revocheRicevute).toBe(1);
  });

  it("«Disconnetti» (motivo utente) a flag spento resta com'era: un tentativo, chiusa, niente coda", async () => {
    await collegaA();
    giuFinoMs = t0 + ORA * 1000;
    const res = await gestisciScollegamento(richiesta("DELETE", "/api/v1/garmin/connection", JWT_A), depsRoute({ config: SPENTA }));
    expect(res.status).toBe(200);
    expect(((await res.json()) as Record<string, unknown>).revocaFornitore).toBe("non_eseguita");
    expect(deposito.revoche.size).toBe(0);
    expect(deposito.conn.get(UTENTE_A)?.stato).toBe("chiusa");
  });
});

describe("I1 integrazione spenta SENZA credenziali: nessuna chiamata, token conservati, conteggio dedicato", () => {
  it("app: nessuna chiamata a Garmin, connessione `scollegamento_incerto` coi token, stato «sospesa»; la cascata la conta", async () => {
    await collegaA();
    const prima = garmin.richieste.length;
    const r = await cancellaDallApp({ config: SPENTA, credenziali: () => null });
    expect(r.status).toBe(502);
    expect(r.j.error).toBe("revoca_remota_incerta");
    expect(r.j.riprovabile).toBe(false);
    expect(r.j.revocaGarmin).toEqual({ stato: "sospesa", tentativiAutomaticiFinoAl: null });
    expect(garmin.richieste.length).toBe(prima);
    const c = deposito.conn.get(UTENTE_A);
    expect(c?.stato).toBe("scollegamento_incerto");
    expect(c?.refresh).not.toBeNull();
    deposito.cancellaUtente(UTENTE_A);
    expect(deposito.esiti.get("persa_in_cascata")).toBe(1);
  });

  it("sito: il cron senza credenziali non chiama Garmin e conta la richiesta; con le credenziali di nuovo la revoca", async () => {
    await collegaA();
    expect(await cancellaDalSito({ config: SPENTA, credenziali: () => null })).toBe("sospesa");
    const prima = garmin.richieste.length;
    orologio.avanza(ORA);
    const senza = await cron(ENV_SENZA_CRED);
    expect(senza.status).toBe(503);
    expect(senza.j.error).toBe("garmin_configurazione_incompleta");
    expect(senza.j.senza_credenziali).toEqual({ righe_in_coda: 0, cancellazioni_in_sospeso: 1 });
    expect(avvisi.filter((a) => a.includes("revoche_garmin_senza_credenziali"))).toHaveLength(1);
    expect(garmin.richieste.length).toBe(prima);
    expect(deposito.conn.get(UTENTE_A)?.refresh).not.toBeNull();
    const con = await cronOrario(1);
    expect(con[0].status).toBe(200);
    expect(garmin.revocheRicevute).toBe(1);
    expect(deposito.conn.get(UTENTE_A)?.stato).toBe("chiusa");
    expect(deposito.revoche.size).toBe(0);
  });
});

// ── M1: pulizia delle scadute sempre ───────────────────────────────────────

describe("M1 pulizia delle righe scadute e avviso: fase separata e protetta", () => {
  it("senza credenziali: nessuna chiamata, la riga resta fino alla scadenza, poi si cancella con l'avviso", async () => {
    await collegaA();
    giuFinoMs = t0 + 30 * GIORNO * 1000;
    await cancellaDallApp();
    deposito.cancellaUtente(UTENTE_A);
    const prima = garmin.richieste.length;
    const risposte = await cronOrario(6 * 24, ENV_SENZA_CRED);
    expect(garmin.richieste.length).toBe(prima);
    expect(deposito.revoche.size).toBe(1);
    expect(risposte.at(-1)?.j.senza_credenziali).toEqual({ righe_in_coda: 1, cancellazioni_in_sospeso: 0 });
    const dopo = await cronOrario(26, ENV_SENZA_CRED);
    expect(deposito.revoche.size).toBe(0);
    expect(deposito.esiti.get("esaurita")).toBe(1);
    const conAllarme = dopo.filter((x) => x.j.allarme === "revoche_esaurite");
    expect(conAllarme).toHaveLength(1);
    expect(conAllarme[0].j.pulizia).toEqual({ esaurite: 1 });
    expect(avvisi.filter((a) => a.includes("revoche_garmin_esaurite"))).toHaveLength(1);
    expect(garmin.richieste.length).toBe(prima);
  });

  it("un'altra fase del cron lancia: la pulizia e l'avviso girano lo stesso, e le altre fasi pure", async () => {
    await collegaA();
    giuFinoMs = t0 + 30 * GIORNO * 1000;
    await cancellaDallApp();
    deposito.cancellaUtente(UTENTE_A);
    deposito.cancellazioniDaRevocare = async () => { throw new Error("db giu' su privacy_consents"); };
    const risposte = await cronOrario(7 * 24 + 2);
    expect(risposte.every((x) => x.status === 500)).toBe(true);
    expect(risposte[0].j.fasi_in_errore).toEqual(["cancellazioni"]);
    // La coda e' stata lavorata comunque (tentativi con backoff).
    expect(deleteGarmin()).toBe(12);
    expect(deposito.revoche.size).toBe(0);
    expect(deposito.esiti.get("esaurita")).toBe(1);
    expect(risposte.filter((x) => x.j.allarme === "revoche_esaurite")).toHaveLength(1);
    expect(avvisi.filter((a) => a.includes("revoche_garmin_esaurite"))).toHaveLength(1);
  });
});

// ── M2: lease del rinnovo ordinario ────────────────────────────────────────

describe("M2 richiesta mentre un rinnovo ordinario tiene la lease", () => {
  const LEASE_ORDINARIO = "0f0f0f0f-0000-4000-8000-00000000000f";

  async function rinnovoOrdinarioInVolo() {
    const acq = await deposito.rinnovoAcquisisci(UTENTE_A, LEASE_ORDINARIO, orologio.ora(), POLITICA.leaseRinnovoS);
    if (acq.esito !== "ok") throw new Error("lease non presa");
    const vecchio = decifra(CHIAVE_FINTA, "k1", "refresh", UTENTE_A, acq.refreshCifrato);
    /** Il rinnovo ordinario finisce: Garmin ruota il refresh, il rinnovo salva con la SUA lease. */
    const completa = async () => {
      const n = await rinnovaToken(garmin.trasporto, { clientId: CLIENT_ID_FINTO, clientSecret: CLIENT_SECRET_FINTO, metodo: "body" }, vecchio);
      const ora = orologio.ora();
      // Firma dell'interfaccia (con `ora`), come la chiama il servizio.
      return (deposito as DepositoGarmin).rinnovoConferma(UTENTE_A, LEASE_ORDINARIO, acq.versioneToken, {
        accessCifrato: cifra(CHIAVE_FINTA, "k1", "access", UTENTE_A, n.accessToken),
        refreshCifrato: cifra(CHIAVE_FINTA, "k1", "refresh", UTENTE_A, n.refreshToken),
        chiaveId: "k1", accessScadeIl: new Date(ora.getTime() + n.expiresIn * 1000), accessDurataS: n.expiresIn,
        refreshScadeIl: new Date(ora.getTime() + n.refreshExpiresIn * 1000),
      }, ora);
    };
    return { completa };
  }

  it("sequenza: lease del rinnovo -> richiesta -> il rinnovo salva -> la richiesta legge i token NUOVI; il refresh ruotato non si perde", async () => {
    await collegaA();
    const ord = await rinnovoOrdinarioInVolo();
    let conferma: string | null = null;
    const attese: number[] = [];
    const attendi = async (ms: number) => {
      attese.push(ms);
      orologio.avanza(ms / 1000);
      if (conferma === null) conferma = await ord.completa();
    };
    giuFinoMs = t0 + ORA * 1000 / 2; // primo tentativo: DELETE giu', la riga resta
    const r = await cancellaDallApp({ extra: { attendi } as Partial<DipendenzeRoute> });
    expect(conferma).toBe("ok");
    expect(attese.length).toBeGreaterThanOrEqual(1);
    expect(r.status).toBe(502);
    expect(deposito.revoche.size).toBe(1);
    deposito.cancellaUtente(UTENTE_A);
    // Access scaduto: il cron rinnova col refresh della RIGA. Se fosse quello
    // vecchio (invalidato dalla rotazione) sarebbe invalid_grant.
    orologio.avanza(25 * ORA);
    await cron();
    expect(deposito.esiti.get("refresh_morto")).toBeUndefined();
    expect(deposito.esiti.get("confermata")).toBe(1);
    expect(garmin.revocheRicevute).toBe(1);
  });

  it("il rinnovo non finisce entro l'attesa: la sua lease resta intatta, la connessione resta in sospeso coi token e il rinnovo salva dopo", async () => {
    await collegaA();
    const ord = await rinnovoOrdinarioInVolo();
    const attendi = async (ms: number) => { orologio.avanza(ms / 1000); };
    const r = await cancellaDallApp({ extra: { attendi } as Partial<DipendenzeRoute> });
    expect(r.status).toBe(502);
    expect(r.j.error).toBe("revoca_remota_incerta");
    const c = deposito.conn.get(UTENTE_A);
    expect(c?.leaseId).toBe(LEASE_ORDINARIO);
    expect(c?.stato).not.toBe("attiva");
    expect(c?.refresh).not.toBeNull();
    expect(deposito.revoche.size).toBe(0);
    expect(await ord.completa()).toBe("ok");
    // Sito: il cron, piu' tardi, la passa alla coda coi token salvati dal rinnovo.
    deposito.cancellazioniRichieste.set(UTENTE_A, orologio.ora());
    await cronOrario(1);
    expect(garmin.revocheRicevute).toBe(1);
    expect(deposito.esiti.get("refresh_morto")).toBeUndefined();
  });

  it("dal cron l'attesa della lease non parte se il residuo non copre piu' rinnovo e DELETE (mutante m10)", async () => {
    await collegaA();
    const ord = await rinnovoOrdinarioInVolo();
    deposito.richiediCancellazione(UTENTE_A, orologio.ora());
    const inizia = deposito.scollegaInizia.bind(deposito);
    deposito.scollegaInizia = async (...a) => { orologio.avanza(11); return inizia(...a); }; // residuo 34 s < 35 s
    const attese: number[] = [];
    const r = await cron(ENV_CRED_SPENTO, async (ms) => { attese.push(ms); orologio.avanza(ms / 1000); });
    expect(r.status).toBe(200);
    expect(attese).toEqual([]);
    expect(r.j.cancellazioni.errori).toBe(1);
    expect(deposito.conn.get(UTENTE_A)?.leaseId).toBe(LEASE_ORDINARIO);
    expect(await ord.completa()).toBe("ok");
    // L'ora dopo il cron la riprende coi token salvati dal rinnovo.
    deposito.scollegaInizia = inizia;
    deposito.cancellazioniRichieste.set(UTENTE_A, orologio.ora());
    await cronOrario(1);
    expect(garmin.revocheRicevute).toBe(1);
    expect(deposito.esiti.get("refresh_morto")).toBeUndefined();
  });
});

// ── M4: 401 sulla DELETE ───────────────────────────────────────────────────

describe("M4 401 sulla DELETE: rinnovo col refresh della riga e un solo nuovo tentativo", () => {
  async function rigaInCoda() {
    await collegaA();
    giuFinoMs = t0 + ORA * 1000 / 2;
    await cancellaDallApp();
    expect(deposito.revoche.size).toBe(1);
    deposito.cancellaUtente(UTENTE_A);
    orologio.avanza(ORA);
  }

  it("401 una volta (access invalidato): rinnovo, nuova DELETE, confermata", async () => {
    await rigaInCoda();
    garmin.guasti.set(GARMIN_REGISTRATION_URL, [{ status: 401 }]);
    const [d0, r0] = [deleteGarmin(), rinnoviGarmin()];
    const r = await cron();
    expect(r.status).toBe(200);
    expect(rinnoviGarmin() - r0).toBe(1);
    expect(deleteGarmin() - d0).toBe(2);
    expect(deposito.revoche.size).toBe(0);
    expect(garmin.revocheRicevute).toBe(1);
    expect(deposito.esiti.get("confermata")).toBe(1);
    expect(deposito.esiti.get("gia_deregistrata")).toBeUndefined();
  });

  it("401 anche dopo il rinnovo: chiusa come gia' deregistrata, un solo rinnovo e due DELETE", async () => {
    await rigaInCoda();
    garmin.guasti.set(GARMIN_REGISTRATION_URL, [{ status: 401 }, { status: 401 }]);
    const [d0, r0] = [deleteGarmin(), rinnoviGarmin()];
    await cron();
    expect(rinnoviGarmin() - r0).toBe(1);
    expect(deleteGarmin() - d0).toBe(2);
    expect(deposito.revoche.size).toBe(0);
    expect(deposito.esiti.get("gia_deregistrata")).toBe(1);
  });

  it("404: chiusa come gia' deregistrata senza rinnovo", async () => {
    await rigaInCoda();
    garmin.guasti.set(GARMIN_REGISTRATION_URL, [{ status: 404 }]);
    const r0 = rinnoviGarmin();
    await cron();
    expect(rinnoviGarmin()).toBe(r0);
    expect(deposito.esiti.get("gia_deregistrata")).toBe(1);
  });

  it("401 col refresh della riga gia' scaduto: niente rinnovo, chiusa come refresh scaduto", async () => {
    garmin.durataRefreshS = 2 * ORA;
    await rigaInCoda();
    orologio.avanza(2 * ORA); // access ancora fresco, refresh scaduto
    garmin.guasti.set(GARMIN_REGISTRATION_URL, [{ status: 401 }]);
    const r0 = rinnoviGarmin();
    await cron();
    expect(rinnoviGarmin()).toBe(r0);
    expect(deposito.revoche.size).toBe(0);
    expect(deposito.esiti.get("refresh_scaduto")).toBe(1);
    expect(deposito.esiti.get("gia_deregistrata")).toBeUndefined();
  });

  it("budget: dopo il rinnovo per il 401 la seconda DELETE parte solo se il residuo la copre (mutante m15)", async () => {
    await rigaInCoda();
    garmin.guasti.set(GARMIN_REGISTRATION_URL, [{ status: 401 }]);
    // DELETE 10 s (residuo 35 s: il rinnovo parte), token 15 s, salvataggio 1 s: restano 19 s < 20 s.
    costoMs = (x) => (x.url === GARMIN_REGISTRATION_URL ? 10_000 : x.url === GARMIN_TOKEN_URL ? POLITICA.timeoutHttpMs : 0);
    const salva = deposito.revocaRinnovata.bind(deposito);
    deposito.revocaRinnovata = async (...a) => { orologio.avanza(1); return salva(...a); };
    const [d0, r0] = [deleteGarmin(), rinnoviGarmin()];
    const tentativiPrima = righe()[0].tentativi;
    const r = await cron();
    expect(r.status).toBe(200);
    expect(rinnoviGarmin() - r0).toBe(1);
    expect(deleteGarmin() - d0).toBe(1);
    expect(r.j.interruzione).toBe("tempo");
    expect(deposito.revoche.size).toBe(1);
    expect(righe()[0].tentativi).toBe(tentativiPrima);
    // L'ora dopo: il rinnovo salvato sulla riga basta, una DELETE e confermata.
    costoMs = () => 0;
    await cronOrario(1);
    expect(deposito.esiti.get("confermata")).toBe(1);
  });

  it("401 su un access appena rinnovato nello stesso tentativo: niente secondo rinnovo, chiusa", async () => {
    await rigaInCoda();
    orologio.avanza(25 * ORA); // access scaduto: il tentativo rinnova per primo
    garmin.guasti.set(GARMIN_REGISTRATION_URL, [{ status: 401 }]);
    const [d0, r0] = [deleteGarmin(), rinnoviGarmin()];
    await cron();
    expect(rinnoviGarmin() - r0).toBe(1);
    expect(deleteGarmin() - d0).toBe(1);
    expect(deposito.esiti.get("gia_deregistrata")).toBe(1);
  });
});

// ── M5: JWT di sessione del browser ────────────────────────────────────────

describe("M5 la route DELETE accetta il JWT di sessione del browser (stesso controllo delle altre route)", () => {
  const SUPABASE = "https://progetto-finto.supabase.co";
  const ANON = "anon-finta-solo-test";
  const SEGRETO_JWT = "segreto-jwt-di-prova-solo-test-0123456789abcdef";
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const firma = (claims: Record<string, unknown>, segreto = SEGRETO_JWT) => {
    const testa = `${b64({ alg: "HS256", typ: "JWT" })}.${b64(claims)}`;
    return `${testa}.${crypto.createHmac("sha256", segreto).update(testa).digest("base64url")}`;
  };
  /** Claim di una sessione del browser (supabase-js, `auth.getSession()`). */
  const sessione = (exp = Math.floor(Date.now() / 1000) + 3600) => ({
    sub: UTENTE_A, aud: "authenticated", role: "authenticated", exp, iat: exp - 3600,
    session_id: "5e551011-0000-4000-8000-000000000005", aal: "aal1", is_anonymous: false,
  });
  let verifiche: string[];

  /** Supabase Auth finto: GET /auth/v1/user verifica firma HS256, scadenza e ruolo, come GoTrue. */
  function authFinto() {
    verifiche = [];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url !== `${SUPABASE}/auth/v1/user`) throw new Error("nessuna rete");
      const h = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
      const tok = /^Bearer (.+)$/.exec(h.get("authorization") ?? "")?.[1] ?? "";
      const [t, p, s] = tok.split(".");
      const giusta = s !== undefined && crypto.timingSafeEqual(
        Buffer.from(crypto.createHmac("sha256", SEGRETO_JWT).update(`${t}.${p}`).digest("base64url")),
        Buffer.from(s.padEnd(43, "x").slice(0, 43)));
      const claims = giusta ? JSON.parse(Buffer.from(p, "base64url").toString()) as Record<string, any> : null;
      const valida = h.get("apikey") === ANON && claims !== null && claims.exp > Date.now() / 1000 &&
        claims.aud === "authenticated" && claims.role === "authenticated";
      verifiche.push(valida ? "ok" : "rifiutato");
      if (!valida) return new Response(JSON.stringify({ code: 403, error_code: "bad_jwt", msg: "invalid JWT" }), { status: 403 });
      return new Response(JSON.stringify({
        id: claims.sub, aud: "authenticated", role: "authenticated", email: null, app_metadata: {}, user_metadata: {},
        created_at: "2026-10-01T00:00:00Z",
      }), { status: 200, headers: { "content-type": "application/json" } });
    }));
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", SUPABASE);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", ANON);
  }

  /** Il browser: l'helper della pagina, con la route vera e il controllo del token di produzione. */
  async function dalBrowser(jwt: string, config: GarminConfig) {
    const autentica = dipendenzeGarmin(() => { throw new Error("client admin non serve qui"); }).autentica;
    const deps = depsRoute({ config, extra: { autentica } });
    const f = async (u: string, init: RequestInit) => gestisciScollegamento(new Request(new URL(u, "https://www.fitmesh.fit"), init), deps);
    return revocaGarminAllaRichiestaDiCancellazione(jwt, { fetch: f as unknown as typeof fetch });
  }

  it.each([["acceso", configFinta()], ["spento", SPENTA]] as const)("flag %s: JWT firmato di sessione accettato, revoca fatta", async (_n, config) => {
    await collegaA();
    authFinto();
    deposito.richiediCancellazione(UTENTE_A, orologio.ora());
    expect(await dalBrowser(firma(sessione()), config)).toBe("completata");
    expect(verifiche).toEqual(["ok"]);
    expect(garmin.revocheRicevute).toBe(1);
  });

  it("firma sbagliata o sessione scaduta: 401, nessuna chiamata a Garmin, connessione intatta", async () => {
    await collegaA();
    authFinto();
    deposito.richiediCancellazione(UTENTE_A, orologio.ora());
    const prima = garmin.richieste.length;
    expect(await dalBrowser(firma(sessione(), "altro-segreto-non-valido-0000000000000000"), configFinta())).toBe("non_raggiunta");
    expect(await dalBrowser(firma(sessione(Math.floor(Date.now() / 1000) - 10)), configFinta())).toBe("non_raggiunta");
    expect(verifiche).toEqual(["rifiutato", "rifiutato"]);
    expect(garmin.richieste.length).toBe(prima);
    expect(deposito.conn.get(UTENTE_A)?.refresh).not.toBeNull();
  });
});
