/**
 * 193 (27/11/2026, revisione R2 delle correzioni Garmin, rilievi minori m1-m4).
 *
 * Fonti:
 *  - Garmin OAuth2 PKCE 2.0 §3 «Refresh Token» (copia privata in
 *    stato-lavoro/193/garmin-193/log/oauth2-pkce-2.0-privata.txt): «We return a
 *    new refresh token every time you get a new access token». Un 200 del token
 *    endpoint vuol dire che Garmin ha GIA' emesso un refresh nuovo: se il corpo
 *    non si legge, quel refresh e' perso come quando il salvataggio fallisce.
 *  - RFC 6749 §5.2 (https://www.rfc-editor.org/rfc/rfc6749#section-5.2): 401 /
 *    `invalid_client` = autenticazione del client.
 *  - Vercel «Functions Limits» > «Max duration» e «Managing Cron Jobs» (vedi
 *    cron-budget.test.ts): oltre maxDuration la funzione e' terminata, nessun
 *    ritentativo.
 *
 * Regole provate qui:
 *  - m2: 200 con corpo interrotto, troncato o incompleto = `conferma_persa`
 *    (non un errore transitorio generico), contata e registrata, anche col
 *    trasporto reale quando la lettura del corpo si interrompe dopo il 200;
 *  - m3: nella cancellazione il residuo del budget si controlla SUBITO prima di
 *    ogni chiamata a Garmin (rinnovo e DELETE), dopo lease e letture del
 *    database; un'eccezione del salvataggio dopo il 200 in accessTokenValido e'
 *    registrata come `rinnovo_conferma_persa`;
 *  - m4: anche le cancellazioni hanno l'interruttore dei rifiuti del client
 *    (due rifiuti consecutivi del token endpoint, poi nessuna chiamata al token
 *    endpoint); la DELETE con un access ancora valido parte comunque;
 *  - m1: due utenti rifiutati per conto loro in testa (o in coda) all'elenco
 *    non bloccano per giorni chi viene dopo: il verso dell'elenco si alterna
 *    ogni giorno.
 *
 * Garmin finto, deposito in memoria, orologio finto, nessuna rete (fetch spento
 * o finto).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { classificaErroreRinnovo, ErroreUpstream, rinnovaToken } from "./client-oauth";
import { gestisciCronCancellazioni } from "./cron";
import { GARMIN_REGISTRATION_URL, GARMIN_TOKEN_URL, POLITICA } from "./config";
import { casuale43, decifra } from "./cripto";
import { DepositoMemoria } from "./deposito-memoria";
import {
  CHIAVE_FINTA, CLIENT_ID_FINTO, CLIENT_SECRET_FINTO, GarminFinto, Orologio, SENTINELLA_UPSTREAM, collegaDiretto,
  configFinta, utenteSintetico,
} from "./prova-sintetica";
import { accessTokenValido, type ConfigCompleta, type DipendenzeServizio } from "./servizio";
import { trasportoReale, type RichiestaGarmin, type RispostaGarmin } from "./trasporto";

const GIORNO = 86_400;
const T = POLITICA.timeoutHttpMs;
const S = POLITICA.margineSalvataggioMs;
const B = POLITICA.budgetCronMs;
const SEGRETO = "cron-segreto-finto-minori";
const ENV_ON = {
  CRON_SECRET: SEGRETO,
  GARMIN_DIRECT_ENABLED: "true",
  GARMIN_CLIENT_ID: CLIENT_ID_FINTO,
  GARMIN_CLIENT_SECRET: CLIENT_SECRET_FINTO,
  GARMIN_TOKEN_ENC_KEY: CHIAVE_FINTA.toString("base64"),
};
/** Solo cancellazioni: a flag spento il cron non fa rinnovi programmati. */
const ENV_CANC = { ...ENV_ON, GARMIN_DIRECT_ENABLED: undefined };
/** Il segreto del client e' stato ruotato nel portale Garmin: il finto risponde 401 invalid_client. */
const ENV_CANC_SEGRETO_RUOTATO = { ...ENV_CANC, GARMIN_CLIENT_SECRET: "segreto-ruotato-finto" };

