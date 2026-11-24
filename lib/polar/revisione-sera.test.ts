/**
 * Rilievi R4, R7, R11, R12 della revisione del 10/11 (backend Polar), chiusi
 * l'11/11 sera. Archivio in memoria e Polar finto: nessuna rete, nessun
 * database, nessun segreto reale.
 */
import { describe, expect, it } from "vitest";

import { ClientAccessLink, type EsitoPolar, type RispostaToken } from "./accesslink";
import { accountRef, chiaveDaBase64 } from "./custodia";
import { gestisciAvvio, gestisciCallback, gestisciCompleta, type DipendenzePolar } from "./gestori";
import { StoreMemoria } from "./store-memoria";
import { StoreSupabase } from "./store-supabase";

const CHIAVE = chiaveDaBase64(Buffer.alloc(32, 7).toString("base64"))!;
const A = "11111111-1111-1111-1111-111111111111";

class PolarFinto extends ClientAccessLink {
  chiamate: string[] = [];
  uid = "111";
  durantePrimoScambio: (() => Promise<void>) | null = null;
  override async scambiaCodice(codice: string): Promise<EsitoPolar<RispostaToken>> {
    this.chiamate.push(`scambio:${codice}`);
    const h = this.durantePrimoScambio;
    this.durantePrimoScambio = null;
    if (h) await h();
    return { ok: true, dati: { accessToken: `TOKEN-${this.uid}`, polarUserId: this.uid, scadeTraSec: null } };
  }
  override async registraUtente() {
    this.chiamate.push("registra");
    return { ok: true as const, dati: "registrato" as const };
  }
  override async deregistraUtente(polarUserId: string) {
    this.chiamate.push(`deregistra:${polarUserId}`);
    return { ok: true as const, dati: true as const };
  }
}

function banco() {
  const store = new StoreMemoria();
  const polar = new PolarFinto();
  const limiti: string[] = [];
  const stato = { limite: true, chiamateStore: 0 };
  const d: DipendenzePolar = {
    abilitato: () => true,
    disponibilita: () => ({ pubblica: true, tester: new Set<string>() }),
    config: () => ({ clientId: "cid", clientSecret: "SEGRETO", chiave: CHIAVE }),
    store: () => {
      stato.chiamateStore++;
      return store;
    },
    polar,
    autentica: async () => ({ userId: A }),
    limite: (k) => {
      limiti.push(k);
      return stato.limite;
    },
    adesso: () => new Date("2026-11-11T18:00:00Z"),
  };
  return { d, store, polar, limiti, stato };
}

const post = (percorso: string, corpo: unknown) =>
  new Request(`https://www.fitmesh.fit${percorso}`, {
    method: "POST",
    headers: { authorization: "Bearer x", "content-type": "application/json" },
    body: JSON.stringify(corpo),
  });

async function autorizza(b: ReturnType<typeof banco>, codice: string) {
  const s = await gestisciAvvio(post("/api/v1/polar/connection/start", {}), b.d);
  const sj = (await s.json()) as { authorizeUrl: string };
  const state = new URL(sj.authorizeUrl).searchParams.get("state")!;
  const cb = await gestisciCallback(
    new Request(`https://www.fitmesh.fit/api/v1/oauth/polar/callback?code=${codice}&state=${state}`),
    b.d,
  );
  return /ritorno=([A-Za-z0-9_-]{43})/.exec(await cb.text())?.[1] ?? null;
}

