/**
 * GARMIN-01: prove sintetiche del contratto v1 sulle route (gestori HTTP),
 * con Garmin finto e deposito in memoria. Nessuna rete, nessun Supabase.
 * La persistenza e l'atomicita' SQL si provano in deposito.pg.test.ts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DepositoMemoria } from "./deposito-memoria";
import {
  gestisciAnnullamento, gestisciAvvio, gestisciCallbackGarmin, gestisciCompletamento,
  gestisciScollegamento, gestisciStato, gestisciVerifica, type DipendenzeRoute,
} from "./http";
import {
  CLIENT_SECRET_FINTO, GARMIN_UTENTE_1, GARMIN_UTENTE_2, GarminFinto, JWT_A, JWT_B, Orologio,
  SENTINELLA_UPSTREAM, UTENTE_A, deepLinkDaPagina, dipendenzeFinte, richiesta,
} from "./prova-sintetica";
import { GARMIN_REGISTRATION_URL, GARMIN_TOKEN_URL, GARMIN_USER_ID_URL } from "./config";

const P = "/api/v1/garmin/connection";

let garmin: GarminFinto;
let deposito: DepositoMemoria;
let orologio: Orologio;
let deps: DipendenzeRoute;
let chiamate: { autentica: number; deposito: number };
let uscita: string[];

beforeEach(() => {
  garmin = new GarminFinto();
  garmin.utente(GARMIN_UTENTE_1);
  garmin.utente(GARMIN_UTENTE_2);
  ({ deps, deposito, orologio, chiamate } = dipendenzeFinte({ garmin }));
  uscita = [];
  for (const m of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => { uscita.push(a.map(String).join(" ")); });
  }
});
afterEach(() => vi.restoreAllMocks());

async function json(res: Response) {
  return (await res.json()) as Record<string, any>;
}

async function avvia(jwt = JWT_A) {
  const res = await gestisciAvvio(richiesta("POST", `${P}/start`, jwt, {}), deps);
  return { res, corpo: await json(res) };
}

async function callback(url: string) {
  const res = await gestisciCallbackGarmin(new Request(url), deps);
  return { res, link: await deepLinkDaPagina(res) };
}

async function completa(jwt: string, ritorno: unknown) {
  const res = await gestisciCompletamento(richiesta("POST", `${P}/complete`, jwt, { ritorno }), deps);
  return { res, corpo: await json(res) };
}

/** Flusso completo: avvio, consenso finto, callback, completamento. */
async function collega(jwt = JWT_A, garminUser = GARMIN_UTENTE_1) {
  const { corpo } = await avvia(jwt);
  const { link } = await callback(garmin.autorizza(corpo.authorizeUrl, garminUser));
  return completa(jwt, link.searchParams.get("ritorno"));
}

/** Tutto cio' che non deve mai uscire dal backend. */
function segreti(): string[] {
  const out = [...garmin.segretiEmessi, CLIENT_SECRET_FINTO, SENTINELLA_UPSTREAM, GARMIN_UTENTE_1, GARMIN_UTENTE_2];
  for (const r of garmin.richieste) {
    const f = new URLSearchParams(r.body ?? "");
    for (const k of ["code_verifier", "code"]) { const v = f.get(k); if (v) out.push(v); }
  }
  return out;
}

function nessunaFuga(testi: string[]) {
  const tutto = [...testi, ...uscita].join("\n");
  for (const s of segreti()) expect(tutto, `fuga di un valore sintetico riservato`).not.toContain(s);
}

