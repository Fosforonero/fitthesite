import { describe, expect, it, vi } from "vitest";

import { ClientAccessLink } from "./accesslink";

const cred = { clientId: "cid", clientSecret: "SEGRETO" };

function fetchCon(risposta: () => Response | Promise<Response>) {
  const chiamate: { url: string; init: RequestInit }[] = [];
  const f = (async (url: string, init: RequestInit) => {
    chiamate.push({ url, init });
    return risposta();
  }) as unknown as typeof fetch;
  return { f, chiamate };
}
const json = (corpo: unknown, status = 200, h: Record<string, string> = {}) =>
  new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json", ...h } });

describe("scambio del codice", () => {
  it("Basic con client id e segreto, form urlencoded, redirect e codice nel corpo", async () => {
    const { f, chiamate } = fetchCon(() => json({ access_token: "T", token_type: "bearer", x_user_id: 55, expires_in: 100 }));
    const r = await new ClientAccessLink(f).scambiaCodice("COD", "https://r/cb", cred);
    expect(r).toEqual({ ok: true, dati: { accessToken: "T", polarUserId: "55", scadeTraSec: 100 } });
    expect(chiamate[0].url).toBe("https://polarremote.com/v2/oauth2/token");
    const h = chiamate[0].init.headers as Record<string, string>;
    expect(h.Authorization).toBe("Basic " + Buffer.from("cid:SEGRETO").toString("base64"));
    expect(h["Content-Type"]).toBe("application/x-www-form-urlencoded");
    const corpo = new URLSearchParams(chiamate[0].init.body as string);
    expect(corpo.get("grant_type")).toBe("authorization_code");
    expect(corpo.get("code")).toBe("COD");
    expect(corpo.get("redirect_uri")).toBe("https://r/cb");
  });

  it("senza expires_in: scadeTraSec null, mai un default inventato", async () => {
    const { f } = fetchCon(() => json({ access_token: "T", token_type: "Bearer", x_user_id: "9" }));
    const r = await new ClientAccessLink(f).scambiaCodice("c", "r", cred);
    expect(r).toEqual({ ok: true, dati: { accessToken: "T", polarUserId: "9", scadeTraSec: null } });
  });

  it("risposta con forma inattesa: non_valida (token vuoto, tipo diverso, id mancante, scadenza strana)", async () => {
    const casi: unknown[] = [
      { access_token: "", token_type: "bearer", x_user_id: 1 },
      { access_token: "T", token_type: "mac", x_user_id: 1 },
      { access_token: "T", token_type: "bearer" },
      { access_token: "T", token_type: "bearer", x_user_id: 1, expires_in: -3 },
      { access_token: "T", token_type: "bearer", x_user_id: 1, expires_in: "100" },
      [],
      "testo",
    ];
    for (const c of casi) {
      const { f } = fetchCon(() => json(c));
      expect(await new ClientAccessLink(f).scambiaCodice("c", "r", cred), JSON.stringify(c)).toEqual({ ok: false, tipo: "non_valida" });
    }
    const { f } = fetchCon(() => new Response("<html>502</html>", { status: 200 }));
    expect(await new ClientAccessLink(f).scambiaCodice("c", "r", cred)).toEqual({ ok: false, tipo: "non_valida" });
  });

  it("stati HTTP classificati, mai il corpo di Polar; 429 con attesa limitata", async () => {
    const mappa: [number, string][] = [[400, "rifiutato"], [401, "non_autorizzato"], [403, "non_consentito"], [404, "non_trovato"], [409, "conflitto"], [429, "limite"], [500, "server"], [503, "server"]];
    for (const [status, tipo] of mappa) {
      const { f } = fetchCon(() => new Response("TESTO-DI-POLAR-SEGRETO", { status }));
      const r = await new ClientAccessLink(f).scambiaCodice("c", "r", cred);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.tipo).toBe(tipo);
      expect(JSON.stringify(r)).not.toContain("TESTO-DI-POLAR");
    }
    const { f } = fetchCon(() => new Response("", { status: 429, headers: { "retry-after": "999999" } }));
    const r = await new ClientAccessLink(f).scambiaCodice("c", "r", cred);
    expect(r).toEqual({ ok: false, tipo: "limite", attesaSec: 900 });
  });

  it("S1 429 con RateLimit-Reset (senza Retry-After): estratto, limitato a 900 e ignorato se invalido o 0", async () => {
    const ok = fetchCon(() => new Response("", { status: 429, headers: { "ratelimit-reset": "120" } }));
    expect(await new ClientAccessLink(ok.f).elencaEsercizi("T")).toEqual({
      ok: false,
      tipo: "limite",
      attesaSec: 120,
    });

    const cap = fetchCon(() => new Response("", { status: 429, headers: { "ratelimit-reset": "3600" } }));
    expect(await new ClientAccessLink(cap.f).elencaEsercizi("T")).toEqual({
      ok: false,
      tipo: "limite",
      attesaSec: 900,
    });

    for (const bad of ["0", "-5", "12abc", "abc"]) {
      const fBad = fetchCon(() => new Response("", { status: 429, headers: { "ratelimit-reset": bad } }));
      expect(await new ClientAccessLink(fBad.f).elencaEsercizi("T")).toEqual({
        ok: false,
        tipo: "limite",
        attesaSec: undefined,
      });
    }
  });

  // Polar AccessLink v3, sezione «Rate limiting» (https://www.polar.com/accesslink-api/):
  // RateLimit-Usage, RateLimit-Limit e RateLimit-Reset portano DUE interi separati
  // da virgola, prima il limite di 15 minuti e poi quello di 24 ore.
  it("27/11 429 con le intestazioni a due valori della documentazione: attesa della finestra esaurita", async () => {
    const breve = fetchCon(() => new Response("", {
      status: 429,
      headers: { "ratelimit-usage": "520, 900", "ratelimit-limit": "520, 5100", "ratelimit-reset": "300, 80000" },
    }));
    expect(await new ClientAccessLink(breve.f).elencaEsercizi("T")).toEqual({ ok: false, tipo: "limite", attesaSec: 300 });

    // Finestra di 24 ore esaurita: aspettare la breve non basta; resta il tetto di 900 s.
    const lunga = fetchCon(() => new Response("", {
      status: 429,
      headers: { "ratelimit-usage": "10, 5100", "ratelimit-limit": "520, 5100", "ratelimit-reset": "120, 600" },
    }));
    expect(await new ClientAccessLink(lunga.f).elencaEsercizi("T")).toEqual({ ok: false, tipo: "limite", attesaSec: 600 });

    // Senza Usage/Limit leggibili: la piu' lunga delle due, sempre entro 900 s.
    const senza = fetchCon(() => new Response("", { status: 429, headers: { "ratelimit-reset": "60,7200" } }));
    expect(await new ClientAccessLink(senza.f).elencaEsercizi("T")).toEqual({ ok: false, tipo: "limite", attesaSec: 900 });

    for (const bad of ["60,", ",60", "60,abc", "0, 0", "1,2,3"]) {
      const fBad = fetchCon(() => new Response("", { status: 429, headers: { "ratelimit-reset": bad } }));
      expect(await new ClientAccessLink(fBad.f).elencaEsercizi("T")).toEqual({ ok: false, tipo: "limite", attesaSec: undefined });
    }
  });

  it("errore di rete: rete", async () => {
    const f = (async () => {
      throw new Error("ECONNRESET dettaglio interno");
    }) as unknown as typeof fetch;
    const r = await new ClientAccessLink(f).scambiaCodice("c", "r", cred);
    expect(r).toEqual({ ok: false, tipo: "rete" });
  });
});

