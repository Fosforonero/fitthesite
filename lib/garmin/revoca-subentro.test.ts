/**
 * 193 (28/11/2026, mandato di Matteo): prima di togliere il passo
 * cancellazioni dal cron giornaliero `garmin-cancellazioni`, si prova che la
 * coda e il cron ORARIO `garmin-revoche` coprono da soli tutti i casi, a
 * GARMIN_DIRECT_ENABLED acceso e spento:
 *  (a) richiesta di cancellazione dal sito la cui chiamata del browser non e'
 *      arrivata: il cron orario la passa alla coda (`accodaCancellazioniInSospeso`)
 *      e la revoca;
 *  (b) stati gia' presenti al momento del deploy: righe in coda, connessioni
 *      `scollegamento_incerto` (anche «sospesa»), `scollegamento_in_corso`
 *      (ferma o in volo), `revocata`;
 *  (c) Garmin giu' e poi di nuovo su, anche oltre la cascata delle 24 ore.
 * Qui il cron giornaliero non gira MAI: se una prova passa, la coda basta.
 *
 * Tutto in memoria, Garmin finto, `fetch` spento.
 */
import crypto from "node:crypto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { revocaGarminAllaRichiestaDiCancellazione } from "./cancellazione-sito";
import { GARMIN_REGISTRATION_URL, GARMIN_TOKEN_URL, POLITICA, type GarminConfig } from "./config";
import { gestisciCronCancellazioni, gestisciCronRevoche } from "./cron";
import { casuale43 } from "./cripto";
import { DepositoMemoria } from "./deposito-memoria";
import { gestisciScollegamento, type DipendenzeRoute } from "./http";
import { revocaPerCancellazioneAccount } from "./revoche";
import {
  CHIAVE_FINTA, CLIENT_ID_FINTO, CLIENT_SECRET_FINTO, GARMIN_UTENTE_1, GarminFinto, JWT_A, Orologio, UTENTE_A,
  SENTINELLA_UPSTREAM, collegaDiretto, configFinta, dipendenzeFinte, richiesta, utenteSintetico,
} from "./prova-sintetica";
import type { ConfigCompleta, DipendenzeServizio } from "./servizio";
import { ErroreTrasporto, type RichiestaGarmin, type RispostaGarmin } from "./trasporto";

const ORA = 3600;
const GIORNO = 86_400;
const SEGRETO = "cron-segreto-finto-subentro";
const CRED = {
  CRON_SECRET: SEGRETO,
  GARMIN_CLIENT_ID: CLIENT_ID_FINTO,
  GARMIN_CLIENT_SECRET: CLIENT_SECRET_FINTO,
  GARMIN_TOKEN_ENC_KEY: CHIAVE_FINTA.toString("base64"),
};
const SPENTA: GarminConfig = { enabled: false };

let garmin: GarminFinto;
let deposito: DepositoMemoria;
let orologio: Orologio;
let sd: DipendenzeServizio;
let avvisi: string[];
/** Fino a quando (ms) Garmin e' giu': token endpoint e DELETE registration. */
let giuFinoMs = 0;
let t0: number;

const trasporto = async (r: RichiestaGarmin): Promise<RispostaGarmin> => {
  if (orologio.ora().getTime() < giuFinoMs && (r.url === GARMIN_REGISTRATION_URL || r.url === GARMIN_TOKEN_URL)) {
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
  sd = {
    config: configFinta() as ConfigCompleta, deposito, trasporto, ora: orologio.ora,
    casuale: casuale43, uuid: () => crypto.randomUUID(),
  };
  avvisi = [];
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("nessuna rete"); }));
  for (const m of ["log", "info", "debug", "error"] as const) vi.spyOn(console, m).mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation((...a: unknown[]) => { avvisi.push(a.map(String).join(" ")); });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const collegaA = () => collegaDiretto(sd, garmin, UTENTE_A, GARMIN_UTENTE_1);
const deleteGarmin = () => garmin.richieste.filter((r) => r.url === GARMIN_REGISTRATION_URL).length;
const conn = () => deposito.conn.get(UTENTE_A);

function depsRoute(o: { config?: GarminConfig; credenziali?: () => ReturnType<typeof configFinta> | null } = {}): DipendenzeRoute {
  const { deps } = dipendenzeFinte({ garmin, deposito, orologio, config: o.config, credenziali: o.credenziali as never });
  return { ...deps, trasporto };
}

