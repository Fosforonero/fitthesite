/**
 * 27/11/2026 — Polar dal «Collega» al primo allenamento visibile, IN LOCALE.
 *
 * Differenza con gestori.test.ts: qui il client AccessLink e' quello VERO
 * (`ClientAccessLink`) e il finto sta al livello HTTP (`fetch`). Il finto
 * risponde con le forme della documentazione ufficiale Polar AccessLink v3
 * (https://www.polar.com/accesslink-api/):
 *   - «Authentication»: authorize su flow.polar.com, token su polarremote.com
 *     con Basic base64(client_id:client_secret), form urlencoded,
 *     redirect_uri obbligatorio se usato nell'authorize; risposta con
 *     access_token, token_type "bearer", expires_in, x_user_id (numero);
 *   - «Users / Register user»: POST /v3/users con {"member-id"}; OBBLIGATORIA
 *     prima di accedere ai dati; 409 = gia' registrato;
 *   - «Exercises» (non transazionale): GET /v3/exercises, solo esercizi
 *     caricati DOPO la registrazione e negli ultimi 30 giorni; durata ISO 8601
 *     (es. "PT2H44M"), start_time locale + start_time_utc_offset in minuti;
 *   - «Delete user»: DELETE /v3/users/{user-id} -> 204.
 * Le «Exercises (deprecated)» a transazioni NON si usano: la documentazione
 * chiede di usare quelle non transazionali.
 *
 * Nessuna rete: ogni URL fuori dall'elenco fa fallire il test. Valori finti.
 */
import { describe, expect, it } from "vitest";

import { ClientAccessLink } from "./accesslink";
import { POLAR_REDIRECT_URI, SCHEMA_RITORNO_APP } from "./costanti";
import { chiaveDaBase64 } from "./custodia";
import { leggiDisponibilitaPolar } from "./disponibilita";
import {
  gestisciAvvio,
  gestisciCallback,
  gestisciCompleta,
  gestisciEsercizi,
  gestisciScollega,
  gestisciStato,
  type DipendenzePolar,
} from "./gestori";
import { StoreMemoria } from "./store-memoria";

const CLIENT_ID = "polar-client-finto-27nov";
const CLIENT_SECRET = "polar-segreto-finto-27nov-NONREALE";
const TESTER = "aaaaaaaa-2727-4000-8000-00000000000a";
const NON_TESTER = "bbbbbbbb-2727-4000-8000-00000000000b";
const POLAR_UID = 10579; // come nell'esempio della documentazione

/** Polar finto al livello HTTP, con le regole della documentazione. */
class PolarHttpFinto {
  readonly richieste: { metodo: string; url: string }[] = [];
  private codici = new Map<string, { redirect: string | null; usato: boolean }>();
  private tokenValidi = new Set<string>();
  registrato = false;
  memberId: string | null = null;
  private registratoIl = 0;
  /** Esercizi caricati su Polar Flow, con l'istante di caricamento (ms). */
  private caricati: { caricatoIl: number; corpo: Record<string, unknown> }[] = [];
  private orologio = 0;

  /** L'utente accetta su flow.polar.com: torna l'URL di callback. */
  autorizza(authorizeUrl: string): string {
    const u = new URL(authorizeUrl);
    expect(u.origin + u.pathname).toBe("https://flow.polar.com/oauth2/authorization");
    expect(u.searchParams.get("response_type")).toBe("code");
    expect(u.searchParams.get("client_id")).toBe(CLIENT_ID);
    expect(u.searchParams.get("scope")).toBe("accesslink.read_all");
    const redirect = u.searchParams.get("redirect_uri");
    const code = `codice-polar-finto-${this.codici.size + 1}`;
    this.codici.set(code, { redirect, usato: false });
    const cb = new URL(redirect ?? POLAR_REDIRECT_URI);
    cb.searchParams.set("code", code);
    cb.searchParams.set("state", u.searchParams.get("state") ?? "");
    return cb.toString();
  }

  /** L'utente sincronizza un allenamento con Polar Flow. */
  carica(corpo: Record<string, unknown>) {
    this.orologio += 1;
    this.caricati.push({ caricatoIl: this.orologio, corpo });
  }