describe("registrazione, deregistrazione, esercizi", () => {
  it("registrazione: Bearer, member-id nel corpo; 200 registrato, 409 gia_registrato, 403 non_consentito", async () => {
    const a = fetchCon(() => new Response(null, { status: 200 }));
    expect(await new ClientAccessLink(a.f).registraUtente("T", "mem")).toEqual({ ok: true, dati: "registrato" });
    expect(a.chiamate[0].url).toBe("https://www.polaraccesslink.com/v3/users");
    expect((a.chiamate[0].init.headers as Record<string, string>).Authorization).toBe("Bearer T");
    expect(JSON.parse(a.chiamate[0].init.body as string)).toEqual({ "member-id": "mem" });
    const b = fetchCon(() => new Response("x", { status: 409 }));
    expect(await new ClientAccessLink(b.f).registraUtente("T", "m")).toEqual({ ok: true, dati: "gia_registrato" });
    const c = fetchCon(() => new Response("x", { status: 403 }));
    expect(await new ClientAccessLink(c.f).registraUtente("T", "m")).toEqual({ ok: false, tipo: "non_consentito" });
  });

  it("deregistrazione: DELETE su /users/{id} codificato; 204 ok", async () => {
    const a = fetchCon(() => new Response(null, { status: 204 }));
    expect(await new ClientAccessLink(a.f).deregistraUtente("12/3", "T")).toEqual({ ok: true, dati: true });
    expect(a.chiamate[0].url).toBe("https://www.polaraccesslink.com/v3/users/12%2F3");
    expect(a.chiamate[0].init.method).toBe("DELETE");
  });

  it("esercizi: elenco di oggetti; 204 vuoto; un elemento non-oggetto rende non valida TUTTA la risposta", async () => {
    const a = fetchCon(() => json([{ id: 1 }, { id: 2 }]));
    const r = await new ClientAccessLink(a.f).elencaEsercizi("T");
    expect(r).toEqual({ ok: true, dati: [{ id: 1 }, { id: 2 }] });
    expect(a.chiamate[0].url).toBe("https://www.polaraccesslink.com/v3/exercises");
    const b = fetchCon(() => new Response(null, { status: 204 }));
    expect(await new ClientAccessLink(b.f).elencaEsercizi("T")).toEqual({ ok: true, dati: [] });
    const c = fetchCon(() => json([{ id: 1 }, "stringa"]));
    expect(await new ClientAccessLink(c.f).elencaEsercizi("T")).toEqual({ ok: false, tipo: "non_valida" });
    const d = fetchCon(() => json({ non: "un elenco" }));
    expect(await new ClientAccessLink(d.f).elencaEsercizi("T")).toEqual({ ok: false, tipo: "non_valida" });
  });
});