for (const flag of ["true", "false"] as const) {
  const env = { ...CRED, GARMIN_DIRECT_ENABLED: flag };
  /** Config della route coerente col flag del cron. */
  const configRoute = flag === "true" ? undefined : SPENTA;

  async function cron() {
    const r = await gestisciCronRevoche(new Request("https://www.fitmesh.fit/api/cron/garmin-revoche", {
      headers: { authorization: `Bearer ${SEGRETO}` },
    }), {
      env, creaAdmin: () => { throw new Error("deposito iniettato"); }, creaDeposito: () => deposito,
      trasporto, ora: orologio.ora, adessoMs: () => orologio.ora().getTime(),
    });
    return { status: r.status, j: (await r.json()) as Record<string, any> };
  }
  async function cronOrario(ore: number) {
    const out: { status: number; j: Record<string, any> }[] = [];
    for (let i = 0; i < ore; i += 1) {
      orologio.avanza(ORA);
      out.push(await cron());
    }
    return out;
  }
  function revocataDavvero() {
    expect(garmin.revocheRicevute).toBe(1);
    expect(conn()?.stato).toBe("chiusa");
    expect(conn()?.refresh).toBeNull();
    expect(deposito.revoche.size).toBe(0);
    expect(deposito.esiti.get("confermata")).toBe(1);
    expect(deposito.esiti.get("persa_in_cascata")).toBeUndefined();
  }

  describe(`GARMIN_DIRECT_ENABLED=${flag}: (a) richiesta dal sito senza la chiamata del browser`, () => {
    it("Garmin su: il primo cron orario la passa alla coda e la revoca", async () => {
      await collegaA();
      deposito.richiediCancellazione(UTENTE_A, orologio.ora()); // solo il trigger su privacy_consents
      expect(conn()?.stato).toBe("scollegamento_incerto");
      const [r] = await cronOrario(1);
      expect(r.status).toBe(200);
      expect(r.j.cancellazioni).toMatchObject({ richieste: 1, completate: 1, errori: 0 });
      revocataDavvero();
    });

    it("(c) Garmin giu' per 30 ore: in coda alla prima ora, la cascata a 24 ore non la perde, revoca quando Garmin torna", async () => {
      await collegaA();
      giuFinoMs = t0 + 30 * ORA * 1000;
      deposito.richiediCancellazione(UTENTE_A, orologio.ora());
      const [primo] = await cronOrario(1);
      expect(primo.j.cancellazioni).toMatchObject({ richieste: 1, in_coda: 1 });
      expect(deposito.revoche.size).toBe(1);
      expect(conn()?.stato).toBe("chiusa"); // token solo sulla riga, non sulla connessione
      await cronOrario(23);
      deposito.cancellaUtente(UTENTE_A); // gdpr_process_deletions a 24 ore
      expect(deposito.revoche.size).toBe(1);
      expect(garmin.revocheRicevute).toBe(0);
      await cronOrario(24);
      expect(garmin.revocheRicevute).toBe(1);
      expect(deposito.revoche.size).toBe(0);
      expect(deposito.esiti.get("confermata")).toBe(1);
      expect(deposito.esiti.get("refresh_morto")).toBeUndefined();
      expect(deposito.esiti.get("persa_in_cascata")).toBeUndefined();
    });

    it("(c) Garmin giu' per piu' di 7 giorni: la riga scade, si cancella con un avviso, nessuna chiamata dopo", async () => {
      await collegaA();
      giuFinoMs = t0 + 30 * GIORNO * 1000;
      deposito.richiediCancellazione(UTENTE_A, orologio.ora());
      await cronOrario(1);
      deposito.cancellaUtente(UTENTE_A);
      const risposte = await cronOrario(7 * 24 + 2);
      expect(deposito.revoche.size).toBe(0);
      expect(deposito.esiti.get("esaurita")).toBe(1);
      expect(risposte.filter((x) => x.j.allarme === "revoche_esaurite")).toHaveLength(1);
      expect(avvisi.filter((a) => a.includes("revoche_garmin_esaurite"))).toHaveLength(1);
      const dopo = deleteGarmin();
      giuFinoMs = 0;
      await cronOrario(24);
      expect(deleteGarmin()).toBe(dopo);
      expect(garmin.revocheRicevute).toBe(0);
    });
  });

  describe(`GARMIN_DIRECT_ENABLED=${flag}: (b) stati gia' presenti al momento del deploy`, () => {
    it("riga gia' in coda (Garmin giu' alla richiesta dell'app, account gia' cancellato): il cron la revoca", async () => {
      await collegaA();
      giuFinoMs = t0 + 2 * ORA * 1000;
      const res = await gestisciScollegamento(
        richiesta("DELETE", "/api/v1/garmin/connection", JWT_A, { motivo: "cancellazione_account" }),
        depsRoute({ config: configRoute }));
      expect(res.status).toBe(502);
      expect(deposito.revoche.size).toBe(1);
      deposito.cancellaUtente(UTENTE_A);
      await cronOrario(4);
      expect(garmin.revocheRicevute).toBe(1);
      expect(deposito.revoche.size).toBe(0);
      expect(deposito.esiti.get("confermata")).toBe(1);
    });

    it("`scollegamento_incerto` lasciata da un tentativo vecchio (token sulla connessione): il cron la revoca", async () => {
      await collegaA();
      deposito.cancellazioniRichieste.set(UTENTE_A, orologio.ora());
      const c = conn()!;
      c.stato = "scollegamento_incerto";
      c.ultimoErrore = "revoca_remota_incerta";
      c.scollegamentoIniziatoIl = orologio.ora();
      orologio.avanza(5 * ORA);
      const [r] = await cronOrario(1);
      expect(r.status).toBe(200);
      expect(r.j.cancellazioni).toMatchObject({ richieste: 1, completate: 1 });
      revocataDavvero();
    });

    it("«sospesa» (richiesta dal sito senza credenziali): con le credenziali il cron la revoca", async () => {
      await collegaA();
      deposito.richiediCancellazione(UTENTE_A, orologio.ora());
      const deps = depsRoute({ config: SPENTA, credenziali: () => null });
      const f = async (u: string, init: RequestInit) => gestisciScollegamento(
        new Request(new URL(u, "https://www.fitmesh.fit"), init), deps);
      expect(await revocaGarminAllaRichiestaDiCancellazione(JWT_A, { fetch: f as unknown as typeof fetch })).toBe("sospesa");
      expect(conn()?.stato).toBe("scollegamento_incerto");
      expect(conn()?.refresh).not.toBeNull();
      expect(deleteGarmin()).toBe(0);
      await cronOrario(1);
      revocataDavvero();
    });

    it("`scollegamento_in_corso` ferma (funzione morta prima del deploy, lease scaduta): il cron la riprende e la revoca", async () => {
      await collegaA();
      deposito.cancellazioniRichieste.set(UTENTE_A, orologio.ora());
      const c = conn()!;
      c.stato = "scollegamento_in_corso";
      c.scollegamentoIniziatoIl = orologio.ora();
      c.leaseId = crypto.randomUUID();
      c.leaseScadeIl = new Date(orologio.ora().getTime() + POLITICA.leaseRinnovoS * 1000);
      orologio.avanza(2 * ORA);
      const [r] = await cronOrario(1);
      expect(r.j.cancellazioni).toMatchObject({ richieste: 1, completate: 1, errori: 0 });
      revocataDavvero();
    });

    it("`scollegamento_in_corso` in volo (meno dello stallo): non si tocca, nessuna chiamata; l'ora dopo si revoca", async () => {
      await collegaA();
      deposito.cancellazioniRichieste.set(UTENTE_A, orologio.ora());
      orologio.avanza(ORA);
      const c = conn()!;
      c.stato = "scollegamento_in_corso";
      c.scollegamentoIniziatoIl = orologio.ora();
      const r = await cron(); // stesso istante: dentro i 60 s di stallo
      expect(r.status).toBe(200);
      expect(r.j.cancellazioni).toMatchObject({ richieste: 1, errori: 1 });
      expect(deleteGarmin()).toBe(0);
      expect(conn()?.refresh).not.toBeNull();
      await cronOrario(1);
      revocataDavvero();
    });

    it("`revocata` (token gia' distrutti): chiusa senza chiamare Garmin, nessuna riga", async () => {
      await collegaA();
      deposito.cancellazioniRichieste.set(UTENTE_A, orologio.ora());
      const c = conn()!;
      c.stato = "revocata";
      c.access = null;
      c.refresh = null;
      const [r] = await cronOrario(1);
      expect(r.j.cancellazioni).toMatchObject({ richieste: 1, non_possibili: 1 });
      expect(deleteGarmin()).toBe(0);
      expect(conn()?.stato).toBe("chiusa");
      expect(deposito.revoche.size).toBe(0);
    });

    it("guardia: un «Disconnetti» incerto SENZA richiesta di cancellazione non lo tocca il cron (resta il «Riprova»)", async () => {
      await collegaA();
      const c = conn()!;
      c.stato = "scollegamento_incerto";
      c.ultimoErrore = "revoca_remota_incerta";
      await cronOrario(3);
      expect(deleteGarmin()).toBe(0);
      expect(conn()?.stato).toBe("scollegamento_incerto");
      expect(conn()?.refresh).not.toBeNull();
      expect(deposito.revoche.size).toBe(0);
    });
  });
}