let garmin: GarminFinto;
let deposito: DepositoMemoria;
let orologio: Orologio;
let sd: DipendenzeServizio;
let righe: string[];
/** Durata finta (ms) di ogni chiamata a Garmin. */
let costo: (r: RichiestaGarmin) => number;
/** Rifiuto per un SINGOLO utente sul token endpoint (non documentato da Garmin, ma non escluso). */
let rifiutoPerUtente: ((owner: string) => RispostaGarmin | null) | null;

const adessoMs = () => orologio.ora().getTime();

const trasporto = async (r: RichiestaGarmin): Promise<RispostaGarmin> => {
  orologio.avanza(costo(r) / 1000);
  if (r.url === GARMIN_TOKEN_URL && rifiutoPerUtente) {
    const rt = new URLSearchParams(r.body ?? "").get("refresh_token");
    for (const [owner, c] of deposito.conn) {
      if (!rt || !c.refresh || decifra(CHIAVE_FINTA, "k1", "refresh", owner, c.refresh) !== rt) continue;
      const risposta = rifiutoPerUtente(owner);
      if (risposta) {
        garmin.richieste.push(r);
        return risposta;
      }
    }
  }
  return garmin.trasporto(r);
};

beforeEach(() => {
  garmin = new GarminFinto();
  deposito = new DepositoMemoria();
  orologio = new Orologio();
  costo = () => 0;
  rifiutoPerUtente = null;
  righe = [];
  sd = {
    config: configFinta() as ConfigCompleta, deposito, trasporto, ora: orologio.ora,
    casuale: casuale43, uuid: () => crypto.randomUUID(),
  };
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("nessuna rete"); }));
  for (const m of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => { righe.push(a.map(String).join(" ")); });
  }
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function cron(env: Record<string, string | undefined>) {
  const r = await gestisciCronCancellazioni(new Request("https://www.fitmesh.fit/api/cron/garmin-cancellazioni", {
    headers: { authorization: `Bearer ${SEGRETO}` },
  }), {
    env, creaAdmin: () => { throw new Error("deposito iniettato"); }, creaDeposito: () => deposito,
    trasporto, ora: orologio.ora, adessoMs,
  });
  expect(r.status).toBe(200);
  const testo = await r.text();
  return { j: JSON.parse(testo) as Record<string, any>, testo };
}

const rinnoviChiesti = () =>
  garmin.richieste.filter((r) => r.url === GARMIN_TOKEN_URL && new URLSearchParams(r.body ?? "").get("grant_type") === "refresh_token");
const deleteChieste = () => garmin.richieste.filter((r) => r.url === GARMIN_REGISTRATION_URL);
const oauth = (status: number, error: string): RispostaGarmin =>
  ({ status, testo: JSON.stringify({ error, error_description: SENTINELLA_UPSTREAM }) });

/** Collega n utenti a un minuto l'uno dall'altro: il primo ha il refresh che scade per primo. */
async function collegaInOrdine(n: number, da = 1) {
  const utenti: string[] = [];
  for (let i = 0; i < n; i += 1) {
    const u = utenteSintetico(da + i);
    await collegaDiretto(sd, garmin, u, `garmin-finto-minori-${da + i}`);
    utenti.push(u);
    orologio.avanza(60);
  }
  return utenti;
}

function istantanea(owner: string) {
  const c = deposito.conn.get(owner)!;
  return { stato: c.stato, access: c.access, refresh: c.refresh, versioneToken: c.versioneToken };
}

// ── m2 ──────────────────────────────────────────────────────────────────────

