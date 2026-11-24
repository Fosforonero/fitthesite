/**
 * Lo store Polar VERO contro un database VERO, attraverso PostgREST VERO.
 *
 * Lanciato da prova-migration-polar.sh (non e' un *.test.ts: la suite vitest
 * non lo raccoglie, perche' senza PostgREST sarebbe uno skip ambientale).
 *
 * Vero: lib/polar/store-supabase.ts, il client di produzione
 * (`createAdminClient` di lib/supabase/admin.ts, supabase-js), la Data API, i
 * ruoli e le revoche della migration, i gestori di lib/polar/gestori.ts.
 * Sostituiti: Polar (un ClientAccessLink finto, nessuna rete esterna),
 * l'autenticazione dell'utente (userId dall'header), l'orologio.
 * Un piccolo proxy locale toglie il prefisso `/rest/v1` che supabase-js
 * aggiunge e che PostgREST da solo non ha (in Supabase lo toglie Kong).
 *
 * Mai un token, un codice o un segreto in uscita: si stampano solo esiti.
 */
import { createHmac } from "node:crypto";
import http from "node:http";

import { ClientAccessLink, type EsitoPolar, type RispostaToken } from "@/lib/polar/accesslink";
import { chiaveDaBase64, decifra } from "@/lib/polar/custodia";
import * as g from "@/lib/polar/gestori";
import { StoreSupabase } from "@/lib/polar/store-supabase";

const REST = process.env.POLAR_PROVA_REST_URL ?? "";
const SEGRETO = process.env.POLAR_PROVA_JWT_SECRET ?? "";
if (!REST || !SEGRETO) {
  console.error("ROSSO: servono POLAR_PROVA_REST_URL e POLAR_PROVA_JWT_SECRET (li imposta il runner).");
  process.exit(2);
}
const U1 = "aaaaaaaa-0000-4000-8000-0000000000c1";
const U2 = "aaaaaaaa-0000-4000-8000-0000000000c2";
const CHIAVE = chiaveDaBase64(Buffer.alloc(32, 5).toString("base64"))!;
const TOKEN = "TOKEN-POLAR-SINTETICO-E2E";

let rossi = 0;
const ok = (m: string) => console.log(`ok     ${m}`);
const rosso = (m: string) => {
  rossi++;
  console.log(`ROSSO  ${m}`);
};
const atteso = (cond: boolean, m: string) => (cond ? ok(m) : rosso(m));

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
function jwt(claims: Record<string, unknown>): string {
  const testa = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ ...claims, exp: Math.floor(Date.now() / 1000) + 3600 })}`;
  return `${testa}.${createHmac("sha256", SEGRETO).update(testa).digest("base64url")}`;
}

/** Proxy: http://127.0.0.1:<p>/rest/v1/x -> REST/x, tutto il resto invariato. */
function avviaProxy(): Promise<{ url: string; chiudi: () => void }> {
  const dest = new URL(REST);
  const srv = http.createServer((req, res) => {
    const percorso = (req.url ?? "/").replace(/^\/rest\/v1/, "") || "/";
    const fwd = http.request(
      { host: dest.hostname, port: dest.port, path: percorso, method: req.method, headers: { ...req.headers, host: dest.host } },
      (r) => {
        res.writeHead(r.statusCode ?? 502, r.headers);
        r.pipe(res);
      },
    );
    fwd.on("error", () => {
      res.writeHead(502);
      res.end();
    });
    req.pipe(fwd);
  });
  return new Promise((ok) =>
    srv.listen(0, "127.0.0.1", () => {
      const a = srv.address() as { port: number };
      ok({ url: `http://127.0.0.1:${a.port}`, chiudi: () => srv.close() });
    }),
  );
}

class PolarFinto extends ClientAccessLink {
  uid = "555000111";
  scambi = 0;
  override async scambiaCodice(): Promise<EsitoPolar<RispostaToken>> {
    this.scambi++;
    return { ok: true, dati: { accessToken: TOKEN, polarUserId: this.uid, scadeTraSec: 31535999 } };
  }
  override async registraUtente(): Promise<EsitoPolar<"registrato" | "gia_registrato">> {
    return { ok: true, dati: "registrato" };
  }
  override async deregistraUtente(): Promise<EsitoPolar<true>> {
    return { ok: true, dati: true };
  }
  override async elencaEsercizi(): Promise<EsitoPolar<Record<string, unknown>[]>> {
    return {
      ok: true,
      dati: [{ id: "e1", start_time: "2026-11-09T07:30:00", start_time_utc_offset: 60, duration: "PT45M", sport: "RUNNING" }],
    };
  }
}