describe("R6: il timeout copre anche la lettura del corpo", () => {
  /** 200 con intestazioni subito e un corpo che non si chiude mai. */
  function corpoAppeso(): Response {
    const flusso = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(new TextEncoder().encode("[{"));
      },
    });
    return new Response(flusso, { status: 200, headers: { "content-type": "application/json" } });
  }

  async function finisceEntro(p: Promise<unknown>, ms: number): Promise<{ finita: boolean; valore?: unknown }> {
    let esito: { finita: boolean; valore?: unknown } = { finita: false };
    void p.then((v) => {
      esito = { finita: true, valore: v };
    });
    await vi.advanceTimersByTimeAsync(ms);
    return esito;
  }

  it("elencaEsercizi: corpo appeso -> rete entro 11 s", async () => {
    vi.useFakeTimers();
    try {
      const { f } = fetchCon(corpoAppeso);
      const r = await finisceEntro(new ClientAccessLink(f).elencaEsercizi("T"), 11_000);
      expect(r).toEqual({ finita: true, valore: { ok: false, tipo: "rete" } });
    } finally {
      vi.useRealTimers();
    }
  });

  it("scambiaCodice: corpo appeso -> rete entro 11 s", async () => {
    vi.useFakeTimers();
    try {
      const { f } = fetchCon(corpoAppeso);
      const r = await finisceEntro(new ClientAccessLink(f).scambiaCodice("c", "r", cred), 11_000);
      expect(r).toEqual({ finita: true, valore: { ok: false, tipo: "rete" } });
    } finally {
      vi.useRealTimers();
    }
  });

  it("un corpo normale non risente del timer (nessuna regressione)", async () => {
    const { f } = fetchCon(() => json([{ id: 1 }]));
    expect(await new ClientAccessLink(f).elencaEsercizi("T")).toEqual({ ok: true, dati: [{ id: 1 }] });
  });
});