  private bearerOk(init: RequestInit): boolean {
    const h = (init.headers ?? {}) as Record<string, string>;
    const m = /^Bearer (.+)$/.exec(h.Authorization ?? "");
    return !!m && this.tokenValidi.has(m[1]);
  }

  fetch = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input);
    const metodo = (init.method ?? "GET").toUpperCase();
    this.richieste.push({ metodo, url });
    const json = (s: number, c: unknown) =>
      new Response(c === undefined ? null : JSON.stringify(c), { status: s, headers: { "content-type": "application/json" } });

    if (url === "https://polarremote.com/v2/oauth2/token" && metodo === "POST") {
      const h = (init.headers ?? {}) as Record<string, string>;
      if (h.Authorization !== "Basic " + Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString("base64")) {
        return json(401, { error: "invalid_client" });
      }
      if (h["Content-Type"] !== "application/x-www-form-urlencoded") return json(400, { error: "invalid_request" });
      const f = new URLSearchParams(String(init.body ?? ""));
      const c = this.codici.get(f.get("code") ?? "");
      if (f.get("grant_type") !== "authorization_code" || !c || c.usato) return json(400, { error: "invalid_grant" });
      // «redirect_uri: must be included if it was passed to the authorization endpoint».
      if (c.redirect !== null && f.get("redirect_uri") !== c.redirect) return json(400, { error: "invalid_grant" });
      c.usato = true;
      const token = `token-polar-finto-${this.tokenValidi.size + 1}`;
      this.tokenValidi.add(token);
      return json(200, { access_token: token, token_type: "bearer", expires_in: 31535999, x_user_id: POLAR_UID });
    }

    if (url === "https://www.polaraccesslink.com/v3/users" && metodo === "POST") {
      if (!this.bearerOk(init)) return json(401, undefined);
      const corpo = JSON.parse(String(init.body ?? "{}")) as Record<string, unknown>;
      if (typeof corpo["member-id"] !== "string") return json(400, undefined);
      if (this.registrato) return json(409, undefined);
      this.registrato = true;
      this.memberId = corpo["member-id"];
      this.registratoIl = this.orologio;
      return json(200, { "polar-user-id": POLAR_UID, "member-id": this.memberId, "registration-date": "2026-11-27T10:00:00" });
    }

    if (url === "https://www.polaraccesslink.com/v3/exercises" && metodo === "GET") {
      if (!this.bearerOk(init)) return json(401, undefined);
      // «partner must register the user before being able to access its data».
      if (!this.registrato) return json(403, undefined);
      // «Only exercises uploaded after the user was registered with your client are returned».
      const visibili = this.caricati.filter((e) => e.caricatoIl > this.registratoIl).map((e) => e.corpo);
      return json(200, visibili);
    }

    if (url === `https://www.polaraccesslink.com/v3/users/${POLAR_UID}` && metodo === "DELETE") {
      if (!this.bearerOk(init)) return json(401, undefined);
      this.registrato = false;
      this.tokenValidi.clear();
      return new Response(null, { status: 204 });
    }

    throw new Error(`rete vietata nel banco: ${metodo} ${url}`);
  }) as unknown as typeof fetch;
}

function banco() {
  const polar = new PolarHttpFinto();
  const store = new StoreMemoria();
  const ora = { t: new Date("2026-11-27T10:00:00Z") };
  // Disponibilita' letta con la funzione VERA dalle variabili del collaudo tester.
  const disponibilita = leggiDisponibilitaPolar({
    POLAR_TESTER_USER_IDS: TESTER,
  } as unknown as NodeJS.ProcessEnv);
  const d: DipendenzePolar = {
    abilitato: () => true,
    disponibilita: () => disponibilita,
    config: () => ({
      clientId: CLIENT_ID,
      clientSecret: CLIENT_SECRET,
      chiave: chiaveDaBase64(Buffer.alloc(32, 3).toString("base64"))!,
      chiaveAccountRef: chiaveDaBase64(Buffer.alloc(32, 9).toString("base64"))!,
    }),
    store: () => store,
    polar: new ClientAccessLink(polar.fetch),
    autentica: async (req) => {
      const m = /^Bearer jwt-(.+)$/.exec(req.headers.get("authorization") ?? "");
      if (!m) return new Response(JSON.stringify({ error: "missing_bearer_token" }), { status: 401 });
      return { userId: m[1] };
    },
    limite: () => true,
    adesso: () => ora.t,
  };
  return { d, polar, store, ora };
}

