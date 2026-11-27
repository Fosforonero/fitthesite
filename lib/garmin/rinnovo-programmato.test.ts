/**
 * 193 (27/11/2026): rinnovo PROGRAMMATO dei token Garmin.
 *
 * Fonte: Garmin Connect Developer Program, OAuth2 PKCE 2.0 (riservata, testo in
 * stato-lavoro/193/garmin-193/log/oauth2-pkce-2.0-privata.txt) §2 «Access Token
 * Request» (`expires_in` 86400, `refresh_token_expires_in` 7775998, margine di
 * almeno 600 s) e §3 «Refresh Token»: «Refresh tokens expire three months after
 * they are created, so they must be refreshed for an application to maintain
 * access [...] We return a new refresh token every time you get a new access
 * token». La PDF pubblica
 * https://developerportal.garmin.com/sites/default/files/OAuth2PKCE.pdf
 * («Refresh Token») dice lo stesso.
 *
 * Senza un rinnovo proattivo, dopo 90 giorni senza chiamate il «Disconnetti»
 * non puo' piu' fare il DELETE registration (§6): la registrazione resterebbe
 * attiva presso Garmin. Il rinnovo gira nel cron gia' esistente
 * `garmin-cancellazioni` (una volta al giorno), solo a GARMIN_DIRECT_ENABLED
 * acceso, e rinnova chi ha il refresh in scadenza entro la soglia.
 *
 * Garmin finto, deposito in memoria, nessuna rete (fetch spento).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { gestisciCronCancellazioni } from "./cron";
import { GARMIN_TOKEN_URL, POLITICA } from "./config";
import { DepositoMemoria } from "./deposito-memoria";
import { gestisciAvvio, gestisciCallbackGarmin, gestisciCompletamento, gestisciStato, type DipendenzeRoute } from "./http";
import {
  CHIAVE_FINTA, CLIENT_ID_FINTO, CLIENT_SECRET_FINTO, GARMIN_UTENTE_1, GARMIN_UTENTE_2, GarminFinto,
  JWT_A, JWT_B, Orologio, SENTINELLA_UPSTREAM, UTENTE_A, UTENTE_B, deepLinkDaPagina, dipendenzeFinte, richiesta,
} from "./prova-sintetica";
import { rinnovaRefreshInScadenza, type DipendenzeServizio } from "./servizio";

const GIORNO = 86_400;
const SEGRETO = "cron-segreto-finto-rinnovo";
const ENV_ON = {
  CRON_SECRET: SEGRETO,
  GARMIN_DIRECT_ENABLED: "true",
  GARMIN_CLIENT_ID: CLIENT_ID_FINTO,
  GARMIN_CLIENT_SECRET: CLIENT_SECRET_FINTO,
  GARMIN_TOKEN_ENC_KEY: CHIAVE_FINTA.toString("base64"),
};
const cronReq = () => new Request("https://www.fitmesh.fit/api/cron/garmin-cancellazioni", {
  headers: { authorization: `Bearer ${SEGRETO}` },
});

let garmin: GarminFinto;
let deposito: DepositoMemoria;
let orologio: Orologio;
let deps: DipendenzeRoute;
let uscita: string[];

beforeEach(() => {
  garmin = new GarminFinto();
  garmin.utente(GARMIN_UTENTE_1);
  garmin.utente(GARMIN_UTENTE_2);
  ({ deps, deposito, orologio } = dipendenzeFinte({ garmin }));
  uscita = [];
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("nessuna rete"); }));
  for (const m of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => { uscita.push(a.map(String).join(" ")); });
  }
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function collega(jwt = JWT_A, garminUser = GARMIN_UTENTE_1) {
  const avvio = (await (await gestisciAvvio(richiesta("POST", "/api/v1/garmin/connection/start", jwt, {}), deps)).json()) as {
    authorizeUrl: string;
  };
  const link = await deepLinkDaPagina(await gestisciCallbackGarmin(new Request(garmin.autorizza(avvio.authorizeUrl, garminUser)), deps));
  const r = await gestisciCompletamento(
    richiesta("POST", "/api/v1/garmin/connection/complete", jwt, { ritorno: link.searchParams.get("ritorno") }), deps);
  expect(r.status).toBe(200);
}

/** Il cron reale `garmin-cancellazioni`, con il deposito in memoria e il Garmin finto. */
function cron(env: Record<string, string | undefined> = ENV_ON) {
  return gestisciCronCancellazioni(cronReq(), {
    env,
    creaAdmin: () => { throw new Error("il client service_role non serve: deposito iniettato"); },
    creaDeposito: () => deposito,
    trasporto: garmin.trasporto,
    ora: orologio.ora,
  });
}

