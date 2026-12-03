/**
 * Gestori Polar: flusso completo con archivio in memoria e Polar finto.
 * Nessuna rete, nessun database, nessun segreto reale.
 */
import { describe, expect, it } from "vitest";

import {
  POLAR_AUTHORIZATION_URL,
  POLAR_REDIRECT_URI,
  SCHEMA_RITORNO_APP,
} from "./costanti";
import { ClientAccessLink, type EsitoPolar, type RispostaToken } from "./accesslink";
import { chiaveDaBase64, decifra, hashOpaco } from "./custodia";
import {
  durataIsoSec,
  gestisciAnnulla,
  gestisciAvvio,
  gestisciCallback,
  gestisciCompleta,
  gestisciEsercizi,
  gestisciScollega,
  gestisciStato,
  mappaEsercizio,
  type DipendenzePolar,
} from "./gestori";
import { StoreMemoria } from "./store-memoria";

/* ───────────────────────── banco di prova ───────────────────────── */

const CHIAVE_B64 = Buffer.alloc(32, 7).toString("base64");
const CLIENT_ID = "client-id-sintetico";
const CLIENT_SECRET = "SEGRETO-SINTETICO-DEL-CLIENT";
const TOKEN_POLAR = "TOKEN-POLAR-SINTETICO-AAAA";
const UID_POLAR = "987654321";
const CODICE = "codice-di-autorizzazione-sintetico";
const A = "11111111-1111-1111-1111-111111111111";
const B = "22222222-2222-2222-2222-222222222222";

class PolarFinto extends ClientAccessLink {
  chiamate: string[] = [];
  tokenUsati: string[] = [];
  memberIdRegistrati: string[] = [];
  scambio: EsitoPolar<RispostaToken> = {
    ok: true,
    dati: { accessToken: TOKEN_POLAR, polarUserId: UID_POLAR, scadeTraSec: null },
  };
  registrazione: EsitoPolar<"registrato" | "gia_registrato"> = { ok: true, dati: "registrato" };
  deregistrazione: EsitoPolar<true> = { ok: true, dati: true };
  esercizi: EsitoPolar<Record<string, unknown>[]> = { ok: true, dati: [] };
  /** Se impostata, la chiamata a Polar resta sospesa finche' la promessa non si risolve. */
  sospendiEsercizi: Promise<void> | null = null;
  sospendiDeregistra: Promise<void> | null = null;

  override async scambiaCodice(codice: string): Promise<EsitoPolar<RispostaToken>> {
    this.chiamate.push(`scambio:${codice}`);
    return this.scambio;
  }
  override async registraUtente(accessToken: string, memberId: string) {
    this.chiamate.push("registra");
    this.tokenUsati.push(accessToken);
    this.memberIdRegistrati.push(memberId);
    return this.registrazione;
  }
  override async deregistraUtente(polarUserId: string, accessToken: string) {
    this.chiamate.push(`deregistra:${polarUserId}`);
    this.tokenUsati.push(accessToken);
    if (this.sospendiDeregistra) await this.sospendiDeregistra;
    return this.deregistrazione;
  }
  override async elencaEsercizi(accessToken: string) {
    this.chiamate.push("esercizi");
    this.tokenUsati.push(accessToken);
    if (this.sospendiEsercizi) await this.sospendiEsercizi;
    return this.esercizi;
  }
}

interface Banco {
  d: DipendenzePolar;
  store: StoreMemoria;
  polar: PolarFinto;
  ora: { t: Date };
  contatori: { auth: number; store: number; config: number };
  stato: { abilitato: boolean; config: boolean; limite: boolean };
}

function banco(): Banco {
  const store = new StoreMemoria();
  const polar = new PolarFinto();
  const ora = { t: new Date("2026-11-03T10:00:00Z") };
  const contatori = { auth: 0, store: 0, config: 0 };
  const stato = { abilitato: true, config: true, limite: true };
  const d: DipendenzePolar = {
    abilitato: () => stato.abilitato,
    disponibilita: () => ({ pubblica: true, tester: new Set<string>() }),
    config: () => {
      contatori.config++;
      return stato.config
        ? { clientId: CLIENT_ID, clientSecret: CLIENT_SECRET, chiave: chiaveDaBase64(CHIAVE_B64)! }
        : null;
    },
    store: () => {
      contatori.store++;
      return store;
    },
    polar,
    autentica: async (req) => {
      contatori.auth++;
      const h = req.headers.get("authorization");
      const m = h?.match(/^Bearer user-(.+)$/);
      if (!m) {
        return new Response(JSON.stringify({ error: "missing_bearer_token" }), { status: 401 });
      }
      return { userId: m[1] === "A" ? A : m[1] === "B" ? B : m[1] };
    },
    limite: () => stato.limite,
    adesso: () => ora.t,
  };
  return { d, store, polar, ora, contatori, stato };
}

const req = (metodo: string, percorso: string, utente?: string, corpo?: unknown) =>
  new Request(`https://www.fitmesh.fit${percorso}`, {
    method: metodo,
    headers: {
      ...(utente ? { authorization: `Bearer user-${utente}` } : {}),
      "content-type": "application/json",
    },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });

const leggi = async (r: Response) => ({ stato: r.status, corpo: (await r.json()) as Record<string, any>, testo: "" });

/** Niente segreto o identificativo di Polar in nessun corpo verso l'app. */
function senzaSegreti(testo: string, extra: string[] = []) {
  for (const vietato of [TOKEN_POLAR, CLIENT_SECRET, UID_POLAR, CODICE, CHIAVE_B64, ...extra]) {
    expect(testo, `"${vietato}" non deve comparire`).not.toContain(vietato);
  }
}

/** start + callback: restituisce state, ritorno e la pagina. */
async function autorizza(b: Banco, utente = "A", codice = CODICE) {
  const s = await gestisciAvvio(req("POST", "/api/v1/polar/connection/start", utente, {}), b.d);
  const sj = (await s.json()) as Record<string, any>;
  const state = new URL(sj.authorizeUrl).searchParams.get("state")!;
  const cb = await gestisciCallback(
    new Request(`https://www.fitmesh.fit/api/v1/oauth/polar/callback?code=${codice}&state=${state}`),
    b.d,
  );
  const html = await cb.text();
  const ritorno = /ritorno=([A-Za-z0-9_-]{43})/.exec(html)?.[1] ?? null;
  return { state, ritorno, html, risposta: cb, avvio: sj };
}

async function collega(b: Banco, utente = "A") {
  const { ritorno } = await autorizza(b, utente);
  const r = await gestisciCompleta(req("POST", "/api/v1/polar/connection/complete", utente, { ritorno }), b.d);
  return { risposta: r, ritorno: ritorno! };
}

/* ─────────────────── S1: flag spento e stato ─────────────────── */

