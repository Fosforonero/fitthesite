/**
 * 194 (3/12/2026 notte, decisione 1 di Matteo): prima di aprire Garmin, una
 * build con la VECCHIA informativa (la 193, tag v3.12.0+193 = 2860ce88a) non
 * deve poter avviare nuovi collegamenti; la revoca deve restare disponibile.
 *
 * Contratto (stato-lavoro/194/provider-6/garmin-sito/CONTRATTO-INFORMATIVA.md):
 * l'app che mostra l'informativa Garmin approvata manda, su OGNI richiesta a
 * /api/v1/garmin/connection*, l'intestazione `x-fitmesh-garmin-informativa: 2`.
 * La 193 manda solo `authorization` e `x-fitmesh-garmin-contract: 1`
 * (garmin_backend_bridge_http.dart:74 e :219 del tag), quindi:
 *  - POST /start senza l'intestazione (o con un valore diverso): 426
 *    `aggiorna_app`, PRIMA del JWT, del deposito e di Garmin;
 *  - GET /connection senza: mai `disponibile:true` (la 193 non mostra la riga
 *    ne' il «Connetti» con la vecchia informativa), ma la connessione esistente
 *    si vede, cosi' la 193 propone «Disconnetti»;
 *  - DELETE /connection senza: lo scollegamento e la revoca funzionano come prima.
 *
 * I valori sono scritti qui a mano di proposito: sono il contratto con l'app.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GARMIN_INFORMATIVA_HEADER, GARMIN_INFORMATIVA_VERSIONE } from "./config";
import { DepositoMemoria } from "./deposito-memoria";
import {
  gestisciAvvio, gestisciCallbackGarmin, gestisciCompletamento, gestisciScollegamento, gestisciStato,
  type DipendenzeRoute,
} from "./http";
import {
  GARMIN_UTENTE_1, GarminFinto, JWT_A, UTENTE_A, deepLinkDaPagina, dipendenzeFinte, richiesta,
  richiestaVecchiaApp,
} from "./prova-sintetica";

const P = "/api/v1/garmin/connection";
const H = "x-fitmesh-garmin-informativa";

let garmin: GarminFinto;
let memoria: DepositoMemoria;
let deps: DipendenzeRoute;
let chiamate: { autentica: number; deposito: number };

const json = async (r: Response) => (await r.json()) as Record<string, any>;

beforeEach(() => {
  garmin = new GarminFinto();
  garmin.utente(GARMIN_UTENTE_1);
  memoria = new DepositoMemoria();
  ({ deps, chiamate } = dipendenzeFinte({ garmin, deposito: memoria }));
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

/** A (tester) si collega con l'app nuova. */
async function collegaA() {
  const avvio = await json(await gestisciAvvio(richiesta("POST", `${P}/start`, JWT_A, {}), deps));
  const cb = await gestisciCallbackGarmin(new Request(garmin.autorizza(avvio.authorizeUrl, GARMIN_UTENTE_1)), deps);
  const ritorno = (await deepLinkDaPagina(cb)).searchParams.get("ritorno");
  const fine = await gestisciCompletamento(richiesta("POST", `${P}/complete`, JWT_A, { ritorno }), deps);
  expect(fine.status).toBe(200);
}

describe("contratto: nome e valore dell'intestazione", () => {
  it("le costanti del server sono quelle del contratto con l'app", () => {
    expect(GARMIN_INFORMATIVA_HEADER).toBe(H);
    expect(GARMIN_INFORMATIVA_VERSIONE).toBe("2");
  });

  it("l'app nuova dei test (richiesta) la manda; la vecchia (richiestaVecchiaApp) no", () => {
    expect(richiesta("GET", P, JWT_A).headers.get(H)).toBe("2");
    const vecchia = richiestaVecchiaApp("GET", P, JWT_A);
    expect(vecchia.headers.has(H)).toBe(false);
    expect(vecchia.headers.get("x-fitmesh-garmin-contract")).toBe("1");
  });
});