describe("flag spento: nessuna chiamata, codice stabile", () => {
  // GET e DELETE con un JWT valido, a flag spento, mostrano e chiudono una connessione
  // esistente (193, 24/11): integrazione-spenta.test.ts. Qui le route di lavoro.
  it("tutte le route rispondono non_disponibile senza JWT, deposito o Garmin", async () => {
    deps.config = () => ({ enabled: false });
    const stato = await gestisciStato(richiesta("GET", P), deps);
    expect(stato.status).toBe(200);
    expect(await json(stato)).toMatchObject({ contractVersion: 1, disponibile: false,
      connessione: { stato: "non_disponibile" } });
    for (const h of [gestisciAvvio, gestisciAnnullamento, gestisciCompletamento, gestisciVerifica]) {
      const r = await h(richiesta("POST", P, JWT_A, {}), deps);
      expect(r.status).toBe(503);
      expect(await json(r)).toMatchObject({ error: "garmin_non_disponibile", riprovabile: false });
    }
    const cb = await callback("https://www.fitmesh.fit/api/v1/oauth/garmin/callback?code=x&state=y");
    expect(cb.link.toString()).toBe("fitmeshsync://garmin/callback?esito=non_disponibile");
    expect(chiamate).toEqual({ autentica: 0, deposito: 0 });
    expect(garmin.richieste).toHaveLength(0);
  });

  it("flag acceso ma configurazione incompleta: 503 garmin_configurazione_incompleta, nessuna verifica JWT", async () => {
    deps.config = () => ({ enabled: true, completa: false });
    const r = await gestisciAvvio(richiesta("POST", `${P}/start`, JWT_A, {}), deps);
    expect(r.status).toBe(503);
    expect((await json(r)).error).toBe("garmin_configurazione_incompleta");
    expect(chiamate.autentica).toBe(0);
  });
});

describe("autenticazione e versione del contratto", () => {
  it("JWT assente o non valido: 401 con i codici gia' in uso", async () => {
    const senza = await gestisciStato(richiesta("GET", P), deps);
    expect(senza.status).toBe(401);
    expect((await json(senza)).error).toBe("missing_bearer_token");
    const falso = await gestisciAvvio(richiesta("POST", `${P}/start`, "jwt-scaduto-finto", {}), deps);
    expect(falso.status).toBe(401);
    expect((await json(falso)).error).toBe("invalid_or_expired_token");
    expect(garmin.richieste).toHaveLength(0);
  });

  it("versione del contratto diversa da 1: 400; header e campo contractVersion presenti", async () => {
    const r = await gestisciStato(richiesta("GET", P, JWT_A, undefined, { "x-fitmesh-garmin-contract": "2" }), deps);
    expect(r.status).toBe(400);
    expect(r.headers.get("x-fitmesh-garmin-contract")).toBe("1");
    expect(await json(r)).toMatchObject({ contractVersion: 1, error: "versione_contratto_non_supportata" });
  });
});