const richiesta = (metodo: string, percorso: string, utente: string, corpo?: unknown) =>
  new Request(`https://www.fitmesh.fit${percorso}`, {
    method: metodo,
    headers: { authorization: `Bearer jwt-${utente}`, "content-type": "application/json" },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });

const leggi = async (r: Response) => ({ status: r.status, corpo: (await r.json()) as Record<string, any> });

/** Esercizio con la forma dell'esempio della documentazione (GET /v3/exercises). */
const ESERCIZIO_DOC = {
  id: "2AC312F",
  upload_time: "2026-11-27T11:05:00Z",
  polar_user: `https://www.polaraccesslink.com/v3/users/${POLAR_UID}`,
  device: "Polar M400",
  device_id: "1111AAAA",
  start_time: "2026-11-27T08:00:00",
  start_time_utc_offset: 60,
  duration: "PT2H44M",
  calories: 530,
  distance: 1600,
  heart_rate: { average: 129, maximum: 147 },
  training_load: 143.22,
  sport: "OTHER",
  has_route: true,
  detailed_sport_info: "WATERSPORTS_WATERSKI",
};

describe("Polar, flusso completo in locale con AccessLink finto al livello HTTP", () => {
  it("Collega -> authorize -> callback -> completa (token + registrazione) -> primo allenamento visibile -> Scollega", async () => {
    const { d, polar, ora } = banco();

    // 0. L'app chiede lo stato: il tester vede «Collega», un altro account no.
    const s0 = await leggi(await gestisciStato(richiesta("GET", "/api/v1/polar/connection", TESTER), d));
    expect(s0.status).toBe(200);
    expect(s0.corpo).toMatchObject({ disponibile: true, connessione: { stato: "non_collegato" } });
    const altro = await leggi(await gestisciStato(richiesta("GET", "/api/v1/polar/connection", NON_TESTER), d));
    expect(altro.corpo.disponibile).toBe(false);

    // 1. «Collega»: il backend prepara l'authorize con redirect FISSO.
    const avvio = await leggi(await gestisciAvvio(richiesta("POST", "/api/v1/polar/connection/start", TESTER, {}), d));
    expect(avvio.status).toBe(201);
    expect(new URL(avvio.corpo.authorizeUrl).searchParams.get("redirect_uri")).toBe(POLAR_REDIRECT_URI);

    // 2. Consenso su Polar Flow (finto) e ritorno del browser sulla callback.
    const urlCallback = polar.autorizza(avvio.corpo.authorizeUrl);
    const pagina = await gestisciCallback(new Request(urlCallback), d);
    const html = await pagina.text();
    const destinazione = /url=([^"]+)"/.exec(html)?.[1] ?? "";
    expect(destinazione.startsWith(`${SCHEMA_RITORNO_APP}?esito=autorizzata&ritorno=`)).toBe(true);
    const ritorno = new URL(destinazione).searchParams.get("ritorno");
    // Alla callback nessuna chiamata a Polar: il codice aspetta il proprietario.
    expect(polar.richieste).toHaveLength(0);

    // 3. L'app completa con il JWT: scambio del codice e registrazione obbligatoria.
    const fine = await leggi(await gestisciCompleta(
      richiesta("POST", "/api/v1/polar/connection/complete", TESTER, { ritorno }), d));
    expect(fine.status).toBe(200);
    expect(fine.corpo.connessione.stato).toBe("collegato");
    expect(polar.richieste.map((r) => `${r.metodo} ${new URL(r.url).pathname}`)).toEqual([
      "POST /v2/oauth2/token",
      "POST /v3/users",
    ]);
    expect(polar.registrato).toBe(true);
    // member-id opaco: mai l'UUID FitMesh.
    expect(polar.memberId).not.toContain(TESTER);

    // 4. Prima lettura dopo il collegamento: nessun allenamento ancora caricato.
    const vuota = await leggi(await gestisciEsercizi(
      richiesta("GET", "/api/v1/polar/dati/esercizi?da=2026-11-20&a=2026-11-27", TESTER), d));
    expect(vuota.status).toBe(200);
    expect(vuota.corpo.ok).toBe("ok_vuota");
    expect(vuota.corpo.esercizi).toEqual([]);

    // 5. Il tester sincronizza un allenamento con Polar Flow; l'app rilegge.
    polar.carica(ESERCIZIO_DOC);
    ora.t = new Date("2026-11-27T11:10:00Z");
    const piena = await leggi(await gestisciEsercizi(
      richiesta("GET", "/api/v1/polar/dati/esercizi?da=2026-11-20&a=2026-11-27", TESTER), d));
    expect(piena.status).toBe(200);
    expect(piena.corpo.ok).toBe("ok_con_dati");
    expect(piena.corpo.esercizi).toHaveLength(1);
    expect(piena.corpo.esercizi[0]).toMatchObject({
      sorgente: "polar_accesslink",
      idEsterno: "2AC312F",
      categoria: "esercizi",
      inizioUtc: "2026-11-27T07:00:00Z", // 08:00 locale, offset +60 minuti
      offsetMinuti: 60,
      giornoLocale: "2026-11-27",
      durataSec: 2 * 3600 + 44 * 60,
      valori: { sport: "WATERSPORTS_WATERSKI", distanzaMetri: 1600, calorie: 530, fcMedia: 129, fcMassima: 147 },
    });
    expect(piena.corpo.connessione.primoDatoRicevutoIl).not.toBeNull();
    const testo = JSON.stringify(piena.corpo);
    for (const vietato of ["token-polar-finto", CLIENT_SECRET, String(POLAR_UID), "1111AAAA", "codice-polar-finto"]) {
      expect(testo).not.toContain(vietato);
    }

    // 6. «Scollega»: DELETE /v3/users/{id} con il token del proprietario -> 204.
    const via = await leggi(await gestisciScollega(richiesta("DELETE", "/api/v1/polar/connection", TESTER, {}), d));
    expect(via.status).toBe(200);
    expect(via.corpo.esitoRevoca).toBe("confermata");
    expect(polar.registrato).toBe(false);
    expect(polar.richieste.at(-1)).toEqual({ metodo: "DELETE", url: `https://www.polaraccesslink.com/v3/users/${POLAR_UID}` });
  });

  it("redirect diverso da quello dell'authorize: Polar rifiuta lo scambio e non nasce nessuna connessione", async () => {
    const { d, polar } = banco();
    const avvio = await leggi(await gestisciAvvio(richiesta("POST", "/api/v1/polar/connection/start", TESTER, {}), d));
    // Un authorize con un redirect diverso da quello che il backend usa nello scambio.
    const manomesso = new URL(avvio.corpo.authorizeUrl);
    manomesso.searchParams.set("redirect_uri", "https://www.fitmesh.fit/oauth/polar/callback");
    const urlCallback = polar.autorizza(manomesso.toString());
    const cb = new URL(urlCallback);
    const pagina = await gestisciCallback(
      new Request(`${POLAR_REDIRECT_URI}?code=${cb.searchParams.get("code")}&state=${cb.searchParams.get("state")}`), d);
    const ritorno = new URL(/url=([^"]+)"/.exec(await pagina.text())?.[1] ?? "x:").searchParams.get("ritorno");
    const fine = await leggi(await gestisciCompleta(
      richiesta("POST", "/api/v1/polar/connection/complete", TESTER, { ritorno }), d));
    expect(fine.status).toBeGreaterThanOrEqual(400);
    expect(polar.registrato).toBe(false);
    const stato = await leggi(await gestisciStato(richiesta("GET", "/api/v1/polar/connection", TESTER), d));
    expect(stato.corpo.connessione.stato).not.toBe("collegato");
  });
});