const ora = { t: new Date("2026-11-10T12:00:00Z") };
const polar = new PolarFinto();
function dipendenze(store: StoreSupabase): g.DipendenzePolar {
  return {
    abilitato: () => true,
    disponibilita: () => ({ pubblica: true, tester: new Set<string>() }),
    config: () => ({ clientId: "client-sintetico", clientSecret: "segreto-sintetico", chiave: CHIAVE }),
    store: () => store,
    polar,
    autentica: async (r) => {
      const u = r.headers.get("x-utente");
      return u ? { userId: u } : new Response("{}", { status: 401 });
    },
    limite: () => true,
    adesso: () => ora.t,
  };
}
const rq = (metodo: string, utente: string, query = "", corpo?: unknown) =>
  new Request(`https://www.fitmesh.fit/x${query}`, {
    method: metodo,
    headers: { "x-utente": utente, "content-type": "application/json" },
    ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }),
  });

async function avvia(d: g.DipendenzePolar, u: string): Promise<string> {
  const r = await g.gestisciAvvio(rq("POST", u), d);
  const j = await r.json();
  return new URL(j.authorizeUrl).searchParams.get("state") ?? "";
}
async function callback(d: g.DipendenzePolar, state: string): Promise<{ esito: string; ritorno: string }> {
  const html = await (await g.gestisciCallback(rq("GET", "", `?state=${state}&code=codice-sintetico`), d)).text();
  return {
    esito: /esito=([a-z_]+)/.exec(html)?.[1] ?? "",
    ritorno: /ritorno=([A-Za-z0-9_-]{43})/.exec(html)?.[1] ?? "",
  };
}
const completa = (d: g.DipendenzePolar, u: string, ritorno: string) =>
  g.gestisciCompleta(rq("POST", u, "", { ritorno }), d);