describe("flag spento: nessuna chiamata a nessuno", () => {
  it("GET stato: 200 disponibile=false, senza JWT, senza database, senza Polar", async () => {
    const b = banco();
    b.stato.abilitato = false;
    const r = await gestisciStato(req("GET", "/api/v1/polar/connection"), b.d);
    const { stato, corpo } = await leggi(r);
    expect(stato).toBe(200);
    expect(corpo.disponibile).toBe(false);
    expect(corpo.connessione.stato).toBe("non_disponibile");
    expect(corpo.contractVersion).toBe(1);
    expect(r.headers.get("x-fitmesh-polar-contract")).toBe("1");
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(b.contatori).toEqual({ auth: 0, store: 0, config: 0 });
    expect(b.polar.chiamate).toEqual([]);
  });

  // DELETE con un JWT, a flag spento, chiude una connessione esistente (193, 24/11):
  // integrazione-spenta.test.ts. Qui le route di lavoro.
  it("ogni altra route: 503 non_disponibile, nessuna autenticazione ne' archivio", async () => {
    const b = banco();
    b.stato.abilitato = false;
    const risposte = [
      await gestisciAvvio(req("POST", "/x", "A", {}), b.d),
      await gestisciAnnulla(req("POST", "/x", "A", {}), b.d),
      await gestisciCompleta(req("POST", "/x", "A", { ritorno: "x" }), b.d),
      await gestisciEsercizi(req("GET", "/x?da=2026-10-01", "A"), b.d),
    ];
    for (const r of risposte) {
      expect(r.status).toBe(503);
      expect((await r.json()).error).toBe("non_disponibile");
    }
    expect(b.contatori).toEqual({ auth: 0, store: 0, config: 0 });
  });

  it("la callback a flag spento rimanda l'app con esito non_disponibile, senza toccare l'archivio", async () => {
    const b = banco();
    b.stato.abilitato = false;
    const r = await gestisciCallback(
      new Request("https://www.fitmesh.fit/cb?code=abc&state=" + "a".repeat(43)),
      b.d,
    );
    expect(await r.text()).toContain(`${SCHEMA_RITORNO_APP}?esito=non_disponibile`);
    expect(b.contatori.store).toBe(0);
  });
});

describe("flag acceso: autenticazione, limite, configurazione", () => {
  it("senza JWT: 401 e nessun accesso all'archivio", async () => {
    const b = banco();
    const r = await gestisciStato(req("GET", "/x"), b.d);
    expect(r.status).toBe(401);
    expect(b.contatori.store).toBe(0);
  });

  it("limite superato: 429 troppe_richieste", async () => {
    const b = banco();
    b.stato.limite = false;
    const r = await gestisciAvvio(req("POST", "/x", "A", {}), b.d);
    expect(r.status).toBe(429);
    expect((await r.json()).error).toBe("troppe_richieste");
  });

  it("configurazione incompleta: 503 polar_configurazione_incompleta, riprovabile", async () => {
    const b = banco();
    b.stato.config = false;
    const r = await gestisciStato(req("GET", "/x", "A"), b.d);
    expect(r.status).toBe(503);
    const j = await r.json();
    expect(j.error).toBe("polar_configurazione_incompleta");
    expect(j.riprovabile).toBe(true);
  });

  it("stato senza connessione: non_collegato, generazione 0, nessun campo segreto", async () => {
    const b = banco();
    const r = await gestisciStato(req("GET", "/x", "A"), b.d);
    const testo = await r.text();
    const j = JSON.parse(testo);
    expect(j.disponibile).toBe(true);
    expect(j.connessione.stato).toBe("non_collegato");
    expect(j.connessione.generazione).toBe(0);
    expect(j.connessione.datiAggiornati).toBe(false);
    expect(Object.keys(j.connessione)).not.toContain("tokenCifrato");
    senzaSegreti(testo);
  });
});

/* ─────────────── S3: avvio, annulla, callback ─────────────── */

describe("avvio", () => {
  it("201 con URL di autorizzazione corretto; lo state si conserva solo come hash", async () => {
    const b = banco();
    const r = await gestisciAvvio(req("POST", "/x", "A", {}), b.d);
    const testo = await r.text();
    expect(r.status).toBe(201);
    const j = JSON.parse(testo);
    const url = new URL(j.authorizeUrl);
    expect(`${url.origin}${url.pathname}`).toBe(POLAR_AUTHORIZATION_URL);
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("client_id")).toBe(CLIENT_ID);
    expect(url.searchParams.get("redirect_uri")).toBe(POLAR_REDIRECT_URI);
    expect(url.searchParams.get("scope")).toBe("accesslink.read_all");
    const state = url.searchParams.get("state")!;
    expect(state).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(b.store.transazioni).toHaveLength(1);
    expect(b.store.transazioni[0].stateHash).toBe(hashOpaco(state));
    expect(JSON.stringify(b.store.transazioni)).not.toContain(state);
    expect(j.connessione.stato).toBe("in_corso");
    expect(Date.parse(j.scadeIl) - b.ora.t.getTime()).toBe(10 * 60 * 1000);
    expect(testo).not.toContain(CLIENT_SECRET);
  });

  it("un secondo avvio rende superata la prima transazione: il suo state non vale piu'", async () => {
    const b = banco();
    const primo = await gestisciAvvio(req("POST", "/x", "A", {}), b.d);
    const stato1 = new URL(((await primo.json()) as any).authorizeUrl).searchParams.get("state")!;
    await gestisciAvvio(req("POST", "/x", "A", {}), b.d);
    const cb = await gestisciCallback(
      new Request(`https://www.fitmesh.fit/cb?code=${CODICE}&state=${stato1}`),
      b.d,
    );
    expect(await cb.text()).toContain("esito=non_valida");
  });

  it("gia' collegato: 409 polar_gia_collegato; scollegamento in sospeso: 409", async () => {
    const b = banco();
    await collega(b);
    const r = await gestisciAvvio(req("POST", "/x", "A", {}), b.d);
    expect(r.status).toBe(409);
    expect((await r.json()).error).toBe("polar_gia_collegato");

    const riga = (await b.store.leggiConnessione(A))!;
    await b.store.salvaConnessione({ ...riga, stato: "scollegamento_incerto" });
    const r2 = await gestisciAvvio(req("POST", "/x", "A", {}), b.d);
    expect(r2.status).toBe(409);
    expect((await r2.json()).error).toBe("scollegamento_in_sospeso");
  });

  it("da revocato si puo' ricollegare, e la vista dice in_corso", async () => {
    const b = banco();
    await collega(b);
    const riga = (await b.store.leggiConnessione(A))!;
    await b.store.salvaConnessione({ ...riga, stato: "revocato", tokenCifrato: null, polarUserIdCifrato: null });
    const r = await gestisciAvvio(req("POST", "/x", "A", {}), b.d);
    expect(r.status).toBe(201);
    expect(((await r.json()) as any).connessione.stato).toBe("in_corso");
  });

  it("annulla e' idempotente e conta le transazioni annullate", async () => {
    const b = banco();
    await gestisciAvvio(req("POST", "/x", "A", {}), b.d);
    const r1 = await gestisciAnnulla(req("POST", "/x", "A", {}), b.d);
    expect(((await r1.json()) as any).annullate).toBe(1);
    const r2 = await gestisciAnnulla(req("POST", "/x", "A", {}), b.d);
    expect(((await r2.json()) as any).annullate).toBe(0);
  });
});