// ── Dopo la rimozione: il cron giornaliero non lavora piu' le cancellazioni ──

describe("cron giornaliero garmin-cancellazioni: solo il rinnovo programmato, niente cancellazioni", () => {
  async function giornaliero(flag: string) {
    const r = await gestisciCronCancellazioni(new Request("https://www.fitmesh.fit/api/cron/garmin-cancellazioni", {
      headers: { authorization: `Bearer ${SEGRETO}` },
    }), {
      env: { ...CRED, GARMIN_DIRECT_ENABLED: flag }, creaAdmin: () => { throw new Error("deposito iniettato"); },
      creaDeposito: () => deposito, trasporto, ora: orologio.ora, adessoMs: () => orologio.ora().getTime(),
    });
    return { status: r.status, j: (await r.json()) as Record<string, any> };
  }

  it.each(["true", "false"])("flag %s: una cancellazione in sospeso resta alla coda oraria (nessuna DELETE, token intatti)", async (flag) => {
    await collegaA();
    deposito.richiediCancellazione(UTENTE_A, orologio.ora());
    orologio.avanza(ORA);
    const d = await giornaliero(flag);
    expect(d.status).toBe(200);
    expect(Object.keys(d.j)).toEqual(["rinnovi"]);
    expect(deleteGarmin()).toBe(0);
    expect(conn()?.stato).toBe("scollegamento_incerto");
    expect(conn()?.refresh).not.toBeNull();
    // Poi il cron orario fa il suo lavoro.
    const r = await gestisciCronRevoche(new Request("https://www.fitmesh.fit/api/cron/garmin-revoche", {
      headers: { authorization: `Bearer ${SEGRETO}` },
    }), {
      env: { ...CRED, GARMIN_DIRECT_ENABLED: flag }, creaAdmin: () => { throw new Error("deposito iniettato"); },
      creaDeposito: () => deposito, trasporto, ora: orologio.ora, adessoMs: () => orologio.ora().getTime(),
    });
    expect(r.status).toBe(200);
    expect(garmin.revocheRicevute).toBe(1);
    expect(conn()?.stato).toBe("chiusa");
  });

  it("flag acceso: non legge nemmeno l'elenco delle cancellazioni (deposito SQL, rpc finta)", async () => {
    const chiamate: string[] = [];
    const rpc = vi.fn(async (fn: string) => {
      chiamate.push(fn);
      if (fn === "garmin_rinnovi_in_scadenza") return { data: { esito: "ok", utenti: [] }, error: null };
      throw new Error(`rpc inattesa ${fn}`);
    });
    const r = await gestisciCronCancellazioni(new Request("https://www.fitmesh.fit/api/cron/garmin-cancellazioni", {
      headers: { authorization: `Bearer ${SEGRETO}` },
    }), { env: { ...CRED, GARMIN_DIRECT_ENABLED: "true" }, creaAdmin: () => ({ rpc }) });
    expect(r.status).toBe(200);
    expect(chiamate).toEqual(["garmin_rinnovi_in_scadenza"]);
  });
});

