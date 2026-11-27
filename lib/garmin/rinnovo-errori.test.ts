/**
 * 193 (27/11/2026, revisione I1): un rifiuto del token endpoint distrugge i
 * token SOLO quando dice che il refresh e' morto.
 *
 * Fonti:
 *  - RFC 6749 §5.2 «Error Response» (https://www.rfc-editor.org/rfc/rfc6749#section-5.2):
 *    risposta di errore con HTTP 400 «(unless specified otherwise)» e un
 *    parametro `error`. `invalid_grant`: «The provided authorization grant
 *    [...] or refresh token is invalid, expired, revoked [...]». `invalid_client`:
 *    «Client authentication failed [...] the authorization server MUST respond
 *    with an HTTP 401». `invalid_request`, `unauthorized_client`,
 *    `unsupported_grant_type`, `invalid_scope` riguardano la richiesta o il
 *    client, non il refresh dell'utente.
 *  - Garmin OAuth2 PKCE 2.0 (riservata, testo in
 *    stato-lavoro/193/garmin-193/log/oauth2-pkce-2.0-privata.txt) e PDF pubblica:
 *    NESSUNA descrizione degli errori del token endpoint. Si segue lo standard.
 *
 * Regola provata qui: revoca e distruzione dei token solo con 400 +
 * `error=invalid_grant`. 401 / invalid_client / unauthorized_client /
 * invalid_request / unsupported_grant_type / invalid_scope = configurazione
 * del client; 5xx, 429, rete, timeout, corpo illeggibile = transitorio. In
 * tutti questi casi la connessione resta com'era, token compresi.
 *
 * Garmin finto, deposito in memoria, nessuna rete (fetch spento).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { classificaErroreRinnovo, ErroreUpstream, rinnovaToken } from "./client-oauth";
import { gestisciCronCancellazioni } from "./cron";
import { GARMIN_REGISTRATION_URL, GARMIN_TOKEN_URL, POLITICA } from "./config";
import { casuale43 } from "./cripto";
import { DepositoMemoria } from "./deposito-memoria";
import { gestisciScollegamento, gestisciStato, gestisciVerifica, type DipendenzeRoute } from "./http";
import {
  CHIAVE_FINTA, CLIENT_ID_FINTO, CLIENT_SECRET_FINTO, GARMIN_UTENTE_1, GarminFinto, JWT_A, Orologio,
  SENTINELLA_UPSTREAM, UTENTE_A, collegaDiretto, configFinta, dipendenzeFinte, richiesta, utenteSintetico,
} from "./prova-sintetica";
import { scollegaIntegrazioneSpenta, type ConfigCompleta, type DipendenzeServizio } from "./servizio";
import type { RispostaGarmin } from "./trasporto";

const GIORNO = 86_400;
const P = "/api/v1/garmin/connection";
const SEGRETO = "cron-segreto-finto-errori";
const ENV_ON = {
  CRON_SECRET: SEGRETO,
  GARMIN_DIRECT_ENABLED: "true",
  GARMIN_CLIENT_ID: CLIENT_ID_FINTO,
  GARMIN_CLIENT_SECRET: CLIENT_SECRET_FINTO,
  GARMIN_TOKEN_ENC_KEY: CHIAVE_FINTA.toString("base64"),
};

let garmin: GarminFinto;
let deposito: DepositoMemoria;
let orologio: Orologio;
let deps: DipendenzeRoute;
let sd: DipendenzeServizio;
let uscita: string[];

beforeEach(() => {
  garmin = new GarminFinto();
  ({ deps, deposito, orologio } = dipendenzeFinte({ garmin }));
  sd = {
    config: configFinta() as ConfigCompleta, deposito, trasporto: garmin.trasporto, ora: orologio.ora,
    casuale: casuale43, uuid: () => crypto.randomUUID(),
  };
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

const oauth = (status: number, error: unknown) =>
  ({ status, corpo: JSON.stringify({ error, error_description: SENTINELLA_UPSTREAM }) });

const rinnoviChiesti = () =>
  garmin.richieste.filter((r) => r.url === GARMIN_TOKEN_URL && new URLSearchParams(r.body ?? "").get("grant_type") === "refresh_token");

function cron(env: Record<string, string | undefined> = ENV_ON) {
  return gestisciCronCancellazioni(new Request("https://www.fitmesh.fit/api/cron/garmin-cancellazioni", {
    headers: { authorization: `Bearer ${SEGRETO}` },
  }), {
    env, creaAdmin: () => { throw new Error("deposito iniettato"); }, creaDeposito: () => deposito,
    trasporto: garmin.trasporto, ora: orologio.ora, adessoMs: () => orologio.ora().getTime(),
  });
}

/** Istantanea dei token di una connessione: deve restare identica dopo un rifiuto non definitivo. */
function istantanea(owner: string) {
  const c = deposito.conn.get(owner)!;
  return { stato: c.stato, access: c.access, refresh: c.refresh, versioneToken: c.versioneToken,
    refreshScadeIl: c.refreshScadeIl?.getTime() };
}