describe("callback nel browser", () => {
  it("codice buono: pagina con schema FISSO, ritorno di 43 caratteri, mai code ne' state", async () => {
    const b = banco();
    const { state, ritorno, html, risposta } = await autorizza(b);
    expect(ritorno).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(html).toContain(`${SCHEMA_RITORNO_APP}?esito=autorizzata&ritorno=${ritorno}`);
    expect(html).not.toContain(CODICE);
    expect(html).not.toContain(state);
    expect(html).not.toContain("http-equiv=\"refresh\" content=\"0;url=https");
    expect(risposta.status).toBe(200);
    expect(risposta.headers.get("cache-control")).toBe("no-store");
    expect(risposta.headers.get("referrer-policy")).toBe("no-referrer");
    expect(risposta.headers.get("content-security-policy")).toContain("default-src 'none'");
    // il codice e' custodito CIFRATO e NON scambiato
    const tx = b.store.transazioni[0];
    expect(tx.stato).toBe("autorizzata");
    expect(tx.codiceCifrato).not.toContain(CODICE);
    expect(b.polar.chiamate).toEqual([]);
  });

  it("callback ripetuta con lo stesso state: la seconda e' non_valida e la transazione resta com'era", async () => {
    const b = banco();
    const { state } = await autorizza(b);
    const stato0 = b.store.transazioni[0].stato;
    const r = await gestisciCallback(
      new Request(`https://www.fitmesh.fit/cb?code=${CODICE}&state=${state}`),
      b.d,
    );
    expect(await r.text()).toContain("esito=non_valida");
    expect(b.store.transazioni[0].stato).toBe(stato0);
  });

  it("error o assenza di code: rifiutata; lo state malformato o duplicato non tocca niente", async () => {
    const b = banco();
    const s = await gestisciAvvio(req("POST", "/x", "A", {}), b.d);
    const state = new URL(((await s.json()) as any).authorizeUrl).searchParams.get("state")!;

    const mal = await gestisciCallback(new Request("https://www.fitmesh.fit/cb?code=abc&state=corto"), b.d);
    expect(await mal.text()).toContain("esito=non_valida");
    const dup = await gestisciCallback(
      new Request(`https://www.fitmesh.fit/cb?code=abc&state=${state}&state=${state}`),
      b.d,
    );
    expect(await dup.text()).toContain("esito=non_valida");
    expect(b.store.transazioni[0].stato).toBe("in_attesa");

    const err = await gestisciCallback(
      new Request(`https://www.fitmesh.fit/cb?error=access_denied&state=${state}`),
      b.d,
    );
    expect(await err.text()).toContain("esito=rifiutata");
    expect(b.store.transazioni[0].stato).toBe("rifiutata");
  });

  it("senza code ne' error: rifiutata", async () => {
    const b = banco();
    const s = await gestisciAvvio(req("POST", "/x", "A", {}), b.d);
    const state = new URL(((await s.json()) as any).authorizeUrl).searchParams.get("state")!;
    const r = await gestisciCallback(new Request(`https://www.fitmesh.fit/cb?state=${state}`), b.d);
    expect(await r.text()).toContain("esito=rifiutata");
  });

  it("callback tardiva (oltre i 10 minuti): scaduta", async () => {
    const b = banco();
    const s = await gestisciAvvio(req("POST", "/x", "A", {}), b.d);
    const state = new URL(((await s.json()) as any).authorizeUrl).searchParams.get("state")!;
    b.ora.t = new Date(b.ora.t.getTime() + 11 * 60 * 1000);
    const r = await gestisciCallback(
      new Request(`https://www.fitmesh.fit/cb?code=${CODICE}&state=${state}`),
      b.d,
    );
    expect(await r.text()).toContain("esito=scaduta");
  });

  it("un code con caratteri strani non entra: non_valida", async () => {
    const b = banco();
    const s = await gestisciAvvio(req("POST", "/x", "A", {}), b.d);
    const state = new URL(((await s.json()) as any).authorizeUrl).searchParams.get("state")!;
    const r = await gestisciCallback(
      new Request(`https://www.fitmesh.fit/cb?code=${encodeURIComponent('<script>"x')}&state=${state}`),
      b.d,
    );
    const html = await r.text();
    expect(html).toContain("esito=non_valida");
    expect(html).not.toContain("<script>");
  });
});

/* ───────────────────── S4: completamento ───────────────────── */