describe("collegamento: PKCE S256 nel backend, callback, completamento", () => {
  it("percorso completo di A: URL corretto, deep link opaco, stato collegato senza segreti", async () => {
    const { res, corpo } = await avvia();
    expect(res.status).toBe(201);
    const u = new URL(corpo.authorizeUrl);
    expect(u.origin + u.pathname).toBe("https://connect.garmin.com/oauth2Confirm");
    expect(u.searchParams.get("response_type")).toBe("code");
    expect(u.searchParams.get("code_challenge_method")).toBe("S256");
    expect(u.searchParams.get("redirect_uri")).toBe("https://www.fitmesh.fit/api/v1/oauth/garmin/callback");
    expect(u.searchParams.get("state")).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(corpo.connessione.stato).toBe("in_corso");

    const urlCallback = garmin.autorizza(corpo.authorizeUrl, GARMIN_UTENTE_1);
    const cb = await callback(urlCallback);
    expect(cb.res.headers.get("referrer-policy")).toBe("no-referrer");
    expect(cb.res.headers.get("cache-control")).toBe("no-store");
    expect(cb.res.headers.get("content-security-policy")).toContain("default-src 'none'");
    expect(cb.link.protocol + "//" + cb.link.host + cb.link.pathname).toBe("fitmeshsync://garmin/callback");
    expect([...cb.link.searchParams.keys()].sort()).toEqual(["esito", "ritorno"]);
    expect(cb.link.searchParams.get("esito")).toBe("autorizzata");
    const code = new URL(urlCallback).searchParams.get("code") as string;
    const state = u.searchParams.get("state") as string;
    expect(cb.link.toString()).not.toContain(code);
    expect(cb.link.toString()).not.toContain(state);
    // Nessuno scambio alla callback: il codice aspetta il proprietario.
    expect(garmin.richieste).toHaveLength(0);

    const fine = await completa(JWT_A, cb.link.searchParams.get("ritorno"));
    expect(fine.res.status).toBe(200);
    expect(fine.corpo.connessione).toMatchObject({
      stato: "collegato", permessi: { health: true, activity: true }, generazione: 1,
      primoDatoRicevutoIl: null, ultimoDatoRicevutoIl: null, riautorizzazioneNecessaria: false,
    });
    expect(fine.corpo.connessione.accountRef).toMatch(/^[0-9a-f]{16}$/);

    // Il verifier inviato a Garmin corrisponde alla challenge dell'URL (il finto lo verifica).
    const scambio = garmin.richieste.find((r) => r.url === GARMIN_TOKEN_URL);
    const f = new URLSearchParams(scambio?.body ?? "");
    expect(f.get("grant_type")).toBe("authorization_code");
    expect(f.get("code_verifier")).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(f.get("redirect_uri")).toBe("https://www.fitmesh.fit/api/v1/oauth/garmin/callback");

    const stato = await json(await gestisciStato(richiesta("GET", P, JWT_A), deps));
    expect(stato.connessione.stato).toBe("collegato");
    nessunaFuga([JSON.stringify(corpo.connessione), cb.link.toString(), JSON.stringify(fine.corpo), JSON.stringify(stato)]);
    // Il token nel deposito e' cifrato, non in chiaro.
    const riga = deposito.conn.get(UTENTE_A);
    for (const s of garmin.segretiEmessi) {
      expect(JSON.stringify(riga)).not.toContain(s);
    }
  });

  it("metodo basic: credenziali solo nell'header, mai anche nel corpo", async () => {
    garmin.metodoAtteso = "basic";
    ({ deps } = dipendenzeFinte({ garmin, deposito, orologio, config: { ...(deps.config() as object), tokenAuthMethod: "basic" } as never }));
    const fine = await collega();
    expect(fine.res.status).toBe(200);
  });

  it("callback non correlata, malformata, ripetuta o con parametri doppi: esito non_valida", async () => {
    const base = "https://www.fitmesh.fit/api/v1/oauth/garmin/callback";
    const ignoto = await callback(`${base}?code=abc&state=${"x".repeat(43)}`);
    expect(ignoto.link.searchParams.get("esito")).toBe("non_valida");
    const malformato = await callback(`${base}?code=abc&state=corto`);
    expect(malformato.link.searchParams.get("esito")).toBe("non_valida");

    const { corpo } = await avvia();
    const url = garmin.autorizza(corpo.authorizeUrl, GARMIN_UTENTE_1);
    const doppio = await callback(`${url}&state=${"y".repeat(43)}`);
    expect(doppio.link.searchParams.get("esito")).toBe("non_valida");
    const prima = await callback(url);
    expect(prima.link.searchParams.get("esito")).toBe("autorizzata");
    const seconda = await callback(url);
    expect(seconda.link.searchParams.get("esito")).toBe("non_valida");
    expect(seconda.link.searchParams.has("ritorno")).toBe(false);
  });

  it("niente open redirect: parametri di ritorno arbitrari non cambiano la destinazione", async () => {
    const { corpo } = await avvia();
    const url = garmin.autorizza(corpo.authorizeUrl, GARMIN_UTENTE_1) +
      "&redirect_uri=https%3A%2F%2Fattaccante.invalid&return_to=https%3A%2F%2Fattaccante.invalid";
    const cb = await callback(url);
    expect(cb.link.toString().startsWith("fitmeshsync://garmin/callback?esito=autorizzata&ritorno=")).toBe(true);
    expect(await (await gestisciCallbackGarmin(new Request(url), deps)).text()).not.toContain("attaccante");
  });

  it("state scaduto: esito scaduta; rifiuto su Garmin: esito rifiutata e nessun completamento", async () => {
    const { corpo } = await avvia();
    const url = garmin.autorizza(corpo.authorizeUrl, GARMIN_UTENTE_1);
    orologio.avanza(601);
    expect((await callback(url)).link.searchParams.get("esito")).toBe("scaduta");

    const nuovo = await avvia();
    const state = new URL(nuovo.corpo.authorizeUrl).searchParams.get("state");
    const rifiuto = await callback(`https://www.fitmesh.fit/api/v1/oauth/garmin/callback?error=access_denied&state=${state}`);
    expect(rifiuto.link.toString()).toBe("fitmeshsync://garmin/callback?esito=rifiutata");
    const st = await json(await gestisciStato(richiesta("GET", P, JWT_A), deps));
    expect(st.connessione.stato).toBe("non_collegato");
    expect(garmin.richieste).toHaveLength(0);
  });
});