describe("R4: due collegamenti sovrapposti", () => {
  it("due start concorrenti: uno solo apre la transazione, l'altro 409 collegamento_in_corso", async () => {
    const b = banco();
    const [r1, r2] = await Promise.all([
      gestisciAvvio(post("/s", {}), b.d),
      gestisciAvvio(post("/s", {}), b.d),
    ]);
    const stati = [r1.status, r2.status].sort();
    expect(stati).toEqual([201, 409]);
    const perdente = r1.status === 409 ? r1 : r2;
    expect(((await perdente.json()) as { error: string }).error).toBe("collegamento_in_corso");
  });

  it("complete con l'utente gia' collegato: 409 polar_gia_collegato, NESSUNO scambio del codice", async () => {
    const b = banco();
    const ritorno = await autorizza(b, "COD1");
    // Un altro completamento ha vinto nel frattempo.
    await b.store.salvaConnessione({
      userId: A, stato: "collegato", generazione: 1, accountRef: "ref-altro",
      tokenCifrato: "x", polarUserIdCifrato: "y", memberId: "m", collegatoIl: null,
      scadenzaCollegamentoIl: null, scollegamentoIniziatoIl: null, primoDatoRicevutoIl: null,
      ultimoDatoValidoIl: null, ultimaLetturaRiuscitaIl: null, ultimoTentativoIl: null, ultimoErrore: null,
    });
    const r = await gestisciCompleta(post("/c", { ritorno }), b.d);
    expect(r.status).toBe(409);
    expect(((await r.json()) as { error: string }).error).toBe("polar_gia_collegato");
    expect(b.polar.chiamate.filter((c) => c.startsWith("scambio:"))).toEqual([]);
  });

  it("corsa persa durante lo scambio: la riga del vincitore resta, il secondo account si deregistra", async () => {
    const b = banco();
    const ritorno = await autorizza(b, "COD2");
    b.polar.uid = "222";
    const vincitore = {
      userId: A, stato: "collegato" as const, generazione: 1, accountRef: accountRef(CHIAVE, "111"),
      tokenCifrato: "TC-111", polarUserIdCifrato: "UC-111", memberId: "m1", collegatoIl: null,
      scadenzaCollegamentoIl: null, scollegamentoIniziatoIl: null, primoDatoRicevutoIl: null,
      ultimoDatoValidoIl: null, ultimaLetturaRiuscitaIl: null, ultimoTentativoIl: null, ultimoErrore: null,
    };
    b.polar.durantePrimoScambio = async () => {
      await b.store.salvaConnessione(vincitore);
    };
    const r = await gestisciCompleta(post("/c", { ritorno }), b.d);
    expect(r.status).toBe(409);
    expect(((await r.json()) as { error: string }).error).toBe("polar_gia_collegato");
    const riga = await b.store.leggiConnessione(A);
    expect(riga?.tokenCifrato).toBe("TC-111");
    expect(riga?.accountRef).toBe(vincitore.accountRef);
    expect(b.polar.chiamate).toContain("deregistra:222");
  });

  it("corsa persa con lo STESSO account Polar: nessuna deregistrazione (revocherebbe il vincitore)", async () => {
    const b = banco();
    const ritorno = await autorizza(b, "COD3");
    b.polar.durantePrimoScambio = async () => {
      await b.store.salvaConnessione({
        userId: A, stato: "collegato", generazione: 1, accountRef: accountRef(CHIAVE, "111"),
        tokenCifrato: "TC-111", polarUserIdCifrato: "UC-111", memberId: "m1", collegatoIl: null,
        scadenzaCollegamentoIl: null, scollegamentoIniziatoIl: null, primoDatoRicevutoIl: null,
        ultimoDatoValidoIl: null, ultimaLetturaRiuscitaIl: null, ultimoTentativoIl: null, ultimoErrore: null,
      });
    };
    const r = await gestisciCompleta(post("/c", { ritorno }), b.d);
    expect(r.status).toBe(409);
    expect(b.polar.chiamate.some((c) => c.startsWith("deregistra:"))).toBe(false);
    expect((await b.store.leggiConnessione(A))?.tokenCifrato).toBe("TC-111");
  });
});

describe("R7: la callback ha un limite di richieste", () => {
  it("limite superato: pagina non_valida, archivio non interrogato", async () => {
    const b = banco();
    b.stato.limite = false;
    const r = await gestisciCallback(
      new Request("https://www.fitmesh.fit/cb?code=abc&state=" + "a".repeat(43)),
      b.d,
    );
    expect(await r.text()).toContain("esito=non_valida");
    expect(b.limiti).toContain("polar:callback");
    expect(b.stato.chiamateStore).toBe(0);
  });
});

describe("R11: il corpo oltre 4096 byte non si legge per intero", () => {
  it("flusso lungo: rifiuto 400 dopo pochi pezzi, senza consumare tutto", async () => {
    const b = banco();
    let pezzi = 0;
    const flusso = new ReadableStream<Uint8Array>({
      pull(c) {
        pezzi++;
        if (pezzi > 2000) {
          c.close();
          return;
        }
        c.enqueue(new Uint8Array(4096).fill(0x20));
      },
    });
    const r = await gestisciCompleta(
      new Request("https://www.fitmesh.fit/c", {
        method: "POST",
        headers: { authorization: "Bearer x", "content-type": "application/json" },
        body: flusso,
        // @ts-expect-error duplex richiesto da undici per un corpo a flusso
        duplex: "half",
      }),
      b.d,
    );
    expect(r.status).toBe(400);
    expect(pezzi).toBeLessThan(10);
  });

  it("content-length dichiarato oltre il tetto: 400 senza leggere, nessuno scambio", async () => {
    const b = banco();
    const ritorno = await autorizza(b, "COD4");
    const r = await gestisciCompleta(
      new Request("https://www.fitmesh.fit/c", {
        method: "POST",
        headers: { authorization: "Bearer x", "content-type": "application/json", "content-length": "999999" },
        body: JSON.stringify({ ritorno }),
      }),
      b.d,
    );
    expect(r.status).toBe(400);
    expect(b.polar.chiamate.filter((c) => c.startsWith("scambio:"))).toEqual([]);
  });
});

describe("R12: il controllo di unicita' usa il predicato dell'indice parziale", () => {
  it("accountPolarUsatoDaAltri filtra con IN sugli stati dell'indice, non con <> revocato", async () => {
    const filtri: Array<[string, string, unknown]> = [];
    const q = {
      select() { return q; },
      eq(c: string, v: unknown) { filtri.push(["eq", c, v]); return q; },
      neq(c: string, v: unknown) { filtri.push(["neq", c, v]); return q; },
      in(c: string, v: unknown) { filtri.push(["in", c, v]); return q; },
      limit() { return q; },
      then(ok: (v: { data: unknown; error: null }) => unknown) {
        return Promise.resolve({ data: [], error: null }).then(ok);
      },
    };
    const s = new StoreSupabase({ from: () => q });
    await s.accountPolarUsatoDaAltri("ref", "u");
    expect(filtri).toContainEqual([
      "in",
      "stato",
      ["collegato", "permessi_parziali", "scaduto", "scollegamento_in_corso", "scollegamento_incerto"],
    ]);
    expect(filtri.some(([op, c]) => op === "neq" && c === "stato")).toBe(false);
  });
});