describe("completamento", () => {
  it("flusso buono: collegato, token cifrato a riposo, member-id opaco, nulla di Polar verso l'app", async () => {
    const b = banco();
    const { risposta, ritorno } = await collega(b);
    const testo = await risposta.text();
    expect(risposta.status).toBe(200);
    const j = JSON.parse(testo);
    expect(j.connessione.stato).toBe("collegato");
    expect(j.connessione.generazione).toBe(1);
    expect(j.connessione.accountRef).toMatch(/^[0-9a-f]{16}$/);
    senzaSegreti(testo, [ritorno]);

    // il token e' cifrato e si apre SOLO con proprietario e scopo giusti
    const riga = (await b.store.leggiConnessione(A))!;
    expect(riga.tokenCifrato).not.toContain(TOKEN_POLAR);
    expect(riga.polarUserIdCifrato).not.toContain(UID_POLAR);
    const chiave = chiaveDaBase64(CHIAVE_B64)!;
    expect(decifra(chiave, riga.tokenCifrato!, `${A}|polar-token`)).toBe(TOKEN_POLAR);
    expect(() => decifra(chiave, riga.tokenCifrato!, `${B}|polar-token`)).toThrow();
    expect(() => decifra(chiave, riga.tokenCifrato!, `${A}|polar-uid`)).toThrow();

    // il member-id e' del backend: non e' l'utente, ne' l'id Polar
    const [memberId] = b.polar.memberIdRegistrati;
    expect(memberId).toMatch(/^[0-9a-f]{32}$/);
    expect(memberId).not.toBe(A);
    expect(memberId).not.toBe(UID_POLAR);
    // il codice si scambia UNA volta, con il codice vero
    expect(b.polar.chiamate.filter((c) => c.startsWith("scambio:"))).toEqual([`scambio:${CODICE}`]);
    // collegato non vuol dire dati ricevuti
    expect(j.connessione.primoDatoRicevutoIl).toBeNull();
    expect(j.connessione.datiAggiornati).toBe(false);
  });

  it("l'id del proprietario nel corpo e' ignorato: vale il JWT", async () => {
    const b = banco();
    const { ritorno } = await autorizza(b, "A");
    const r = await gestisciCompleta(
      req("POST", "/x", "A", { ritorno, ownerUserId: B, userId: B }),
      b.d,
    );
    expect(r.status).toBe(200);
    expect(await b.store.leggiConnessione(B)).toBeNull();
    expect(await b.store.leggiConnessione(A)).not.toBeNull();
  });

  it("utente diverso da chi ha avviato: 403 e la transazione e' bruciata", async () => {
    const b = banco();
    const { ritorno } = await autorizza(b, "A");
    const r = await gestisciCompleta(req("POST", "/x", "B", { ritorno }), b.d);
    expect(r.status).toBe(403);
    expect((await r.json()).error).toBe("transazione_di_altro_utente");
    // nemmeno il vero proprietario puo' piu' usarla
    const r2 = await gestisciCompleta(req("POST", "/x", "A", { ritorno }), b.d);
    expect(r2.status).toBe(409);
    expect((await r2.json()).error).toBe("transazione_gia_usata");
    expect(b.polar.chiamate).toEqual([]);
  });

  it("due completamenti con lo stesso ritorno: UN solo scambio con Polar", async () => {
    const b = banco();
    const { ritorno } = await autorizza(b);
    const [r1, r2] = await Promise.all([
      gestisciCompleta(req("POST", "/x", "A", { ritorno }), b.d),
      gestisciCompleta(req("POST", "/x", "A", { ritorno }), b.d),
    ]);
    const stati = [r1.status, r2.status].sort();
    expect(stati).toEqual([200, 409]);
    expect(b.polar.chiamate.filter((c) => c.startsWith("scambio:"))).toHaveLength(1);
  });

  it("ritorno malformato: 400; oltre i 5 minuti dalla callback: 410", async () => {
    const b = banco();
    const r0 = await gestisciCompleta(req("POST", "/x", "A", { ritorno: "corto" }), b.d);
    expect(r0.status).toBe(400);
    expect((await r0.json()).error).toBe("ritorno_non_valido");

    const { ritorno } = await autorizza(b);
    b.ora.t = new Date(b.ora.t.getTime() + 6 * 60 * 1000);
    const r = await gestisciCompleta(req("POST", "/x", "A", { ritorno }), b.d);
    expect(r.status).toBe(410);
    expect((await r.json()).error).toBe("transazione_scaduta");
    expect(b.polar.chiamate).toEqual([]);
  });

  it("ritorno di una transazione superata o rifiutata: 409", async () => {
    const b = banco();
    const { ritorno } = await autorizza(b);
    await gestisciAnnulla(req("POST", "/x", "A", {}), b.d); // la rende superata
    const r = await gestisciCompleta(req("POST", "/x", "A", { ritorno }), b.d);
    expect(r.status).toBe(409);
    expect((await r.json()).error).toBe("transazione_superata");
  });

  it("ritorno sconosciuto: 400", async () => {
    const b = banco();
    const r = await gestisciCompleta(req("POST", "/x", "A", { ritorno: "z".repeat(43) }), b.d);
    expect(r.status).toBe(400);
  });

  describe("errori di Polar: mai il suo testo, mai una connessione a meta'", () => {
    const casi: [string, EsitoPolar<RispostaToken>, number, string][] = [
      ["rete", { ok: false, tipo: "rete" }, 504, "polar_non_raggiungibile"],
      ["limite", { ok: false, tipo: "limite", attesaSec: 90 }, 503, "polar_limite_richieste"],
      ["risposta non valida", { ok: false, tipo: "non_valida" }, 502, "risposta_polar_non_valida"],
      ["rifiutato", { ok: false, tipo: "rifiutato" }, 502, "scambio_token_fallito"],
      ["401", { ok: false, tipo: "non_autorizzato" }, 502, "scambio_token_fallito"],
    ];
    for (const [nome, esito, status, codice] of casi) {
      it(`scambio: ${nome} -> ${status} ${codice}; la transazione resta consumata; niente connessione`, async () => {
        const b = banco();
        b.polar.scambio = esito;
        const { ritorno } = await autorizza(b);
        const r = await gestisciCompleta(req("POST", "/x", "A", { ritorno }), b.d);
        const j = (await r.json()) as any;
        expect(r.status).toBe(status);
        expect(j.error).toBe(codice);
        expect(j.riprovabile).toBe(false);
        if (nome === "limite") expect(j.attesaSec).toBe(90);
        expect(await b.store.leggiConnessione(A)).toBeNull();
        const di_nuovo = await gestisciCompleta(req("POST", "/x", "A", { ritorno }), b.d);
        expect((await di_nuovo.json()).error).toBe("transazione_gia_usata");
      });
    }

    it("registrazione 403: consensi_polar_mancanti; altro errore: registrazione_polar_fallita; niente connessione", async () => {
      const b = banco();
      b.polar.registrazione = { ok: false, tipo: "non_consentito" };
      const { ritorno } = await autorizza(b);
      const r = await gestisciCompleta(req("POST", "/x", "A", { ritorno }), b.d);
      expect(r.status).toBe(403);
      expect((await r.json()).error).toBe("consensi_polar_mancanti");
      expect(await b.store.leggiConnessione(A)).toBeNull();

      const b2 = banco();
      b2.polar.registrazione = { ok: false, tipo: "server" };
      const { ritorno: r2 } = await autorizza(b2);
      const x = await gestisciCompleta(req("POST", "/x", "A", { ritorno: r2 }), b2.d);
      expect(x.status).toBe(502);
      expect((await x.json()).error).toBe("registrazione_polar_fallita");
    });

    it("409 di Polar (gia' registrato) e' un successo se l'account non e' di un altro proprietario", async () => {
      const b = banco();
      b.polar.registrazione = { ok: true, dati: "gia_registrato" };
      const { risposta } = await collega(b);
      expect(risposta.status).toBe(200);
    });
  });

  it("lo stesso account Polar su un altro proprietario: 409, SENZA registrare e SENZA deregistrare", async () => {
    const b = banco();
    await collega(b, "A");
    const chiamateA = b.polar.chiamate.length;
    const { ritorno } = await autorizza(b, "B");
    const r = await gestisciCompleta(req("POST", "/x", "B", { ritorno }), b.d);
    expect(r.status).toBe(409);
    expect((await r.json()).error).toBe("account_polar_gia_collegato");
    // dopo lo scambio di B: nessuna registrazione, nessuna deregistrazione (revocherebbe il token di A)
    const nuove = b.polar.chiamate.slice(chiamateA);
    expect(nuove.filter((c) => c.startsWith("scambio:"))).toHaveLength(1);
    expect(nuove.some((c) => c === "registra" || c.startsWith("deregistra"))).toBe(false);
    expect(await b.store.leggiConnessione(B)).toBeNull();
  });

  it("scadenza del collegamento solo se Polar la dichiara", async () => {
    const b = banco();
    b.polar.scambio = { ok: true, dati: { accessToken: TOKEN_POLAR, polarUserId: UID_POLAR, scadeTraSec: 3600 } };
    const { risposta } = await collega(b);
    const j = (await risposta.json()) as any;
    expect(j.connessione.scadenzaCollegamentoIl).toBe("2026-11-03T11:00:00.000Z");
  });
});

/* ───────────────────── S5: lettura esercizi ───────────────────── */

const ESERCIZIO = {
  id: "ex-1",
  upload_time: "2026-10-26T08:10:00Z",
  polar_user: "https://www.polaraccesslink.com/v3/users/" + UID_POLAR,
  device: "Polar Vantage V",
  device_id: "AB12CD34",
  start_time: "2026-10-26T08:30:00",
  start_time_utc_offset: 120,
  duration: "PT45M",
  calories: 410,
  distance: 8200.5,
  heart_rate: { average: 140, maximum: 172 },
  sport: "RUNNING",
  detailed_sport_info: "RUNNING",
  club_id: 77,
};