function nessunaFuga(testi: string[]) {
  const tutto = [...testi, ...uscita].join("\n");
  for (const s of [...garmin.segretiEmessi, CLIENT_SECRET_FINTO, SENTINELLA_UPSTREAM, GARMIN_UTENTE_1]) {
    expect(tutto, "fuga di un valore sintetico riservato").not.toContain(s);
  }
}

describe("classificazione degli errori del rinnovo (RFC 6749 §5.2)", () => {
  const prova = async (r: RispostaGarmin | "timeout" | "rete") => {
    const t = async () => {
      if (r === "timeout" || r === "rete") {
        const { ErroreTrasporto } = await import("./trasporto");
        throw new ErroreTrasporto(r);
      }
      return r;
    };
    try {
      await rinnovaToken(t, { clientId: CLIENT_ID_FINTO, clientSecret: CLIENT_SECRET_FINTO, metodo: "body" }, "refresh-finto");
    } catch (e) {
      return e;
    }
    throw new Error("atteso un errore");
  };
  const corpo = (o: unknown) => JSON.stringify(o);

  it.each([
    ["400 invalid_grant", 400, corpo({ error: "invalid_grant", error_description: SENTINELLA_UPSTREAM }), "refresh_rifiutato"],
    ["401 invalid_client", 401, corpo({ error: "invalid_client", error_description: SENTINELLA_UPSTREAM }), "client_rifiutato"],
    ["401 con corpo invalid_grant (401 = autenticazione del client)", 401, corpo({ error: "invalid_grant" }), "client_rifiutato"],
    ["401 senza corpo", 401, "", "client_rifiutato"],
    ["400 invalid_client", 400, corpo({ error: "invalid_client" }), "client_rifiutato"],
    ["400 unauthorized_client", 400, corpo({ error: "unauthorized_client" }), "client_rifiutato"],
    ["400 invalid_request", 400, corpo({ error: "invalid_request" }), "client_rifiutato"],
    ["400 unsupported_grant_type", 400, corpo({ error: "unsupported_grant_type" }), "client_rifiutato"],
    ["400 invalid_scope", 400, corpo({ error: "invalid_scope" }), "client_rifiutato"],
    ["400 corpo illeggibile", 400, SENTINELLA_UPSTREAM, "transitorio"],
    ["400 JSON senza error", 400, corpo({ errorMessage: SENTINELLA_UPSTREAM }), "transitorio"],
    ["400 error non stringa", 400, corpo({ error: 5 }), "transitorio"],
    ["400 error sconosciuto", 400, corpo({ error: "qualcosa_di_nuovo" }), "transitorio"],
    ["400 error con maiuscole (non e' il codice dello standard)", 400, corpo({ error: "INVALID_GRANT" }), "transitorio"],
    ["500 con corpo invalid_grant (serve il 400)", 500, corpo({ error: "invalid_grant" }), "transitorio"],
    ["503", 503, "", "transitorio"],
    ["429", 429, corpo({ error: "invalid_grant" }), "transitorio"],
    ["403", 403, "", "transitorio"],
    // Revisione R2 m2: un 200 vuol dire refresh gia' emesso (OAuth2 PKCE 2.0 §3), quindi e' una conferma persa.
    ["200 con risposta incompleta", 200, corpo({ access_token: "a" }), "conferma_persa"],
  ])("%s", async (_nome, status, testo, attesa) => {
    const e = await prova({ status, testo });
    expect(classificaErroreRinnovo(e)).toBe(attesa);
    expect(e).toBeInstanceOf(ErroreUpstream);
    // Mai la descrizione di Garmin dentro l'errore.
    expect(`${String(e)} ${JSON.stringify(e)} ${(e as Error).message}`).not.toContain(SENTINELLA_UPSTREAM);
  });

  it.each(["timeout", "rete"] as const)("%s: transitorio", async (g) => {
    expect(classificaErroreRinnovo(await prova(g))).toBe("transitorio");
  });

  it("un errore che non viene da Garmin e' transitorio (mai una revoca per un guasto locale)", () => {
    expect(classificaErroreRinnovo(new Error("locale"))).toBe("transitorio");
    expect(classificaErroreRinnovo(undefined)).toBe("transitorio");
  });

  it("l'errore porta solo il codice OAuth (normalizzato), mai la descrizione", async () => {
    const e = (await prova({ status: 400, testo: corpo({ error: "invalid_grant", error_description: SENTINELLA_UPSTREAM }) })) as ErroreUpstream;
    expect(e.codiceOAuth).toBe("invalid_grant");
    const ignoto = (await prova({ status: 400, testo: corpo({ error: "x".repeat(300) }) })) as ErroreUpstream;
    expect(ignoto.codiceOAuth).toBe("altro");
    const illeggibile = (await prova({ status: 400, testo: "<html>" })) as ErroreUpstream;
    expect(illeggibile.codiceOAuth).toBe("illeggibile");
  });
});