// ── Prove passate dal cron giornaliero alla coda (28/11/2026) ──────────────
// Prima: rinnovo-errori «cancellazione nel cron con 401 sul rinnovo» e rinnovo-minori m4
// «interruttore dei rifiuti del client nelle cancellazioni». Stessa proprieta', sulla coda.

describe("rifiuti del client nella coda: token conservati, nessuna perdita, revoca quando il segreto e' giusto", () => {
  async function righeConAccessScaduto(n: number) {
    const utenti = Array.from({ length: n }, (_, i) => utenteSintetico(i + 1));
    for (const [i, u] of utenti.entries()) {
      await collegaDiretto(sd, garmin, u, `garmin-finto-subentro-${i}`);
      garmin.guasti.set(GARMIN_REGISTRATION_URL, ["timeout"]);
      const r = await revocaPerCancellazioneAccount({ ...sd, deposito }, u);
      expect(r.revocaGarmin.stato).toBe("in_corso");
      deposito.cancellaUtente(u);
    }
    expect(deposito.revoche.size).toBe(n);
    orologio.avanza(GIORNO + ORA); // access scaduti: serve il rinnovo col refresh della riga
    return utenti;
  }
  async function cronCon(env: Record<string, string>) {
    const r = await gestisciCronRevoche(new Request("https://www.fitmesh.fit/api/cron/garmin-revoche", {
      headers: { authorization: `Bearer ${SEGRETO}` },
    }), {
      env, creaAdmin: () => { throw new Error("deposito iniettato"); }, creaDeposito: () => deposito,
      trasporto, ora: orologio.ora, adessoMs: () => orologio.ora().getTime(),
    });
    return { status: r.status, testo: await r.text() };
  }
  const rinnovi = () => garmin.richieste.filter((r) => r.url === GARMIN_TOKEN_URL && r.body?.includes("refresh_token")).length;
  const refreshRighe = () => [...deposito.revoche.values()].map((x) => x.refresh).sort();

  it.each(["true", "false"])("flag %s, segreto ruotato: due rifiuti, poi il lotto si ferma; righe e refresh intatti; poi revoca", async (flag) => {
    await righeConAccessScaduto(3);
    const prima = refreshRighe();
    const [d0, r0] = [deleteGarmin(), rinnovi()];
    const ruotato = await cronCon({ ...CRED, GARMIN_DIRECT_ENABLED: flag, GARMIN_CLIENT_SECRET: "segreto-ruotato-finto" });
    expect(ruotato.status).toBe(200);
    const j = JSON.parse(ruotato.testo) as Record<string, any>;
    expect(j.interruzione).toBe("client_rifiutato");
    expect(j.coda).toMatchObject({ prese: POLITICA.rifiutiClientPerFermare, rinviate: POLITICA.rifiutiClientPerFermare });
    expect(rinnovi() - r0).toBe(POLITICA.rifiutiClientPerFermare);
    expect(deleteGarmin() - d0).toBe(0);
    expect(deposito.revoche.size).toBe(3);
    expect(refreshRighe()).toEqual(prima);
    expect(ruotato.testo).not.toContain(SENTINELLA_UPSTREAM);
    // Segreto corretto. Le due rifiutate hanno contato un tentativo (il secondo): backoff di 2 ore.
    orologio.avanza(2 * ORA);
    const ok = await cronCon({ ...CRED, GARMIN_DIRECT_ENABLED: flag });
    expect(ok.status).toBe(200);
    expect(deposito.revoche.size).toBe(0);
    expect(garmin.revocheRicevute).toBe(3);
    expect(deposito.esiti.get("confermata")).toBe(3);
    expect(deposito.esiti.get("refresh_morto")).toBeUndefined();
  });

  it("un solo rifiuto del client non ferma le altre righe; quella rifiutata resta e si revoca dopo", async () => {
    await righeConAccessScaduto(3);
    garmin.guasti.set(GARMIN_TOKEN_URL, [{ status: 401, corpo: JSON.stringify({ error: "invalid_client" }) }]);
    const r = await cronCon({ ...CRED, GARMIN_DIRECT_ENABLED: "false" });
    const j = JSON.parse(r.testo) as Record<string, any>;
    expect(j.coda).toMatchObject({ prese: 3, confermate: 2, rinviate: 1 });
    expect(j.interruzione).toBe("nessuna");
    expect(deposito.revoche.size).toBe(1);
    orologio.avanza(2 * ORA); // secondo tentativo contato: backoff di 2 ore
    await cronCon({ ...CRED, GARMIN_DIRECT_ENABLED: "false" });
    expect(deposito.revoche.size).toBe(0);
    expect(garmin.revocheRicevute).toBe(3);
  });
});