describe("lettura degli esercizi", () => {
  it("formato di scambio: UTC calcolato dall'offset, durata in secondi, solo campi dell'elenco chiuso", async () => {
    const b = banco();
    await collega(b);
    b.polar.esercizi = { ok: true, dati: [ESERCIZIO] };
    const r = await gestisciEsercizi(req("GET", "/api/v1/polar/dati/esercizi?da=2026-10-20&a=2026-11-03", "A"), b.d);
    const testo = await r.text();
    const j = JSON.parse(testo);
    expect(r.status).toBe(200);
    expect(j.ok).toBe("ok_con_dati");
    expect(j.esercizi).toHaveLength(1);
    expect(j.esercizi[0]).toMatchObject({
      sorgente: "polar_accesslink",
      idEsterno: "ex-1",
      categoria: "esercizi",
      inizioUtc: "2026-10-26T06:30:00Z",
      offsetMinuti: 120,
      giornoLocale: "2026-10-26",
      durataSec: 2700,
      valori: { sport: "RUNNING", distanzaMetri: 8200.5, calorie: 410, fcMedia: 140, fcMassima: 172 },
    });
    // nessun altro campo di Polar passa
    for (const vietato of ["polar_user", "device_id", "upload_time", "club_id", UID_POLAR]) {
      expect(testo).not.toContain(vietato);
    }
    senzaSegreti(testo);
    // il token usato e' quello del proprietario, decifrato solo qui
    expect(b.polar.tokenUsati.at(-1)).toBe(TOKEN_POLAR);
    // e il primo dato reale e' attestato dal backend
    expect(j.connessione.primoDatoRicevutoIl).not.toBeNull();
    expect(j.connessione.ultimaLetturaRiuscitaIl).not.toBeNull();
  });

  it("un campo assente resta null, mai zero; un record guasto e' contato e non scartato in silenzio", async () => {
    const b = banco();
    await collega(b);
    const senzaDistanza = { ...ESERCIZIO, id: "ex-2", distance: undefined, calories: undefined, heart_rate: undefined };
    const guasto = { id: "ex-3", start_time: "ieri", duration: "PT10M", start_time_utc_offset: 0 };
    b.polar.esercizi = { ok: true, dati: [senzaDistanza, guasto] };
    const j = (await (await gestisciEsercizi(req("GET", "/x?da=2026-10-20&a=2026-11-03", "A"), b.d)).json()) as any;
    expect(j.esercizi).toHaveLength(1);
    expect(j.scartati).toBe(1);
    expect(j.esercizi[0].valori).toMatchObject({ distanzaMetri: null, calorie: null, fcMedia: null, fcMassima: null });
  });

  it("nessun esercizio: ok_vuota; ultima lettura riuscita si aggiorna, il primo dato NO", async () => {
    const b = banco();
    await collega(b);
    b.polar.esercizi = { ok: true, dati: [] };
    const j = (await (await gestisciEsercizi(req("GET", "/x?da=2026-10-20&a=2026-11-03", "A"), b.d)).json()) as any;
    expect(j.ok).toBe("ok_vuota");
    expect(j.esercizi).toEqual([]);
    expect(j.connessione.ultimaLetturaRiuscitaIl).not.toBeNull();
    expect(j.connessione.primoDatoRicevutoIl).toBeNull();
    expect(j.connessione.ultimoDatoValidoIl).toBeNull();
  });

  it("gli esercizi fuori dalla finestra richiesta non passano", async () => {
    const b = banco();
    await collega(b);
    b.polar.esercizi = { ok: true, dati: [ESERCIZIO] };
    const j = (await (await gestisciEsercizi(req("GET", "/x?da=2026-10-27&a=2026-11-03", "A"), b.d)).json()) as any;
    expect(j.esercizi).toEqual([]);
    expect(j.ok).toBe("ok_vuota");
  });

  it("finestra non valida: manca da, a prima di da, oltre 28 giorni", async () => {
    const b = banco();
    await collega(b);
    for (const q of ["", "?da=2026-10-20&a=2026-10-01", "?da=2026-09-01&a=2026-11-03", "?da=banana", "?da=2026-02-31"]) {
      const r = await gestisciEsercizi(req("GET", `/x${q}`, "A"), b.d);
      expect(r.status, q).toBe(400);
      expect(((await r.json()) as any).error).toBe("intervallo_non_valido");
    }
  });

  it("non collegato: 409; l'utente B non legge i dati di A", async () => {
    const b = banco();
    await collega(b, "A");
    b.polar.esercizi = { ok: true, dati: [ESERCIZIO] };
    const rb = await gestisciEsercizi(req("GET", "/x?da=2026-10-20&a=2026-11-03", "B"), b.d);
    expect(rb.status).toBe(409);
    expect(((await rb.json()) as any).error).toBe("non_collegato");
    // nessuna chiamata a Polar per conto di B
    expect(b.polar.chiamate.filter((c) => c === "esercizi")).toHaveLength(0);
  });

  describe("errori di Polar tipizzati: mai 'nessun dato'", () => {
    const casi: [string, EsitoPolar<Record<string, unknown>[]>, number, string][] = [
      ["403", { ok: false, tipo: "non_consentito" }, 403, "categoria_non_consentita"],
      ["429", { ok: false, tipo: "limite", attesaSec: 120 }, 503, "polar_limite_richieste"],
      ["rete", { ok: false, tipo: "rete" }, 504, "polar_non_raggiungibile"],
      ["risposta non valida", { ok: false, tipo: "non_valida" }, 502, "risposta_polar_non_valida"],
      ["5xx", { ok: false, tipo: "server" }, 502, "risposta_polar_non_valida"],
    ];
    for (const [nome, esito, status, codice] of casi) {
      it(`${nome} -> ${status} ${codice}`, async () => {
        const b = banco();
        await collega(b);
        b.polar.esercizi = esito;
        const r = await gestisciEsercizi(req("GET", "/x?da=2026-10-20&a=2026-11-03", "A"), b.d);
        const j = (await r.json()) as any;
        expect(r.status).toBe(status);
        expect(j.error).toBe(codice);
        expect(j.esercizi).toBeUndefined();
        if (nome === "429") expect(j.attesaSec).toBe(120);
        // un errore non cancella l'ultimo dato valido
        const riga = (await b.store.leggiConnessione(A))!;
        expect(riga.stato).toBe("collegato");
      });
    }
  });

  it("403 su GET /v3/exercises = consensi obbligatori non accettati in Polar Flow: motivo distinto, contratto con l'app invariato", async () => {
    // Polar AccessLink v3 (https://www.polar.com/accesslink-api/), «Exercises» >
    // «List exercises» > Responses: «403 Forbidden — User has not accepted all
    // mandatory consents.»
    const b = banco();
    await collega(b);
    b.polar.esercizi = { ok: false, tipo: "non_consentito" };
    const r = await gestisciEsercizi(req("GET", "/x?da=2026-10-20&a=2026-11-03", "A"), b.d);
    const j = (await r.json()) as any;
    // L'app 193 (7b37d8a) classifica `categoria_non_consentita` come «permesso»
    // e non conosce un codice nuovo su questa route: `error` non cambia.
    expect(r.status).toBe(403);
    expect(j).toMatchObject({ error: "categoria_non_consentita", riprovabile: false, motivo: "consensi_polar_mancanti" });
    const riga = (await b.store.leggiConnessione(A))!;
    expect(riga).toMatchObject({ stato: "collegato", ultimoErrore: "consensi_polar_mancanti" });
    const stato = (await (await gestisciStato(req("GET", "/x", "A"), b.d)).json()) as any;
    expect(stato.connessione.ultimoErrore).toBe("consensi_polar_mancanti");
  });

  it("un 401 isolato non revoca; il secondo consecutivo si", async () => {
    const b = banco();
    await collega(b);
    b.polar.esercizi = { ok: false, tipo: "non_autorizzato" };
    const r1 = await gestisciEsercizi(req("GET", "/x?da=2026-10-20&a=2026-11-03", "A"), b.d);
    expect(r1.status).toBe(409);
    const j1 = (await r1.json()) as any;
    expect(j1.error).toBe("riautorizzazione_necessaria");
    expect(j1.riprovabile).toBe(true);
    expect((await b.store.leggiConnessione(A))!.stato).toBe("collegato");

    const r2 = await gestisciEsercizi(req("GET", "/x?da=2026-10-20&a=2026-11-03", "A"), b.d);
    expect(((await r2.json()) as any).riprovabile).toBe(false);
    const riga = (await b.store.leggiConnessione(A))!;
    expect(riga.stato).toBe("revocato");
    expect(riga.tokenCifrato).toBeNull();
    // da revocato non si chiama piu' Polar
    const prima = b.polar.chiamate.length;
    const r3 = await gestisciEsercizi(req("GET", "/x?da=2026-10-20&a=2026-11-03", "A"), b.d);
    expect(((await r3.json()) as any).error).toBe("riautorizzazione_necessaria");
    expect(b.polar.chiamate.length).toBe(prima);
    const stato = (await (await gestisciStato(req("GET", "/x", "A"), b.d)).json()) as any;
    expect(stato.connessione.stato).toBe("revocato");
    expect(stato.connessione.riautorizzazioneNecessaria).toBe(true);
  });

  it("un successo dopo un 401 azzera il sospetto", async () => {
    const b = banco();
    await collega(b);
    b.polar.esercizi = { ok: false, tipo: "non_autorizzato" };
    await gestisciEsercizi(req("GET", "/x?da=2026-10-20&a=2026-11-03", "A"), b.d);
    b.polar.esercizi = { ok: true, dati: [] };
    await gestisciEsercizi(req("GET", "/x?da=2026-10-20&a=2026-11-03", "A"), b.d);
    b.polar.esercizi = { ok: false, tipo: "non_autorizzato" };
    await gestisciEsercizi(req("GET", "/x?da=2026-10-20&a=2026-11-03", "A"), b.d);
    expect((await b.store.leggiConnessione(A))!.stato).toBe("collegato");
  });
});