describe("m2: un 200 del token endpoint con corpo interrotto o malformato e' una conferma persa", () => {
  const cred = { clientId: CLIENT_ID_FINTO, clientSecret: CLIENT_SECRET_FINTO, metodo: "body" as const };
  async function errore(t: Parameters<typeof rinnovaToken>[0]) {
    try {
      await rinnovaToken(t, cred, "refresh-finto");
    } catch (e) {
      return e;
    }
    throw new Error("atteso un errore");
  }

  it.each([
    ["corpo vuoto (lettura interrotta: il trasporto reale restituisce testo vuoto)", ""],
    ["JSON troncato", '{"access_token":"a'],
    ["JSON incompleto", JSON.stringify({ access_token: "a", token_type: "bearer" })],
  ])("200 con %s: status 200 conservato, classe conferma_persa", async (_n, testo) => {
    const e = await errore(async () => ({ status: 200, testo }));
    expect(e).toBeInstanceOf(ErroreUpstream);
    expect(e).toMatchObject({ categoria: "risposta_non_valida", status: 200 });
    expect(classificaErroreRinnovo(e)).toBe("conferma_persa");
  });

  it("trasporto reale: la lettura del corpo si interrompe dopo il 200 -> conferma_persa", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(new ReadableStream({
      start(c) {
        c.enqueue(new TextEncoder().encode('{"access_token":"'));
        c.error(new Error("connessione interrotta"));
      },
    }), { status: 200, headers: { "content-type": "application/json" } })));
    const e = await errore(trasportoReale);
    expect(e).toMatchObject({ categoria: "risposta_non_valida", status: 200 });
    expect(classificaErroreRinnovo(e)).toBe("conferma_persa");
  });

  it("un errore di risposta senza 2xx resta com'era (transitorio)", () => {
    expect(classificaErroreRinnovo(new ErroreUpstream("risposta_non_valida"))).toBe("transitorio");
    expect(classificaErroreRinnovo(new ErroreUpstream("timeout"))).toBe("transitorio");
  });

  it("rinnovo programmato: contata come conferma persa (non errore), registrata, connessione attiva e lease libera", async () => {
    const [u] = await collegaInOrdine(1);
    orologio.avanza(80 * GIORNO);
    // Garmin emette un refresh nuovo (il finto invalida il vecchio) ma il corpo e' incompleto.
    garmin.rispostaTokenForzata = { access_token: "a" };
    const { j, testo } = await cron(ENV_ON);
    expect(j.rinnovi).toMatchObject({ candidati: 1, rinnovati: 0, conferme_perse: 1, errori: 0, riautorizzazione: 0 });
    expect(righe.join("\n")).toContain('"garmin":"rinnovo_conferma_persa"');
    expect(deposito.conn.get(u)).toMatchObject({ stato: "attiva", leaseId: null, versioneToken: 1 });
    expect(testo).not.toContain(SENTINELLA_UPSTREAM);
  });

  it("cancellazione nel cron: il 200 illeggibile sul rinnovo e' contato come conferma persa", async () => {
    const [u] = await collegaInOrdine(1);
    orologio.avanza(GIORNO);
    deposito.cancellazioniRichieste.add(u);
    garmin.guasti.set(GARMIN_TOKEN_URL, [{ status: 200, corpo: "" }]);
    const { j } = await cron(ENV_CANC);
    expect(j).toMatchObject({ incerta: 1, confermata: 0, conferme_perse: 1 });
    expect(righe.join("\n")).toContain('"garmin":"rinnovo_conferma_persa"');
    expect(deposito.conn.get(u)?.refresh).not.toBeNull();
  });
});

// ── m3 ──────────────────────────────────────────────────────────────────────