const rinnoviChiesti = () =>
  garmin.richieste.filter((r) => r.url === GARMIN_TOKEN_URL && new URLSearchParams(r.body ?? "").get("grant_type") === "refresh_token");

function nessunaFuga(testi: string[]) {
  const tutto = [...testi, ...uscita].join("\n");
  for (const s of [...garmin.segretiEmessi, CLIENT_SECRET_FINTO, SENTINELLA_UPSTREAM, GARMIN_UTENTE_1, GARMIN_UTENTE_2]) {
    expect(tutto, "fuga di un valore sintetico riservato").not.toContain(s);
  }
}

describe("rinnovo programmato nel cron garmin-cancellazioni (OAuth2 PKCE 2.0 §3)", () => {
  it("la soglia e' di 14 giorni: ~14 tentativi giornalieri prima dei 90 giorni del refresh", () => {
    expect(POLITICA.sogliaRinnovoRefreshS).toBe(14 * GIORNO);
  });

  it("refresh a 10 giorni dalla scadenza: rinnovato UNA volta; il giorno dopo nessuna chiamata", async () => {
    await collega();
    // Valori copiati: la riga in memoria e' lo stesso oggetto che il rinnovo aggiorna.
    const versionePrima = deposito.conn.get(UTENTE_A)!.versioneToken;
    const refreshPrima = deposito.conn.get(UTENTE_A)!.refreshScadeIl!.getTime();
    orologio.avanza(80 * GIORNO);

    const r = await cron();
    expect(r.status).toBe(200);
    const j = (await r.json()) as Record<string, any>;
    expect(j.rinnovi).toMatchObject({ candidati: 1, rinnovati: 1, riautorizzazione: 0, errori: 0 });
    expect(rinnoviChiesti()).toHaveLength(1);
    const dopo = deposito.conn.get(UTENTE_A)!;
    expect(dopo.stato).toBe("attiva");
    expect(dopo.versioneToken).toBe(versionePrima + 1);
    // Nuovo refresh: 90 giorni da OGGI (rotazione, §3).
    expect(dopo.refreshScadeIl!.getTime()).toBe(orologio.ora().getTime() + garmin.durataRefreshS * 1000);
    expect(dopo.refreshScadeIl!.getTime()).toBeGreaterThan(refreshPrima);
    expect(dopo.leaseId).toBeNull();

    orologio.avanza(GIORNO);
    const r2 = (await (await cron()).json()) as Record<string, any>;
    expect(r2.rinnovi).toMatchObject({ candidati: 0, rinnovati: 0 });
    expect(rinnoviChiesti()).toHaveLength(1);
    nessunaFuga([JSON.stringify(j), JSON.stringify(r2)]);
  });

  it("refresh lontano dalla scadenza (20 giorni di vita): nessun rinnovo, nessuna chiamata", async () => {
    await collega();
    orologio.avanza(20 * GIORNO);
    const j = (await (await cron()).json()) as Record<string, any>;
    expect(j.rinnovi).toMatchObject({ candidati: 0, rinnovati: 0 });
    expect(rinnoviChiesti()).toHaveLength(0);
  });

  it("due esecuzioni CONCORRENTI del cron: un solo rinnovo presso Garmin (lease)", async () => {
    await collega();
    orologio.avanza(80 * GIORNO);
    garmin.ritardoTokenMs = 40;
    const [a, b] = await Promise.all([cron(), cron()]);
    const ja = (await a.json()) as Record<string, any>;
    const jb = (await b.json()) as Record<string, any>;
    expect(rinnoviChiesti()).toHaveLength(1);
    expect(ja.rinnovi.rinnovati + jb.rinnovi.rinnovati).toBe(1);
    expect(ja.rinnovi.occupati + jb.rinnovi.occupati + ja.rinnovi.non_necessari + jb.rinnovi.non_necessari).toBe(1);
    expect(deposito.conn.get(UTENTE_A)).toMatchObject({ stato: "attiva", leaseId: null });
  });

  it("elenco letto PRIMA del rinnovo di un'altra esecuzione: con la lease in mano si ricontrolla, niente secondo rinnovo", async () => {
    await collega();
    orologio.avanza(80 * GIORNO);
    expect(((await (await cron()).json()) as Record<string, any>).rinnovi.rinnovati).toBe(1);
    // Seconda esecuzione con un elenco vecchio (UTENTE_A era in scadenza quando l'ha letto).
    const sd: DipendenzeServizio = {
      config: { enabled: true, completa: true, clientId: CLIENT_ID_FINTO, clientSecret: CLIENT_SECRET_FINTO,
        chiave: CHIAVE_FINTA, chiaveId: "k1", tokenAuthMethod: "body" },
      deposito, trasporto: garmin.trasporto, ora: orologio.ora, casuale: () => "", uuid: () => crypto.randomUUID(),
    };
    expect(await rinnovaRefreshInScadenza(sd, UTENTE_A, POLITICA.sogliaRinnovoRefreshS)).toBe("non_necessario");
    expect(rinnoviChiesti()).toHaveLength(1);
    expect(deposito.conn.get(UTENTE_A)?.leaseId).toBeNull();
  });

  it("invalid_grant (400): connessione da riautorizzare, token distrutti, e il giorno dopo nessun nuovo tentativo", async () => {
    await collega();
    orologio.avanza(80 * GIORNO);
    garmin.guasti.set(GARMIN_TOKEN_URL, [{
      status: 400, corpo: JSON.stringify({ error: "invalid_grant", error_description: SENTINELLA_UPSTREAM }),
    }]);
    const j = (await (await cron()).json()) as Record<string, any>;
    expect(j.rinnovi).toMatchObject({ candidati: 1, rinnovati: 0, riautorizzazione: 1 });
    expect(deposito.conn.get(UTENTE_A)).toMatchObject({ stato: "revocata", access: null, refresh: null,
      ultimoErrore: "riautorizzazione_necessaria" });
    const stato = (await (await gestisciStato(richiesta("GET", "/api/v1/garmin/connection", JWT_A), deps)).json()) as Record<string, any>;
    expect(stato.connessione).toMatchObject({ stato: "revocato", riautorizzazioneNecessaria: true });

    orologio.avanza(GIORNO);
    const j2 = (await (await cron()).json()) as Record<string, any>;
    expect(j2.rinnovi).toMatchObject({ candidati: 0 });
    expect(rinnoviChiesti()).toHaveLength(1);
    nessunaFuga([JSON.stringify(j), JSON.stringify(j2)]);
  });

  it("refresh GIA' scaduto (cron fermo oltre 90 giorni): da riautorizzare senza chiamare Garmin", async () => {
    await collega();
    orologio.avanza(91 * GIORNO);
    const j = (await (await cron()).json()) as Record<string, any>;
    expect(j.rinnovi).toMatchObject({ candidati: 1, riautorizzazione: 1, rinnovati: 0 });
    expect(rinnoviChiesti()).toHaveLength(0);
    expect(deposito.conn.get(UTENTE_A)?.stato).toBe("revocata");
  });

  it("guasto transitorio (503): resta attiva e si riprova il giorno dopo", async () => {
    await collega();
    orologio.avanza(80 * GIORNO);
    garmin.guasti.set(GARMIN_TOKEN_URL, [{ status: 503 }]);
    const j = (await (await cron()).json()) as Record<string, any>;
    expect(j.rinnovi).toMatchObject({ candidati: 1, rinnovati: 0, errori: 1, riautorizzazione: 0 });
    expect(deposito.conn.get(UTENTE_A)).toMatchObject({ stato: "attiva", leaseId: null });
    orologio.avanza(GIORNO);
    const j2 = (await (await cron()).json()) as Record<string, any>;
    expect(j2.rinnovi).toMatchObject({ rinnovati: 1 });
    expect(rinnoviChiesti()).toHaveLength(2);
  });

  it("solo le connessioni ATTIVE: chi sta scollegando o e' gia' chiuso non si rinnova", async () => {
    await collega(JWT_A, GARMIN_UTENTE_1);
    await collega(JWT_B, GARMIN_UTENTE_2);
    deposito.conn.get(UTENTE_B)!.stato = "scollegamento_incerto";
    orologio.avanza(80 * GIORNO);
    const j = (await (await cron()).json()) as Record<string, any>;
    expect(j.rinnovi).toMatchObject({ candidati: 1, rinnovati: 1 });
    expect(rinnoviChiesti()).toHaveLength(1);
  });

  it.each([undefined, "false", "1"])("flag GARMIN_DIRECT_ENABLED=%s: le cancellazioni girano, il rinnovo no (nessuna chiamata)", async (flag) => {
    await collega();
    orologio.avanza(80 * GIORNO);
    const elenco = vi.spyOn(deposito, "rinnoviInScadenza");
    const r = await cron({ ...ENV_ON, GARMIN_DIRECT_ENABLED: flag });
    expect(r.status).toBe(200);
    const j = (await r.json()) as Record<string, any>;
    expect(j).toMatchObject({ errori: 0, rinnovi: "spento" });
    expect(elenco).not.toHaveBeenCalled();
    expect(rinnoviChiesti()).toHaveLength(0);
    expect(deposito.conn.get(UTENTE_A)?.versioneToken).toBe(1);
  });
});