/* ─────────────────────── S6: scollegamento ─────────────────────── */

describe("scollegamento", () => {
  it("revoca confermata: token cancellati, generazione +1, deregistrazione con l'id Polar vero", async () => {
    const b = banco();
    await collega(b);
    const r = await gestisciScollega(req("DELETE", "/x", "A"), b.d);
    const testo = await r.text();
    const j = JSON.parse(testo);
    expect(r.status).toBe(200);
    expect(j.esitoRevoca).toBe("confermata");
    expect(j.connessione.stato).toBe("non_collegato");
    expect(j.connessione.generazione).toBe(2);
    expect(b.polar.chiamate).toContain(`deregistra:${UID_POLAR}`);
    expect(b.polar.tokenUsati.at(-1)).toBe(TOKEN_POLAR);
    senzaSegreti(testo);
    const riga = (await b.store.leggiConnessione(A))!;
    expect(riga.tokenCifrato).toBeNull();
    expect(riga.polarUserIdCifrato).toBeNull();
  });

  // 194 (3/12/2026, decisione 3 di Matteo: lo scollegamento ferma le nuove
  // importazioni). Dopo un DELETE confermato ogni lettura degli esercizi
  // risponde 409 non_collegato senza chiamare Polar e senza scrivere nulla.
  // La lettura qui sotto e' ripetuta: il sync dell'app potrebbe riprovare.
  it("dopo uno scollegamento confermato la lettura e' ferma: 409 non_collegato, nessuna chiamata a Polar", async () => {
    const b = banco();
    await collega(b);
    b.polar.esercizi = { ok: true, dati: [ESERCIZIO] };
    const s = (await (await gestisciScollega(req("DELETE", "/x", "A"), b.d)).json()) as any;
    expect(s.esitoRevoca).toBe("confermata");
    const chiamateDopoScollega = [...b.polar.chiamate];
    const rigaDopoScollega = { ...(await b.store.leggiConnessione(A))! };
    expect(rigaDopoScollega.stato).toBe("non_collegato");
    for (const giro of [1, 2]) {
      b.ora.t = new Date(b.ora.t.getTime() + 60_000);
      const r = await gestisciEsercizi(req("GET", "/api/v1/polar/dati/esercizi?da=2026-10-20&a=2026-11-03", "A"), b.d);
      const testo = await r.text();
      const j = JSON.parse(testo);
      expect(r.status, `giro ${giro}`).toBe(409);
      expect(j.error, `giro ${giro}`).toBe("non_collegato");
      expect(j.esercizi, `giro ${giro}`).toBeUndefined();
      expect(testo).not.toContain(ESERCIZIO.id);
      senzaSegreti(testo);
    }
    // Nessuna chiamata a Polar dopo lo scollegamento, nessuna scrittura sulla riga chiusa.
    expect(b.polar.chiamate).toEqual(chiamateDopoScollega);
    expect(b.polar.chiamate).not.toContain("esercizi");
    expect(await b.store.leggiConnessione(A)).toEqual(rigaDopoScollega);
  });

  it("Polar non accetta piu' le credenziali (401/403/404): non_confermabile, token cancellati", async () => {
    for (const tipo of ["non_autorizzato", "non_consentito", "non_trovato"] as const) {
      const b = banco();
      await collega(b);
      b.polar.deregistrazione = { ok: false, tipo };
      const j = (await (await gestisciScollega(req("DELETE", "/x", "A"), b.d)).json()) as any;
      expect(j.esitoRevoca, tipo).toBe("non_confermabile");
      expect((await b.store.leggiConnessione(A))!.tokenCifrato).toBeNull();
    }
  });

  it("rete, limite, 5xx: 502 revoca_remota_incerta, token CONSERVATI per riprovare, mai 'scollegato'", async () => {
    for (const tipo of ["rete", "limite", "server"] as const) {
      const b = banco();
      await collega(b);
      b.polar.deregistrazione = { ok: false, tipo };
      const r = await gestisciScollega(req("DELETE", "/x", "A"), b.d);
      const j = (await r.json()) as any;
      expect(r.status, tipo).toBe(502);
      expect(j.error).toBe("revoca_remota_incerta");
      expect(j.riprovabile).toBe(true);
      expect(j.connessione.stato).toBe("scollegamento_incerto");
      const riga = (await b.store.leggiConnessione(A))!;
      expect(riga.tokenCifrato).not.toBeNull();
      // la lettura dei dati e' disattivata
      const lett = await gestisciEsercizi(req("GET", "/x?da=2026-10-20&a=2026-11-03", "A"), b.d);
      expect(((await lett.json()) as any).error).toBe("scollegamento_in_sospeso");
      // un secondo DELETE, ora riuscito, conclude
      b.polar.deregistrazione = { ok: true, dati: true };
      const j2 = (await (await gestisciScollega(req("DELETE", "/x", "A"), b.d)).json()) as any;
      expect(j2.esitoRevoca).toBe("confermata");
    }
  });

  it("nessuna connessione: 200 nessuna_connessione senza chiamare Polar", async () => {
    const b = banco();
    const j = (await (await gestisciScollega(req("DELETE", "/x", "A"), b.d)).json()) as any;
    expect(j.esitoRevoca).toBe("nessuna_connessione");
    expect(b.polar.chiamate).toEqual([]);
  });

  it("revocato senza token: non_confermabile senza chiamare Polar", async () => {
    const b = banco();
    await collega(b);
    const riga = (await b.store.leggiConnessione(A))!;
    await b.store.salvaConnessione({ ...riga, stato: "revocato", tokenCifrato: null, polarUserIdCifrato: null });
    const prima = b.polar.chiamate.length;
    const j = (await (await gestisciScollega(req("DELETE", "/x", "A"), b.d)).json()) as any;
    expect(j.esitoRevoca).toBe("non_confermabile");
    expect(b.polar.chiamate.length).toBe(prima);
  });

  it("un DELETE mentre un altro e' in corso da meno di 60 s: 409; oltre, la vista dice incerto", async () => {
    const b = banco();
    await collega(b);
    const riga = (await b.store.leggiConnessione(A))!;
    await b.store.salvaConnessione({
      ...riga,
      stato: "scollegamento_in_corso",
      scollegamentoIniziatoIl: new Date(b.ora.t.getTime() - 30_000).toISOString(),
    });
    const r = await gestisciScollega(req("DELETE", "/x", "A"), b.d);
    expect(r.status).toBe(409);
    expect(((await r.json()) as any).error).toBe("scollegamento_gia_in_corso");

    b.ora.t = new Date(b.ora.t.getTime() + 61_000);
    const stato = (await (await gestisciStato(req("GET", "/x", "A"), b.d)).json()) as any;
    expect(stato.connessione.stato).toBe("scollegamento_incerto");
  });

  it("motivo non valido: 400; cancellazione_account e' ammesso", async () => {
    const b = banco();
    await collega(b);
    const r = await gestisciScollega(req("DELETE", "/x", "A", { motivo: "boh" }), b.d);
    expect(r.status).toBe(400);
    const ok = await gestisciScollega(req("DELETE", "/x", "A", { motivo: "cancellazione_account" }), b.d);
    expect(ok.status).toBe(200);
  });

  it("scollega annulla anche le transazioni aperte", async () => {
    const b = banco();
    await gestisciAvvio(req("POST", "/x", "A", {}), b.d);
    await gestisciScollega(req("DELETE", "/x", "A"), b.d);
    expect(b.store.transazioni[0].stato).toBe("superata");
  });
});