describe("rinnovo programmato: solo invalid_grant distrugge, il resto lascia la connessione intatta", () => {
  async function treConnessioniInScadenza() {
    const utenti = [utenteSintetico(1), utenteSintetico(2), utenteSintetico(3)];
    for (const [i, u] of utenti.entries()) await collegaDiretto(sd, garmin, u, `garmin-finto-errori-${i}`);
    orologio.avanza(80 * GIORNO);
    return utenti;
  }

  it("401 invalid_client per tutti (segreto ruotato): si ferma al secondo rifiuto consecutivo, nessuna revoca, token intatti", async () => {
    const utenti = await treConnessioniInScadenza();
    const prima = utenti.map(istantanea);
    garmin.guasti.set(GARMIN_TOKEN_URL, [oauth(401, "invalid_client"), oauth(401, "invalid_client"), oauth(401, "invalid_client")]);
    const r = await cron();
    expect(r.status).toBe(200);
    const testo = await r.text();
    const j = JSON.parse(testo) as Record<string, any>;
    expect(rinnoviChiesti()).toHaveLength(POLITICA.rifiutiClientPerFermare);
    expect(j.rinnovi).toMatchObject({
      candidati: 3, rinnovati: 0, riautorizzazione: 0, rifiuti_client: 2, rinviati: 1, interruzione: "client_rifiutato",
    });
    expect(utenti.map(istantanea)).toEqual(prima);
    for (const u of utenti) expect(deposito.conn.get(u)).toMatchObject({ stato: "attiva", leaseId: null });
    expect(uscita.join("\n")).toContain("rinnovo_programmato");
    nessunaFuga([testo]);

    // Segreto corretto il giorno dopo: tutti rinnovati, nessuno perso.
    garmin.guasti.delete(GARMIN_TOKEN_URL);
    orologio.avanza(GIORNO);
    const j2 = (await (await cron()).json()) as Record<string, any>;
    expect(j2.rinnovi).toMatchObject({ candidati: 3, rinnovati: 3, rifiuti_client: 0, interruzione: "nessuna" });
  });

  it("un solo 401 isolato non ferma il lotto: gli altri si rinnovano", async () => {
    const utenti = await treConnessioniInScadenza();
    const prima = utenti.map(istantanea);
    garmin.guasti.set(GARMIN_TOKEN_URL, [oauth(401, "invalid_client")]);
    const j = (await (await cron()).json()) as Record<string, any>;
    expect(rinnoviChiesti()).toHaveLength(3);
    expect(j.rinnovi).toMatchObject({ candidati: 3, rinnovati: 2, rifiuti_client: 1, rinviati: 0, interruzione: "nessuna" });
    // Revisione R2 m1: il verso dell'elenco cambia ogni giorno, quindi non si fissa QUALE utente prende il 401.
    // Esattamente uno resta identico (token intatti), gli altri due sono rinnovati.
    const dopo = utenti.map(istantanea);
    expect(dopo.filter((x, i) => JSON.stringify(x) === JSON.stringify(prima[i]))).toHaveLength(1);
    expect(dopo.filter((x) => x.versioneToken === 2)).toHaveLength(2);
  });

  it.each([
    ["400 invalid_request", oauth(400, "invalid_request"), "rifiuti_client"],
    ["400 unauthorized_client", oauth(400, "unauthorized_client"), "rifiuti_client"],
    ["400 invalid_client", oauth(400, "invalid_client"), "rifiuti_client"],
    ["400 corpo illeggibile", { status: 400, corpo: SENTINELLA_UPSTREAM }, "errori"],
    ["400 senza error", { status: 400, corpo: JSON.stringify({ errorMessage: SENTINELLA_UPSTREAM }) }, "errori"],
    ["500 con invalid_grant", oauth(500, "invalid_grant"), "errori"],
    ["503", { status: 503 }, "errori"],
    ["timeout", "timeout" as const, "errori"],
    ["rete", "rete" as const, "errori"],
  ])("%s: connessione attiva, token intatti, contato a parte", async (_n, guasto, conto) => {
    await collegaDiretto(sd, garmin, UTENTE_A, GARMIN_UTENTE_1);
    orologio.avanza(80 * GIORNO);
    const prima = istantanea(UTENTE_A);
    garmin.guasti.set(GARMIN_TOKEN_URL, [guasto]);
    const testo = await (await cron()).text();
    const j = JSON.parse(testo) as Record<string, any>;
    expect(j.rinnovi).toMatchObject({ candidati: 1, rinnovati: 0, riautorizzazione: 0, [conto]: 1 });
    expect(istantanea(UTENTE_A)).toEqual(prima);
    expect(deposito.conn.get(UTENTE_A)?.leaseId).toBeNull();
    nessunaFuga([testo]);
  });

  it("400 invalid_grant: revocata e token distrutti (l'unico caso)", async () => {
    await collegaDiretto(sd, garmin, UTENTE_A, GARMIN_UTENTE_1);
    orologio.avanza(80 * GIORNO);
    garmin.guasti.set(GARMIN_TOKEN_URL, [oauth(400, "invalid_grant")]);
    const j = (await (await cron()).json()) as Record<string, any>;
    expect(j.rinnovi).toMatchObject({ candidati: 1, riautorizzazione: 1, rifiuti_client: 0, errori: 0 });
    expect(deposito.conn.get(UTENTE_A)).toMatchObject({ stato: "revocata", access: null, refresh: null });
  });
});