describe("cron garmin-cancellazioni con il deposito SQL (rpc finta)", () => {
  it("flag acceso: chiede l'elenco con soglia e limite, dopo le cancellazioni", async () => {
    const chiamate: string[] = [];
    const rpc = vi.fn(async (fn: string, args: Record<string, unknown>) => {
      chiamate.push(fn);
      if (fn === "garmin_cancellazioni_da_revocare") return { data: { esito: "ok", utenti: [] }, error: null };
      if (fn === "garmin_rinnovi_in_scadenza") {
        expect(args).toMatchObject({ p_soglia_s: POLITICA.sogliaRinnovoRefreshS, p_limite: POLITICA.rinnoviPerCron });
        expect(typeof args.p_ora).toBe("string");
        return { data: { esito: "ok", utenti: [] }, error: null };
      }
      throw new Error(`rpc inattesa ${fn}`);
    });
    const r = await gestisciCronCancellazioni(cronReq(), { env: ENV_ON, creaAdmin: () => ({ rpc }) });
    expect(r.status).toBe(200);
    expect(((await r.json()) as Record<string, any>).rinnovi).toMatchObject({ candidati: 0 });
    expect(chiamate).toEqual(["garmin_cancellazioni_da_revocare", "garmin_rinnovi_in_scadenza"]);
  });

  it("errore del database nel solo rinnovo: le cancellazioni restano 200, il rinnovo dice errore senza dettagli", async () => {
    const rpc = vi.fn(async (fn: string) => {
      if (fn === "garmin_cancellazioni_da_revocare") return { data: { esito: "ok", utenti: [] }, error: null };
      return { data: null, error: { message: "dettaglio-db-segreto" } };
    });
    const r = await gestisciCronCancellazioni(cronReq(), { env: ENV_ON, creaAdmin: () => ({ rpc }) });
    expect(r.status).toBe(200);
    const testo = await r.text();
    expect(JSON.parse(testo).rinnovi).toBe("errore_interno");
    expect(testo).not.toContain("dettaglio-db-segreto");
    expect(uscita.join("\n")).not.toContain("dettaglio-db-segreto");
  });
});