/* ─────────── corse fra lettura e scollegamento (R2, 11/11/2026) ─────────── */

function sospeso() {
  let sblocca!: () => void;
  const promessa = new Promise<void>((r) => (sblocca = r));
  return { promessa, sblocca };
}

/** Lascia girare le promesse finche' la condizione non e' vera (al piu' 200 giri). */
async function finche(cond: () => boolean) {
  for (let k = 0; k < 200 && !cond(); k++) await new Promise((r) => setTimeout(r, 0));
  expect(cond()).toBe(true);
}

const LETTURA = "/api/v1/polar/dati/esercizi?da=2026-10-20&a=2026-11-03";

describe("corsa lettura/scollegamento: una lettura in volo non riporta in vita la connessione", () => {
  it("lettura riuscita che finisce DOPO lo scollegamento: 409, nessun dato, riga chiusa con generazione 2", async () => {
    const b = banco();
    await collega(b);
    const s = sospeso();
    b.polar.sospendiEsercizi = s.promessa;
    b.polar.esercizi = { ok: true, dati: [ESERCIZIO] };
    const inVolo = gestisciEsercizi(req("GET", LETTURA, "A"), b.d);
    await finche(() => b.polar.chiamate.includes("esercizi"));

    const del = (await (await gestisciScollega(req("DELETE", "/x", "A"), b.d)).json()) as any;
    expect(del.esitoRevoca).toBe("confermata");

    s.sblocca();
    const r = await inVolo;
    const testo = await r.text();
    expect(r.status).toBe(409);
    expect(JSON.parse(testo).esercizi).toBeUndefined();
    expect(testo).not.toContain("ex-1");
    senzaSegreti(testo);

    const riga = (await b.store.leggiConnessione(A))!;
    expect(riga.stato).toBe("non_collegato");
    expect(riga.generazione).toBe(2);
    expect(riga.tokenCifrato).toBeNull();
    expect(riga.polarUserIdCifrato).toBeNull();
    expect(riga.memberId).toBeNull();
    expect(riga.accountRef).toBeNull();
  });

  it("lo stesso per ogni esito di Polar della lettura (401 secondo, 403, 429, rete, risposta)", async () => {
    const esiti: EsitoPolar<Record<string, unknown>[]>[] = [
      { ok: false, tipo: "non_autorizzato" },
      { ok: false, tipo: "non_consentito" },
      { ok: false, tipo: "limite" },
      { ok: false, tipo: "rete" },
      { ok: false, tipo: "non_valida" },
    ];
    for (const esito of esiti) {
      const b = banco();
      await collega(b);
      // un 401 precedente: il prossimo porterebbe a `revocato` (seconda conferma)
      const r0 = (await b.store.leggiConnessione(A))!;
      await b.store.salvaConnessione({ ...r0, ultimoErrore: "polar_401" });
      const s = sospeso();
      b.polar.sospendiEsercizi = s.promessa;
      b.polar.esercizi = esito;
      const inVolo = gestisciEsercizi(req("GET", LETTURA, "A"), b.d);
      await finche(() => b.polar.chiamate.includes("esercizi"));
      await gestisciScollega(req("DELETE", "/x", "A"), b.d);
      s.sblocca();
      const risposta = await inVolo;
      const riga = (await b.store.leggiConnessione(A))!;
      const etichetta = esito.ok ? "ok" : esito.tipo;
      // la risposta descrive lo stato ATTUALE, non l'esito della lettura vecchia
      expect(risposta.status, etichetta).toBe(409);
      expect(((await risposta.json()) as any).error, etichetta).toBe("non_collegato");
      expect(riga.stato, etichetta).toBe("non_collegato");
      expect(riga.generazione, etichetta).toBe(2);
      expect(riga.tokenCifrato, etichetta).toBeNull();
    }
  });

  it("revoca incerta durante la lettura: la riga resta scollegamento_incerto, mai collegato", async () => {
    const b = banco();
    await collega(b);
    const s = sospeso();
    b.polar.sospendiEsercizi = s.promessa;
    const inVolo = gestisciEsercizi(req("GET", LETTURA, "A"), b.d);
    await finche(() => b.polar.chiamate.includes("esercizi"));
    b.polar.deregistrazione = { ok: false, tipo: "rete" };
    const del = await gestisciScollega(req("DELETE", "/x", "A"), b.d);
    expect(del.status).toBe(502);
    s.sblocca();
    expect((await inVolo).status).toBe(409);
    const riga = (await b.store.leggiConnessione(A))!;
    expect(riga.stato).toBe("scollegamento_incerto");
    expect(riga.generazione).toBe(1);
  });

  it("uno scollegamento lento non chiude il collegamento NUOVO fatto nel frattempo", async () => {
    const b = banco();
    await collega(b);
    // DELETE n.1 resta appeso da Polar oltre il limite di 60 s
    const s = sospeso();
    b.polar.sospendiDeregistra = s.promessa;
    const primo = gestisciScollega(req("DELETE", "/x", "A"), b.d);
    await finche(() => b.polar.chiamate.some((c) => c.startsWith("deregistra")));
    b.ora.t = new Date(b.ora.t.getTime() + 61_000);
    // DELETE n.2 conclude, poi l'utente ricollega con un token nuovo
    b.polar.sospendiDeregistra = null;
    const secondo = (await (await gestisciScollega(req("DELETE", "/x", "A"), b.d)).json()) as any;
    expect(secondo.esitoRevoca).toBe("confermata");
    b.polar.scambio = {
      ok: true,
      dati: { accessToken: "TOKEN-POLAR-NUOVO-BBBB", polarUserId: UID_POLAR, scadeTraSec: null },
    };
    expect((await collega(b)).risposta.status).toBe(200);
    const nuova = (await b.store.leggiConnessione(A))!;
    expect(nuova.stato).toBe("collegato");
    expect(nuova.generazione).toBe(3);

    // ora il DELETE n.1 torna: non deve toccare la connessione nuova
    s.sblocca();
    const r1 = await primo;
    expect(r1.status).toBe(409);
    const dopo = (await b.store.leggiConnessione(A))!;
    expect(dopo.stato).toBe("collegato");
    expect(dopo.generazione).toBe(3);
    expect(dopo.tokenCifrato).toBe(nuova.tokenCifrato);
  });

  it("lettura in volo, poi scollegamento e NUOVO collegamento: il 401 vecchio non revoca la connessione nuova", async () => {
    const b = banco();
    await collega(b);
    const r0 = (await b.store.leggiConnessione(A))!;
    await b.store.salvaConnessione({ ...r0, ultimoErrore: "polar_401" });
    const s = sospeso();
    b.polar.sospendiEsercizi = s.promessa;
    b.polar.esercizi = { ok: false, tipo: "non_autorizzato" };
    const inVolo = gestisciEsercizi(req("GET", LETTURA, "A"), b.d);
    await finche(() => b.polar.chiamate.includes("esercizi"));
    await gestisciScollega(req("DELETE", "/x", "A"), b.d);
    // il nuovo collegamento parte "pulito": stesso stato `collegato` della riga letta
    expect((await collega(b)).risposta.status).toBe(200);
    const nuova = (await b.store.leggiConnessione(A))!;
    expect(nuova.generazione).toBe(3);
    s.sblocca();
    const risposta = await inVolo;
    expect(risposta.status).toBe(409);
    expect(((await risposta.json()) as any).error).toBe("connessione_cambiata");
    const dopo = (await b.store.leggiConnessione(A))!;
    expect(dopo.stato).toBe("collegato");
    expect(dopo.tokenCifrato).toBe(nuova.tokenCifrato);
    expect(dopo.ultimoErrore).toBeNull();
  });

  it("senza concorrenza nulla cambia: lettura riuscita aggiorna gli istanti e resta collegato", async () => {
    const b = banco();
    await collega(b);
    b.polar.esercizi = { ok: true, dati: [ESERCIZIO] };
    const r = await gestisciEsercizi(req("GET", LETTURA, "A"), b.d);
    expect(r.status).toBe(200);
    const riga = (await b.store.leggiConnessione(A))!;
    expect(riga.stato).toBe("collegato");
    expect(riga.generazione).toBe(1);
    expect(riga.ultimaLetturaRiuscitaIl).toBe(b.ora.t.toISOString());
    expect(riga.tokenCifrato).not.toBeNull();
  });
});