async function main(): Promise<void> {
  const proxy = await avviaProxy();
  process.env.NEXT_PUBLIC_SUPABASE_URL = proxy.url;
  process.env.SUPABASE_SERVICE_ROLE_KEY = jwt({ role: "service_role", iss: "supabase" });
  const store = new StoreSupabase(); // client di produzione: createAdminClient()
  const d = dipendenze(store);
  try {
    // 1. Data API: anon e authenticated rifiutati sui dati, non solo sulla carta.
    for (const [nome, chiave] of [
      ["anon", jwt({ role: "anon" })],
      ["authenticated (proprietario)", jwt({ role: "authenticated", sub: U1 })],
    ] as const) {
      for (const t of ["polar_connessioni", "polar_transazioni"]) {
        const r = await fetch(`${REST}/${t}?select=*`, { headers: { apikey: chiave, Authorization: `Bearer ${chiave}` } });
        const corpo = await r.text();
        atteso(r.status === 401 || r.status === 403, `${nome}: GET ${t} rifiutato (HTTP ${r.status})`);
        atteso(corpo.includes("42501"), `${nome}: ${t} rifiuto per privilegio (42501)`);
      }
    }

    // 2. Stato iniziale e avvio.
    let j = await (await g.gestisciStato(rq("GET", U1), d)).json();
    atteso(j.connessione?.stato === "non_collegato", "stato iniziale non_collegato");
    const s1 = await avvia(d, U1);
    atteso(/^[A-Za-z0-9_-]{43}$/.test(s1), "avvio: state opaco nell'URL di autorizzazione");
    j = await (await g.gestisciStato(rq("GET", U1), d)).json();
    atteso(j.connessione?.stato === "in_corso", "dopo l'avvio lo stato e' in_corso (transazione aperta letta dal DB)");

    // 3. Callback: il primo recapito autorizza, il secondo no (UPDATE condizionato).
    const c1 = await callback(d, s1);
    atteso(c1.esito === "autorizzata" && c1.ritorno.length === 43, "callback: autorizzata con handle di ritorno");
    const c1bis = await callback(d, s1);
    atteso(c1bis.esito === "non_valida", "callback ripetuta: non_valida, nessun secondo codice custodito");

    // 4. Un altro proprietario presenta il ritorno: 403 e la transazione brucia.
    let r = await completa(d, U2, c1.ritorno);
    atteso(r.status === 403, `completamento da un altro utente: 403 (HTTP ${r.status})`);
    r = await completa(d, U1, c1.ritorno);
    atteso(r.status === 409, `il proprietario dopo il furto: 409 transazione gia' usata (HTTP ${r.status})`);
    atteso(polar.scambi === 0, "nessuno scambio del codice per una transazione bruciata");

    // 5. Collegamento riuscito; due completamenti CONCORRENTI: uno solo vince.
    const s2 = await avvia(d, U1);
    const c2 = await callback(d, s2);
    const [ra, rb] = await Promise.all([completa(d, U1, c2.ritorno), completa(d, U1, c2.ritorno)]);
    const stati = [ra.status, rb.status].sort();
    atteso(stati[0] === 200 && stati[1] === 409, `completamenti concorrenti: un 200 e un 409 (${stati.join(",")})`);
    atteso(polar.scambi === 1, `un solo scambio del codice presso Polar (${polar.scambi})`);

    // 6. Il database custodisce testo cifrato, mai il chiaro.
    const admin = (await import("@/lib/supabase/admin")).createAdminClient() as unknown as {
      from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => { single: () => Promise<{ data: Record<string, string> }> } } };
    };
    const riga = (await admin.from("polar_connessioni").select("*").eq("user_id", U1).single()).data;
    atteso(riga?.stato === "collegato", "riga in DB: collegato");
    atteso(!!riga?.token_cifrato && !riga.token_cifrato.includes(TOKEN), "token in DB cifrato, non in chiaro");
    atteso(decifra(CHIAVE, riga.token_cifrato, `${U1}|polar-token`) === TOKEN, "il token cifrato si apre con l'AAD del proprietario");
    atteso(/^[0-9a-f]{32}$/.test(riga?.member_id ?? ""), "member-id opaco del backend");
    atteso(!JSON.stringify(riga).includes(polar.uid), "x_user_id di Polar mai in chiaro nella riga");

    // 7. Stesso account Polar per un secondo proprietario: rifiutato.
    const s3 = await avvia(d, U2);
    const c3 = await callback(d, s3);
    r = await completa(d, U2, c3.ritorno);
    atteso(r.status === 409 && (await r.json()).error === "account_polar_gia_collegato", "secondo proprietario sullo stesso account: 409");

    // 8. Lettura esercizi, poi scollegamento.
    j = await (await g.gestisciEsercizi(rq("GET", U1, "?da=2026-11-09&a=2026-11-10"), d)).json();
    atteso(j.ok === "ok_con_dati" && j.esercizi?.length === 1, "esercizi: un elemento mappato, istanti salvati");
    j = await (await g.gestisciScollega(rq("DELETE", U1, "", {}), d)).json();
    atteso(j.esitoRevoca === "confermata" && j.connessione?.stato === "non_collegato", "scollegamento confermato");
    const dopo = (await admin.from("polar_connessioni").select("*").eq("user_id", U1).single()).data;
    atteso(dopo?.token_cifrato === null && Number(dopo?.generazione) === 2, "dopo lo scollegamento: token cancellato, generazione 2");

    // 9. Scadenza: una callback oltre i 10 minuti non autorizza.
    const s4 = await avvia(d, U1);
    ora.t = new Date(ora.t.getTime() + 11 * 60_000);
    atteso((await callback(d, s4)).esito === "scaduta", "callback dopo 11 minuti: scaduta");
  } catch (e) {
    rosso(`eccezione: ${(e as Error).name}`);
  } finally {
    proxy.chiudi();
  }
  console.log(rossi === 0 ? "VERDE: store via PostgREST" : `ROSSO: ${rossi} prove fallite`);
  process.exit(rossi === 0 ? 0 : 1);
}

void main();