describe("completamento: proprietario, scadenze, ripetizioni, annullamento", () => {
  async function ritornoDi(jwt = JWT_A, garminUser = GARMIN_UTENTE_1) {
    const { corpo } = await avvia(jwt);
    const { link } = await callback(garmin.autorizza(corpo.authorizeUrl, garminUser));
    return link.searchParams.get("ritorno") as string;
  }

  it("B presenta il ritorno di A: 403, transazione bruciata, nessuno scambio; A poi trova gia_usata", async () => {
    const r = await ritornoDi(JWT_A);
    const b = await completa(JWT_B, r);
    expect(b.res.status).toBe(403);
    expect(b.corpo.error).toBe("transazione_di_altro_utente");
    expect(garmin.richieste).toHaveLength(0);
    const a = await completa(JWT_A, r);
    expect(a.corpo.error).toBe("transazione_gia_usata");
    const sb = await json(await gestisciStato(richiesta("GET", P, JWT_B), deps));
    expect(sb.connessione.stato).toBe("non_collegato");
  });

  it("ritorno ripetuto, scaduto, malformato o sconosciuto", async () => {
    const r = await ritornoDi();
    expect((await completa(JWT_A, r)).res.status).toBe(200);
    const di = await completa(JWT_A, r);
    expect([di.res.status, di.corpo.error]).toEqual([409, "transazione_gia_usata"]);

    // nuovo collegamento richiede prima lo scollegamento
    const gia = await avvia();
    expect([gia.res.status, gia.corpo.error]).toEqual([409, "garmin_gia_collegato"]);

    expect((await completa(JWT_B, "corto")).corpo.error).toBe("ritorno_non_valido");
    expect((await completa(JWT_B, "z".repeat(43))).corpo.error).toBe("ritorno_non_valido");
    const malformato = await gestisciCompletamento(
      new Request("https://www.fitmesh.fit/api/v1/garmin/connection/complete",
        { method: "POST", headers: { authorization: `Bearer ${JWT_B}` }, body: "{non json" }), deps);
    expect((await json(malformato)).error).toBe("richiesta_non_valida");

    const rb = await ritornoDi(JWT_B, GARMIN_UTENTE_2);
    orologio.avanza(301);
    const scaduto = await completa(JWT_B, rb);
    expect([scaduto.res.status, scaduto.corpo.error]).toEqual([410, "transazione_scaduta"]);
  });

  it("un nuovo avvio supera il precedente; l'annullamento distrugge il codice custodito", async () => {
    const vecchio = await ritornoDi();
    await avvia();
    expect((await completa(JWT_A, vecchio)).corpo.error).toBe("transazione_superata");

    const r = await ritornoDi();
    const ann = await gestisciAnnullamento(richiesta("POST", `${P}/cancel`, JWT_A, {}), deps);
    expect(await json(ann)).toMatchObject({ annullate: 1, connessione: { stato: "non_collegato" } });
    expect((await completa(JWT_A, r)).corpo.error).toBe("transazione_superata");
    expect(deposito.tx.every((t) => t.codice === null && (t.stato === "in_attesa" || t.verifier === null))).toBe(true);
    expect(garmin.richieste).toHaveLength(0);
  });
});