describe("m3: nella cancellazione il residuo si controlla subito prima di ogni chiamata a Garmin", () => {
  it("lease ottenuta lentamente: il rinnovo non parte, nessuna chiamata, rinviata, token intatti, resta da revocare", async () => {
    const [u] = await collegaInOrdine(1);
    orologio.avanza(GIORNO);
    deposito.cancellazioniRichieste.add(u);
    const prima = istantanea(u);
    const originale = deposito.rinnovoAcquisisci.bind(deposito);
    // 45 s di budget: il controllo iniziale (2T + S = 35 s) passa; dopo una lease da 15 s ne restano 30.
    vi.spyOn(deposito, "rinnovoAcquisisci").mockImplementationOnce(async (...a) => {
      orologio.avanza(15);
      return originale(...a);
    });
    const { j } = await cron(ENV_CANC);
    expect(j).toMatchObject({ rinviati: 1, confermata: 0, incerta: 0 });
    expect(rinnoviChiesti()).toHaveLength(0);
    expect(deleteChieste()).toHaveLength(0);
    expect({ ...istantanea(u), stato: undefined }).toEqual({ ...prima, stato: undefined });
    expect(deposito.conn.get(u)?.leaseId).toBeNull();
    expect(await deposito.cancellazioniDaRevocare(10)).toContain(u);
  });

  it("access ancora valido ma letture del database lente: la DELETE non parte se il residuo non copre una chiamata", async () => {
    const [u] = await collegaInOrdine(1);
    deposito.cancellazioniRichieste.add(u);
    const originale = deposito.tokenLeggi.bind(deposito);
    // Dopo 30 s di lettura restano 15 s, meno di T + S = 20 s.
    vi.spyOn(deposito, "tokenLeggi").mockImplementationOnce(async (...a) => {
      orologio.avanza(30);
      return originale(...a);
    });
    const { j } = await cron(ENV_CANC);
    expect(j).toMatchObject({ rinviati: 1, confermata: 0 });
    expect(deleteChieste()).toHaveLength(0);
    expect(deposito.conn.get(u)?.refresh).not.toBeNull();
    expect(await deposito.cancellazioniDaRevocare(10)).toContain(u);
  });

  it("rinnovo riuscito ma salvataggio lento: il nuovo refresh e' salvato, la DELETE non parte; il giorno dopo e' confermata", async () => {
    const [u] = await collegaInOrdine(1);
    orologio.avanza(GIORNO);
    deposito.cancellazioniRichieste.add(u);
    const originale = deposito.rinnovoConferma.bind(deposito);
    // Dopo il rinnovo (0 s) e un salvataggio da 26 s restano 19 s, meno di T + S.
    vi.spyOn(deposito, "rinnovoConferma").mockImplementationOnce(async (...a) => {
      orologio.avanza(26);
      return originale(...a);
    });
    const { j } = await cron(ENV_CANC);
    expect(j).toMatchObject({ rinviati: 1, confermata: 0 });
    expect(rinnoviChiesti()).toHaveLength(1);
    expect(deleteChieste()).toHaveLength(0);
    expect(deposito.conn.get(u)?.versioneToken).toBe(2);
    vi.mocked(deposito.rinnovoConferma).mockRestore();
    const g2 = await cron(ENV_CANC);
    expect(g2.j).toMatchObject({ confermata: 1, rinviati: 0 });
    expect(garmin.revocheRicevute).toBe(1);
  });

  it("controllo della DELETE con residuo esattamente T + S: parte", async () => {
    const [u] = await collegaInOrdine(1);
    deposito.cancellazioniRichieste.add(u);
    const originale = deposito.tokenLeggi.bind(deposito);
    vi.spyOn(deposito, "tokenLeggi").mockImplementationOnce(async (...a) => {
      orologio.avanza((B - T - S) / 1000);
      return originale(...a);
    });
    const { j } = await cron(ENV_CANC);
    expect(j).toMatchObject({ confermata: 1, rinviati: 0 });
  });

  it("accessTokenValido: un'eccezione del salvataggio dopo il 200 e' registrata come rinnovo_conferma_persa", async () => {
    const [u] = await collegaInOrdine(1);
    orologio.avanza(GIORNO);
    vi.spyOn(deposito, "rinnovoConferma").mockRejectedValueOnce(new Error("db giu'"));
    await expect(accessTokenValido(sd, u)).rejects.toThrow();
    const log = righe.join("\n");
    expect(log).toContain('"garmin":"rinnovo_conferma_persa"');
    expect(log).toContain('"motivo":"errore_salvataggio"');
    expect(log).not.toContain("db giu'");
  });

  it("nel cron delle cancellazioni la stessa eccezione e' contata come conferma persa", async () => {
    const [u] = await collegaInOrdine(1);
    orologio.avanza(GIORNO);
    deposito.cancellazioniRichieste.add(u);
    vi.spyOn(deposito, "rinnovoConferma").mockRejectedValueOnce(new Error("db giu'"));
    const { j } = await cron(ENV_CANC);
    expect(j).toMatchObject({ incerta: 1, conferme_perse: 1 });
  });
});

// ── m4 ──────────────────────────────────────────────────────────────────────