/* ────────────── R5: rotazione chiavi e accountRef stabile ────────────── */

describe("R5 rotazione delle chiavi e stabilita' di accountRef", () => {
  it("dopo la rotazione di POLAR_TOKEN_ENC_KEY: lettura e scollegamento funzionano con chiavePrecedente e accountRef resta invariato", async () => {
    const chiave1 = Buffer.alloc(32, 7);
    const chiave2 = Buffer.alloc(32, 8);
    const chiaveAccount = Buffer.alloc(32, 11);
    let corrente = chiave1;
    let precedente: Buffer | undefined;

    const b = banco();
    b.d.config = () => ({
      clientId: CLIENT_ID,
      clientSecret: CLIENT_SECRET,
      chiave: corrente,
      chiavePrecedente: precedente,
      chiaveAccountRef: chiaveAccount,
    });

    // 1) Utente A collega con chiave1: accountRef derivato da chiaveAccount.
    const collA = await collega(b, "A");
    expect(collA.risposta.status).toBe(200);
    const refPrima = (await b.store.leggiConnessione(A))!.accountRef;

    // 2) Rotazione chiave AES: chiave2 corrente, chiave1 come chiavePrecedente.
    corrente = chiave2;
    precedente = chiave1;

    // La lettura di A continua a funzionare decifrando il blob di chiave1.
    b.polar.esercizi = { ok: true, dati: [ESERCIZIO] };
    const rEsercizi = await gestisciEsercizi(req("GET", LETTURA, "A"), b.d);
    expect(rEsercizi.status).toBe(200);

    // L'accountRef di B con lo stesso UID Polar coincide con quello gia' salvato per A -> 409 account_polar_gia_collegato.
    const rB = await collega(b, "B");
    expect(rB.risposta.status).toBe(409);
    expect(((await rB.risposta.json()) as { error: string }).error).toBe("account_polar_gia_collegato");
    expect((await b.store.leggiConnessione(A))!.accountRef).toBe(refPrima);

    // Anche lo scollegamento di A decifra con chiavePrecedente e revoca presso Polar.
    const rDel = await gestisciScollega(req("DELETE", "/api/v1/polar/connection", "A"), b.d);
    expect(rDel.status).toBe(200);
    expect(((await rDel.json()) as { esitoRevoca: string }).esitoRevoca).toBe("confermata");
  });
});

/* ───────────────────── funzioni pure ───────────────────── */

describe("durata ISO e mappatura", () => {
  it("durataIsoSec", () => {
    expect(durataIsoSec("PT45M")).toBe(2700);
    expect(durataIsoSec("PT1H30M15.5S")).toBe(5416);
    expect(durataIsoSec("PT0S")).toBeNull();
    expect(durataIsoSec("P1D")).toBeNull();
    expect(durataIsoSec("boh")).toBeNull();
    expect(durataIsoSec(null)).toBeNull();
    expect(durataIsoSec(1800)).toBe(1800);
    expect(durataIsoSec(-5)).toBeNull();
  });

  it("mappaEsercizio: offset negativo e giorno che cambia", () => {
    const m = mappaEsercizio(
      { id: 5, start_time: "2026-10-26T01:30:00", start_time_utc_offset: -300, duration: "PT20M" },
      new Date("2026-11-03T10:00:00Z"),
    )!;
    expect(m.inizioUtc).toBe("2026-10-26T06:30:00Z");
    expect(m.giornoLocale).toBe("2026-10-26");
    expect(m.idEsterno).toBe("5");
  });

  it("senza offset, senza id o con durata nulla: scartato", () => {
    const ora = new Date();
    expect(mappaEsercizio({ id: "a", start_time: "2026-10-26T01:30:00", duration: "PT20M" }, ora)).toBeNull();
    expect(mappaEsercizio({ start_time: "2026-10-26T01:30:00", start_time_utc_offset: 0, duration: "PT20M" }, ora)).toBeNull();
    expect(mappaEsercizio({ id: "a", start_time: "2026-10-26T01:30:00", start_time_utc_offset: 0, duration: "PT0S" }, ora)).toBeNull();
  });
});