describe("rinnovo su richiesta (verify), scollegamento e cancellazioni: stessa regola", () => {
  async function collegaConAccessScaduto() {
    await collegaDiretto(sd, garmin, UTENTE_A, GARMIN_UTENTE_1);
    orologio.avanza(GIORNO);
  }

  it.each([
    ["401 invalid_client", oauth(401, "invalid_client")],
    ["400 invalid_request", oauth(400, "invalid_request")],
    ["400 corpo illeggibile", { status: 400, corpo: SENTINELLA_UPSTREAM }],
  ])("verify con %s sul rinnovo: errore riprovabile, ancora collegato, token intatti", async (_n, guasto) => {
    await collegaConAccessScaduto();
    const prima = istantanea(UTENTE_A);
    garmin.guasti.set(GARMIN_TOKEN_URL, [guasto]);
    const r = await gestisciVerifica(richiesta("POST", `${P}/verify`, JWT_A, {}), deps);
    const testo = await r.text();
    const j = JSON.parse(testo) as Record<string, any>;
    expect(r.status).toBe(502);
    expect(j).toMatchObject({ error: "risposta_garmin_non_valida", riprovabile: true, connessione: { stato: "collegato" } });
    expect(istantanea(UTENTE_A)).toEqual(prima);
    expect(deposito.conn.get(UTENTE_A)?.leaseId).toBeNull();
    // Dopo la correzione del client il rinnovo riesce con lo stesso refresh.
    const ok = await gestisciVerifica(richiesta("POST", `${P}/verify`, JWT_A, {}), deps);
    expect(ok.status).toBe(200);
    nessunaFuga([testo]);
  });

  it("verify con 400 invalid_grant: da riautorizzare (comportamento invariato)", async () => {
    await collegaConAccessScaduto();
    garmin.guasti.set(GARMIN_TOKEN_URL, [oauth(400, "invalid_grant")]);
    const j = (await (await gestisciVerifica(richiesta("POST", `${P}/verify`, JWT_A, {}), deps)).json()) as Record<string, any>;
    expect(j.error).toBe("riautorizzazione_necessaria");
    expect(deposito.conn.get(UTENTE_A)).toMatchObject({ stato: "revocata", access: null, refresh: null });
  });

  it("Disconnetti con 401 invalid_client sul rinnovo: incerto e riprovabile, token conservati, nessun DELETE; poi confermato", async () => {
    await collegaConAccessScaduto();
    garmin.guasti.set(GARMIN_TOKEN_URL, [oauth(401, "invalid_client")]);
    const r = await gestisciScollegamento(richiesta("DELETE", P, JWT_A), deps);
    const j = (await r.json()) as Record<string, any>;
    expect([r.status, j.error, j.riprovabile]).toEqual([502, "revoca_remota_incerta", true]);
    expect(deposito.conn.get(UTENTE_A)).toMatchObject({ stato: "scollegamento_incerto" });
    expect(deposito.conn.get(UTENTE_A)?.refresh).not.toBeNull();
    expect(garmin.richieste.filter((q) => q.url === GARMIN_REGISTRATION_URL)).toHaveLength(0);
    const di = (await (await gestisciScollegamento(richiesta("DELETE", P, JWT_A), deps)).json()) as Record<string, any>;
    expect(di).toMatchObject({ esitoRevoca: "confermata", connessione: { stato: "non_collegato" } });
    expect(garmin.revocheRicevute).toBe(1);
  });

  it("cancellazione dell'account nel cron con 401 sul rinnovo: incerta, token conservati per il giorno dopo", async () => {
    await collegaConAccessScaduto();
    deposito.cancellazioniRichieste.add(UTENTE_A);
    garmin.guasti.set(GARMIN_TOKEN_URL, [oauth(401, "invalid_client")]);
    const j = (await (await cron({ ...ENV_ON, GARMIN_DIRECT_ENABLED: undefined })).json()) as Record<string, any>;
    expect(j).toMatchObject({ incerta: 1, non_confermabile: 0, confermata: 0 });
    expect(deposito.conn.get(UTENTE_A)?.refresh).not.toBeNull();
    orologio.avanza(GIORNO);
    const j2 = (await (await cron({ ...ENV_ON, GARMIN_DIRECT_ENABLED: undefined })).json()) as Record<string, any>;
    expect(j2).toMatchObject({ confermata: 1 });
    expect(garmin.revocheRicevute).toBe(1);
  });

  it("scollegamento a integrazione spenta con 401 sul rinnovo: revoca NON eseguita (non «non necessaria»)", async () => {
    await collegaConAccessScaduto();
    garmin.guasti.set(GARMIN_TOKEN_URL, [oauth(401, "invalid_client")]);
    const r = await scollegaIntegrazioneSpenta(
      { deposito, ora: orologio.ora, trasporto: garmin.trasporto, uuid: () => crypto.randomUUID(),
        credenziali: configFinta() as ConfigCompleta },
      UTENTE_A, "utente", "flag_spento");
    expect(r.revocaFornitore).toBe("non_eseguita");
    expect(garmin.richieste.filter((q) => q.url === GARMIN_REGISTRATION_URL)).toHaveLength(0);
  });

  it("stato letto dall'app dopo un rifiuto del client: collegato, non «da riautorizzare»", async () => {
    await collegaConAccessScaduto();
    garmin.guasti.set(GARMIN_TOKEN_URL, [oauth(401, "invalid_client")]);
    await gestisciVerifica(richiesta("POST", `${P}/verify`, JWT_A, {}), deps);
    const s = (await (await gestisciStato(richiesta("GET", P, JWT_A), deps)).json()) as Record<string, any>;
    expect(s.connessione).toMatchObject({ stato: "collegato", riautorizzazioneNecessaria: false });
  });
});