describe("m4: interruttore dei rifiuti del client anche nelle cancellazioni", () => {
  it.each([
    ["la DELETE con access valido dopo l'interruzione", [0, 1, 4, 2, 3]],
    ["la DELETE con access valido fra i due rifiuti (non azzera il conto)", [0, 4, 1, 2, 3]],
  ])("segreto ruotato: due rifiuti consecutivi del token endpoint, poi nessuna chiamata al token endpoint; %s parte", async (_n, ordine) => {
    const vecchi = await collegaInOrdine(4);
    orologio.avanza(GIORNO); // access scaduto per i primi quattro
    const [fresco] = await collegaInOrdine(1, 5); // access ancora valido
    const tutti = [...vecchi, fresco];
    for (const i of ordine) deposito.cancellazioniRichieste.add(tutti[i]);
    const prima = vecchi.map((u) => deposito.conn.get(u)!.refresh);

    const { j, testo } = await cron(ENV_CANC_SEGRETO_RUOTATO);
    expect(rinnoviChiesti()).toHaveLength(POLITICA.rifiutiClientPerFermare);
    expect(j).toMatchObject({ confermata: 1, incerta: 2, rifiuti_client: 2, fermate_client: 2, errori: 0 });
    expect(garmin.revocheRicevute).toBe(1);
    expect(vecchi.map((u) => deposito.conn.get(u)!.refresh)).toEqual(prima);
    for (const u of vecchi) expect(await deposito.cancellazioniDaRevocare(10)).toContain(u);
    expect(righe.join("\n")).toContain("credenziali_client_rifiutate");
    expect(`${testo}\n${righe.join("\n")}`).not.toContain(SENTINELLA_UPSTREAM);

    // Segreto corretto all'esecuzione dopo: le quattro rimaste sono revocate.
    const g2 = await cron(ENV_CANC);
    expect(g2.j).toMatchObject({ confermata: 4, fermate_client: 0, rifiuti_client: 0 });
    expect(garmin.revocheRicevute).toBe(5);
  });

  it("un solo rifiuto del client fra le cancellazioni non ferma le altre", async () => {
    const utenti = await collegaInOrdine(3);
    orologio.avanza(GIORNO);
    for (const u of utenti) deposito.cancellazioniRichieste.add(u);
    garmin.guasti.set(GARMIN_TOKEN_URL, [{ status: 401, corpo: JSON.stringify({ error: "invalid_client" }) }]);
    const { j } = await cron(ENV_CANC);
    expect(j).toMatchObject({ confermata: 2, incerta: 1, rifiuti_client: 1, fermate_client: 0 });
    expect(rinnoviChiesti()).toHaveLength(3);
  });
});

// ── m1 ──────────────────────────────────────────────────────────────────────

describe("m1: rifiuti di singoli utenti non bloccano per giorni chi viene dopo nell'elenco", () => {
  it.each([
    ["in testa all'elenco (refresh piu' vicini alla scadenza)", [0, 1]],
    ["in coda all'elenco", [3, 4]],
  ])("due utenti rifiutati %s: in due esecuzioni consecutive tutti gli altri sono rinnovati", async (_n, posti) => {
    const utenti = await collegaInOrdine(5);
    const rifiutati = new Set(posti.map((i) => utenti[i]));
    const buoni = utenti.filter((u) => !rifiutati.has(u));
    rifiutoPerUtente = (owner) => (rifiutati.has(owner) ? oauth(401, "invalid_client") : null);
    const prima = [...rifiutati].map(istantanea);
    orologio.avanza(80 * GIORNO);

    for (let giorno = 0; giorno < 2; giorno += 1) {
      const { j } = await cron(ENV_ON);
      expect(j.rinnovi.riautorizzazione).toBe(0);
      orologio.avanza(GIORNO);
    }
    for (const u of buoni) expect(deposito.conn.get(u)).toMatchObject({ stato: "attiva", versioneToken: 2, leaseId: null });
    // I rifiutati restano com'erano: nessuna revoca, token intatti.
    expect([...rifiutati].map(istantanea)).toEqual(prima);
  });

  it("segreto ruotato per tutti: in ogni esecuzione, in entrambi i versi, al massimo due chiamate", async () => {
    await collegaInOrdine(4);
    orologio.avanza(80 * GIORNO);
    const env = { ...ENV_ON, GARMIN_CLIENT_SECRET: "segreto-ruotato-finto" };
    for (let giorno = 1; giorno <= 2; giorno += 1) {
      const { j } = await cron(env);
      expect(j.rinnovi).toMatchObject({ candidati: 4, rifiuti_client: 2, rinviati: 2, interruzione: "client_rifiutato" });
      expect(rinnoviChiesti()).toHaveLength(2 * giorno);
      orologio.avanza(GIORNO);
    }
  });
});