describe("scambio: risposte incomplete, errori upstream, identita', account gia' collegato", () => {
  it("risposta token incompleta: 502 risposta_garmin_non_valida, nessuna connessione", async () => {
    garmin.rispostaTokenForzata = { access_token: "access-finto-incompleto", token_type: "bearer" };
    const r = await collega();
    expect([r.res.status, r.corpo.error, r.corpo.riprovabile]).toEqual([502, "risposta_garmin_non_valida", false]);
    expect(deposito.conn.size).toBe(0);
    for (const corpo of [
      { access_token: "a-finto", refresh_token: "r-finto", token_type: "bearer", expires_in: 86400 },
      { access_token: "a-finto", refresh_token: "r-finto", token_type: "bearer", expires_in: "86400", refresh_token_expires_in: 10 },
      { access_token: "a-finto", refresh_token: "", token_type: "bearer", expires_in: 1, refresh_token_expires_in: 1 },
      { access_token: "a-finto", refresh_token: "r-finto", token_type: "mac", expires_in: 1, refresh_token_expires_in: 1 },
      { access_token: "a-finto", refresh_token: "r-finto", token_type: "bearer", expires_in: -5, refresh_token_expires_in: 1 },
    ]) {
      garmin.rispostaTokenForzata = corpo;
      expect((await collega()).corpo.error).toBe("risposta_garmin_non_valida");
    }
    expect(deposito.conn.size).toBe(0);
  });

  it("errore HTTP del token endpoint con corpo: 502 scambio_token_fallito senza corpo upstream; timeout: 504", async () => {
    garmin.guasti.set(GARMIN_TOKEN_URL, [{ status: 400, corpo: SENTINELLA_UPSTREAM }, "timeout"]);
    const a = await collega();
    expect([a.res.status, a.corpo.error]).toEqual([502, "scambio_token_fallito"]);
    const b = await collega();
    expect([b.res.status, b.corpo.error]).toEqual([504, "garmin_non_raggiungibile"]);
    nessunaFuga([JSON.stringify(a.corpo), JSON.stringify(b.corpo)]);
  });

  it("identita' non leggibile: 502 identita_garmin_non_disponibile, nulla salvato", async () => {
    garmin.guasti.set(GARMIN_USER_ID_URL, [{ status: 500 }]);
    const r = await collega();
    expect(r.corpo.error).toBe("identita_garmin_non_disponibile");
    expect(deposito.conn.size).toBe(0);
  });

  it("stesso account Garmin su A e poi su B: B respinto, A intatto, nessuna revoca remota", async () => {
    expect((await collega(JWT_A, GARMIN_UTENTE_1)).res.status).toBe(200);
    const b = await collega(JWT_B, GARMIN_UTENTE_1);
    expect([b.res.status, b.corpo.error]).toEqual([409, "account_garmin_gia_collegato"]);
    expect(garmin.richieste.some((r) => r.url === GARMIN_REGISTRATION_URL)).toBe(false);
    const sa = await json(await gestisciStato(richiesta("GET", P, JWT_A), deps));
    const sb = await json(await gestisciStato(richiesta("GET", P, JWT_B), deps));
    expect(sa.connessione.stato).toBe("collegato");
    expect(sb.connessione.stato).toBe("non_collegato");
    nessunaFuga([JSON.stringify(b.corpo), JSON.stringify(sa), JSON.stringify(sb)]);
  });

  it("cambio account Garmin per lo stesso utente: scollega e ricollega, accountRef diverso", async () => {
    const primo = await collega(JWT_A, GARMIN_UTENTE_1);
    const del = await gestisciScollegamento(richiesta("DELETE", P, JWT_A), deps);
    expect((await json(del)).esitoRevoca).toBe("confermata");
    const secondo = await collega(JWT_A, GARMIN_UTENTE_2);
    expect(secondo.corpo.connessione.accountRef).not.toBe(primo.corpo.connessione.accountRef);
    expect(secondo.corpo.connessione.generazione).toBe(3);
  });
});