describe("POST /start con la vecchia informativa: 426 aggiorna_app prima di tutto", () => {
  it("senza intestazione: 426, corpo v1 leggibile dalla 193, nessun JWT letto, nessun deposito, nessuna chiamata a Garmin", async () => {
    const r = await gestisciAvvio(richiestaVecchiaApp("POST", `${P}/start`, JWT_A, {}), deps);
    expect(r.status).toBe(426);
    expect(r.headers.get("x-fitmesh-garmin-contract")).toBe("1");
    expect(await json(r)).toEqual({ contractVersion: 1, error: "aggiorna_app", riprovabile: false });
    expect(chiamate).toEqual({ autentica: 0, deposito: 0 });
    expect(garmin.richieste).toEqual([]);
    expect(memoria.tx).toEqual([]);
  });

  it("valori diversi da \"2\" valgono come assenza", async () => {
    for (const v of ["", "1", "3", "2x", "02", "v2"]) {
      const r = await gestisciAvvio(richiestaVecchiaApp("POST", `${P}/start`, JWT_A, {}, { [H]: v }), deps);
      expect(r.status, `valore ${JSON.stringify(v)}`).toBe(426);
    }
    expect(chiamate.deposito).toBe(0);
    expect(memoria.tx).toEqual([]);
  });

  it("controllo: con \"2\" l'avvio procede (201) e apre la transazione (gli spazi attorno li toglie Headers)", async () => {
    const r = await gestisciAvvio(richiestaVecchiaApp("POST", `${P}/start`, JWT_A, {}, { [H]: " 2 " }), deps);
    expect(r.status).toBe(201);
    expect(memoria.tx.length).toBe(1);
  });

  it("a interruttore spento vince 503 garmin_non_disponibile (la 193 lo legge come «non disponibile»)", async () => {
    deps.config = () => ({ enabled: false, completa: false }) as never;
    const r = await gestisciAvvio(richiestaVecchiaApp("POST", `${P}/start`, JWT_A, {}), deps);
    expect(r.status).toBe(503);
    expect((await json(r)).error).toBe("garmin_non_disponibile");
  });
});

describe("GET /connection con la vecchia informativa: mai disponibile, connessione visibile", () => {
  it("account ammesso senza connessione: disponibile=false e stato non_disponibile (la 193 nasconde la riga)", async () => {
    const r = await gestisciStato(richiestaVecchiaApp("GET", P, JWT_A), deps);
    expect(r.status).toBe(200);
    expect(await json(r)).toMatchObject({ disponibile: false, connessione: { stato: "non_disponibile" } });
  });

  it("apertura pubblica: senza intestazione resta disponibile=false", async () => {
    deps.disponibilita = () => ({ pubblica: true, tester: new Set() });
    expect((await json(await gestisciStato(richiestaVecchiaApp("GET", P, JWT_A), deps))).disponibile).toBe(false);
    expect((await json(await gestisciStato(richiesta("GET", P, JWT_A), deps))).disponibile).toBe(true);
  });

  it("connessione esistente: disponibile=false con la connessione (la 193 mostra solo «Disconnetti»)", async () => {
    await collegaA();
    const r = await json(await gestisciStato(richiestaVecchiaApp("GET", P, JWT_A), deps));
    expect(r).toMatchObject({ disponibile: false, connessione: { stato: "collegato" } });
  });

  it("controllo: con l'intestazione l'account ammesso vede disponibile=true", async () => {
    const r = await json(await gestisciStato(richiesta("GET", P, JWT_A), deps));
    expect(r).toMatchObject({ disponibile: true, connessione: { stato: "non_collegato" } });
  });
});

describe("DELETE /connection con la vecchia informativa: la revoca resta disponibile", () => {
  it("scollegamento confermato con revoca presso Garmin, senza intestazione", async () => {
    await collegaA();
    const prima = garmin.revocheRicevute;
    const r = await gestisciScollegamento(richiestaVecchiaApp("DELETE", P, JWT_A, { motivo: "utente" }), deps);
    expect(r.status).toBe(200);
    expect(await json(r)).toMatchObject({ esitoRevoca: "confermata", connessione: { stato: "non_collegato" } });
    expect(garmin.revocheRicevute).toBe(prima + 1);
  });

  it("cancellazione dell'account dalla 193: revoca come prima", async () => {
    await collegaA();
    const r = await gestisciScollegamento(
      richiestaVecchiaApp("DELETE", P, JWT_A, { motivo: "cancellazione_account" }), deps);
    expect(r.status).toBe(200);
    expect((await json(r)).esitoRevoca).toBe("confermata");
  });
});