describe("permessi Health e Activity concessi separatamente", () => {
  it("solo HEALTH: permessi_parziali; nessuno: permessi_assenti; ritiro rilevato da verify", async () => {
    garmin.utente(GARMIN_UTENTE_1, ["HEALTH_EXPORT"]);
    const a = await collega(JWT_A, GARMIN_UTENTE_1);
    expect(a.corpo.connessione).toMatchObject({ stato: "permessi_parziali", permessi: { health: true, activity: false } });

    garmin.utente(GARMIN_UTENTE_2, ["WORKOUT_IMPORT"]);
    const b = await collega(JWT_B, GARMIN_UTENTE_2);
    expect(b.corpo.connessione).toMatchObject({ stato: "permessi_assenti", permessi: { health: false, activity: false } });

    (garmin.utenti.get(GARMIN_UTENTE_1) as { permessi: string[] }).permessi = [];
    const v = await gestisciVerifica(richiesta("POST", `${P}/verify`, JWT_A, {}), deps);
    expect((await json(v)).connessione.stato).toBe("permessi_assenti");
    (garmin.utenti.get(GARMIN_UTENTE_1) as { permessi: string[] }).permessi = ["ACTIVITY_EXPORT", "HEALTH_EXPORT"];
    const v2 = await gestisciVerifica(richiesta("POST", `${P}/verify`, JWT_A, {}), deps);
    expect((await json(v2)).connessione.stato).toBe("collegato");
  });

  it("consenso ritirato su Garmin (403 sul token): verify porta a revocato e distrugge i token", async () => {
    await collega();
    (garmin.utenti.get(GARMIN_UTENTE_1) as { consensoRitirato: boolean }).consensoRitirato = true;
    const v = await gestisciVerifica(richiesta("POST", `${P}/verify`, JWT_A, {}), deps);
    expect([v.status, (await json(v)).error]).toEqual([409, "riautorizzazione_necessaria"]);
    const s = await json(await gestisciStato(richiesta("GET", P, JWT_A), deps));
    expect(s.connessione).toMatchObject({ stato: "revocato", riautorizzazioneNecessaria: true, accountRef: null });
    expect(deposito.conn.get(UTENTE_A)?.access).toBeNull();
  });
});

describe("rinnovo: margine, rotazione, concorrenza, rifiuto", () => {
  it("dentro il margine il token non si rinnova; oltre si rinnova e il refresh ruota", async () => {
    await collega();
    const conta = () => garmin.richieste.filter((r) => new URLSearchParams(r.body ?? "").get("grant_type") === "refresh_token").length;
    orologio.avanza(86400 - 601);
    await gestisciVerifica(richiesta("POST", `${P}/verify`, JWT_A, {}), deps);
    expect(conta()).toBe(0);
    orologio.avanza(2);
    const v = await gestisciVerifica(richiesta("POST", `${P}/verify`, JWT_A, {}), deps);
    expect(v.status).toBe(200);
    expect(conta()).toBe(1);
    // Il finto invalida il refresh usato: un secondo rinnovo deve usare quello nuovo.
    orologio.avanza(86400);
    expect((await gestisciVerifica(richiesta("POST", `${P}/verify`, JWT_A, {}), deps)).status).toBe(200);
    expect(conta()).toBe(2);
    expect(deposito.conn.get(UTENTE_A)?.versioneToken).toBe(3);
  });

  it("durata breve (900 s): margine di meta' durata, non un token nato scaduto", async () => {
    garmin.durataAccessS = 900;
    await collega();
    orologio.avanza(400);
    await gestisciVerifica(richiesta("POST", `${P}/verify`, JWT_A, {}), deps);
    expect(garmin.richieste.filter((r) => (r.body ?? "").includes("grant_type=refresh_token"))).toHaveLength(0);
    orologio.avanza(100);
    await gestisciVerifica(richiesta("POST", `${P}/verify`, JWT_A, {}), deps);
    expect(garmin.richieste.filter((r) => (r.body ?? "").includes("grant_type=refresh_token"))).toHaveLength(1);
  });

  it("due rinnovi concorrenti: una sola chiamata al token endpoint, l'altro rinnovo_in_corso", async () => {
    await collega();
    orologio.avanza(86400);
    garmin.ritardoTokenMs = 30;
    const [r1, r2] = await Promise.all([
      gestisciVerifica(richiesta("POST", `${P}/verify`, JWT_A, {}), deps),
      gestisciVerifica(richiesta("POST", `${P}/verify`, JWT_A, {}), deps),
    ]);
    const stati = [r1.status, r2.status].sort();
    expect(stati).toEqual([200, 503]);
    const occupato = [await json(r1), await json(r2)].find((c) => c.error);
    expect(occupato).toMatchObject({ error: "rinnovo_in_corso", riprovabile: true });
    expect(garmin.richieste.filter((r) => (r.body ?? "").includes("grant_type=refresh_token"))).toHaveLength(1);
  });

  it("refresh rifiutato (400 invalid_grant, RFC 6749 §5.2): revocato; refresh scaduto: revocato senza chiamare Garmin", async () => {
    await collega(JWT_A, GARMIN_UTENTE_1);
    orologio.avanza(86400);
    garmin.guasti.set(GARMIN_TOKEN_URL, [{
      status: 400, corpo: JSON.stringify({ error: "invalid_grant", error_description: SENTINELLA_UPSTREAM }),
    }]);
    const v = await gestisciVerifica(richiesta("POST", `${P}/verify`, JWT_A, {}), deps);
    expect((await json(v)).error).toBe("riautorizzazione_necessaria");
    expect((await json(await gestisciStato(richiesta("GET", P, JWT_A), deps))).connessione.stato).toBe("revocato");

    garmin.durataRefreshS = 1000;
    garmin.durataAccessS = 900;
    await collega(JWT_B, GARMIN_UTENTE_2);
    orologio.avanza(1001);
    const prima = garmin.richieste.length;
    const vb = await gestisciVerifica(richiesta("POST", `${P}/verify`, JWT_B, {}), deps);
    expect((await json(vb)).error).toBe("riautorizzazione_necessaria");
    expect(garmin.richieste.length).toBe(prima);
  });

  it("rinnovo in timeout: errore riprovabile, connessione ancora attiva", async () => {
    await collega();
    orologio.avanza(86400);
    garmin.guasti.set(GARMIN_TOKEN_URL, ["timeout"]);
    const v = await json(await gestisciVerifica(richiesta("POST", `${P}/verify`, JWT_A, {}), deps));
    expect(v).toMatchObject({ error: "garmin_non_raggiungibile", riprovabile: true });
    expect(v.connessione.stato).toBe("collegato");
    expect(deposito.conn.get(UTENTE_A)?.leaseId).toBeNull();
  });
});

describe("scollegamento: confermato, incerto, non confermabile, cancellazione account", () => {
  const scollega = (jwt = JWT_A, corpo?: unknown) => gestisciScollegamento(richiesta("DELETE", P, jwt, corpo), deps);

  it("successo: DELETE remoto, token distrutti, stato non_collegato, idempotente", async () => {
    await collega();
    const r = await scollega();
    const c = await json(r);
    expect(r.status).toBe(200);
    expect(c).toMatchObject({ esitoRevoca: "confermata", connessione: { stato: "non_collegato", generazione: 2 } });
    expect(garmin.revocheRicevute).toBe(1);
    expect(deposito.conn.get(UTENTE_A)).toMatchObject({ access: null, refresh: null, stato: "chiusa" });
    const di = await json(await scollega());
    expect(di.esitoRevoca).toBe("nessuna_connessione");
    expect(garmin.revocheRicevute).toBe(1);
  });

  it("errore remoto 500: 502 revoca_remota_incerta, stato incerto, nuovo avvio bloccato, riprova riuscita", async () => {
    await collega();
    garmin.guasti.set(GARMIN_REGISTRATION_URL, [{ status: 500, corpo: SENTINELLA_UPSTREAM }]);
    const r = await scollega();
    const c = await json(r);
    expect([r.status, c.error, c.riprovabile]).toEqual([502, "revoca_remota_incerta", true]);
    expect(c.connessione.stato).toBe("scollegamento_incerto");
    expect((await avvia()).corpo.error).toBe("scollegamento_in_sospeso");
    expect((await json(await gestisciVerifica(richiesta("POST", `${P}/verify`, JWT_A, {}), deps))).error)
      .toBe("scollegamento_in_sospeso");
    const di = await json(await scollega());
    expect(di).toMatchObject({ esitoRevoca: "confermata", connessione: { stato: "non_collegato" } });
    nessunaFuga([JSON.stringify(c), JSON.stringify(di)]);
  });

  it("timeout ambiguo: incerto (puo' essere riuscito), i token restano solo per riprovare", async () => {
    await collega();
    garmin.guasti.set(GARMIN_REGISTRATION_URL, ["timeout"]);
    const c = await json(await scollega());
    expect(c.error).toBe("revoca_remota_incerta");
    expect(deposito.conn.get(UTENTE_A)?.stato).toBe("scollegamento_incerto");
    expect(deposito.conn.get(UTENTE_A)?.access).not.toBeNull();
  });

  it("401 sulla revoca: non_confermabile, pulizia locale, stato non_collegato", async () => {
    await collega();
    garmin.guasti.set(GARMIN_REGISTRATION_URL, [{ status: 401 }]);
    const c = await json(await scollega());
    expect(c).toMatchObject({ esitoRevoca: "non_confermabile", connessione: { stato: "non_collegato" } });
    expect(deposito.conn.get(UTENTE_A)?.access).toBeNull();
  });

  it("connessione gia' revocata: chiusa senza chiamare Garmin, esito non_confermabile", async () => {
    await collega();
    (garmin.utenti.get(GARMIN_UTENTE_1) as { consensoRitirato: boolean }).consensoRitirato = true;
    await gestisciVerifica(richiesta("POST", `${P}/verify`, JWT_A, {}), deps);
    const prima = garmin.richieste.length;
    const c = await json(await scollega());
    expect(c.esitoRevoca).toBe("non_confermabile");
    expect(garmin.richieste.length).toBe(prima);
  });

  it("motivo non ammesso: 400; motivo cancellazione_account accettato", async () => {
    await collega();
    expect((await json(await scollega(JWT_A, { motivo: "altro" }))).error).toBe("richiesta_non_valida");
    expect((await json(await scollega(JWT_A, { motivo: "cancellazione_account" }))).esitoRevoca).toBe("confermata");
  });

  it("scollegamento di A non tocca B (isolamento A/B)", async () => {
    await collega(JWT_A, GARMIN_UTENTE_1);
    await collega(JWT_B, GARMIN_UTENTE_2);
    await scollega(JWT_A);
    const sb = await json(await gestisciStato(richiesta("GET", P, JWT_B), deps));
    expect(sb.connessione.stato).toBe("collegato");
  });

  it("cancellazioni in sospeso (coda oraria): revoca per chi e' collegato, conteggi senza identificativi", async () => {
    // 28/11/2026: il passo del cron giornaliero e' tolto; lo fa accodaCancellazioniInSospeso.
    const { accodaCancellazioniInSospeso } = await import("./revoche");
    await collega(JWT_A, GARMIN_UTENTE_1);
    await collega(JWT_B, GARMIN_UTENTE_2);
    deposito.cancellazioniRichieste.set(UTENTE_A, orologio.ora());
    garmin.guasti.set(GARMIN_REGISTRATION_URL, []);
    const { configFinta } = await import("./prova-sintetica");
    const conteggi = await accodaCancellazioniInSospeso({
      config: configFinta() as never, deposito, trasporto: garmin.trasporto, ora: orologio.ora,
      casuale: () => "x".repeat(43), uuid: () => crypto.randomUUID(),
    });
    expect(conteggi).toMatchObject({ richieste: 1, completate: 1, in_coda: 0, errori: 0 });
    expect(deposito.revoche.size).toBe(0);
    expect(deposito.conn.get(UTENTE_A)?.stato).toBe("chiusa");
    expect(deposito.conn.get("bbbbbbbb-0000-4000-8000-00000000000b")?.stato).toBe("attiva");
    nessunaFuga([JSON.stringify(conteggi)]);
  });
});

describe("log e risposte: nessun segreto su un percorso con errori", () => {
  it("un giro completo con guasti non lascia token, codici, state, ID Garmin o corpi upstream", async () => {
    const testi: string[] = [];
    garmin.guasti.set(GARMIN_TOKEN_URL, [{ status: 400, corpo: SENTINELLA_UPSTREAM }]);
    testi.push(JSON.stringify((await collega()).corpo));
    testi.push(JSON.stringify((await collega()).corpo));
    orologio.avanza(86400);
    testi.push(await (await gestisciVerifica(richiesta("POST", `${P}/verify`, JWT_A, {}), deps)).text());
    garmin.guasti.set(GARMIN_REGISTRATION_URL, ["rete"]);
    testi.push(await (await gestisciScollegamento(richiesta("DELETE", P, JWT_A), deps)).text());
    testi.push(await (await gestisciScollegamento(richiesta("DELETE", P, JWT_A), deps)).text());
    nessunaFuga(testi);
    expect(uscita.length).toBeGreaterThan(0);
    for (const riga of uscita) expect(riga).toMatch(/^\{"garmin":"[a-z_]+"/);
  });
});
