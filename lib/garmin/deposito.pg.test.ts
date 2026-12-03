/**
 * GARMIN-01: deposito SQL su Postgres ISOLATO (container usa-e-getta).
 *
 * Gira solo se GARMIN01_PG_CONTAINER e' impostata e ha la forma
 * `pg-garmin01-<numero>` o `pg-garmin02-<numero>` (banco dell'Incremento B,
 * con entrambe le migrazioni): qualunque altro nome (supabase_db_fitmesh
 * compreso) viene rifiutato. Senza la variabile la suite e' SALTATA, e saltata non vuol
 * dire provata.
 *
 * Dal 30/11/2026 gira anche sul PostgreSQL 17 usa-e-getta dell'host creato da
 * supabase/tests/garmin/prova-ingestione-pg-host.sh, con la stessa guardia
 * stretta di ingestione e revoche (ingestione/banco-pg-host.ts: dichiarazione
 * sincrona, poi identita' del server PRIMA di ogni altra query). Cosi' un solo
 * banco esegue tutte e tre le suite pg Garmin.
 *
 * Le chiamate passano da psql (nel container o sul socket del banco host) con
 * `set role service_role`: si prova lo stesso DepositoSql di produzione con un
 * esecutore diverso da supabase-js (PostgREST non e' nel banco).
 */
import { execFile } from "node:child_process";

import { beforeAll, describe, expect, it } from "vitest";

import { contrattoDeposito } from "./deposito.contratto";
import { DepositoSql, type EsecutoreRpc } from "./deposito";
import { bancoHostDichiarato, verificaIdentitaBancoHost } from "./ingestione/banco-pg-host";

const CONTAINER = process.env.GARMIN01_PG_CONTAINER ?? "";
const BANCO_HOST = bancoHostDichiarato(process.env);
const ATTIVO = /^pg-garmin0[12]-\d+$/.test(CONTAINER) || BANCO_HOST !== null;

function psqlGrezzo(sql: string[], ruolo: string): Promise<string> {
  const base = ["-At", "-q", "-X", "-v", "ON_ERROR_STOP=1"];
  const args = BANCO_HOST
    ? ["-h", BANCO_HOST.socket, "-p", BANCO_HOST.porta, "-U", "postgres", "-d", BANCO_HOST.db, ...base]
    : ["exec", "-i", CONTAINER, "psql", "-U", "postgres", ...base];
  if (ruolo !== "postgres") args.push("-c", `set role ${ruolo}`);
  for (const s of sql) args.push("-c", s);
  return new Promise((ok, ko) => {
    execFile(BANCO_HOST ? "psql" : "docker", args, { timeout: 20_000 }, (err, stdout, stderr) => {
      if (err) ko(new Error(String(stderr || err.message).trim()));
      else ok(stdout.trim());
    });
  });
}

let identita: Promise<void> | null = null;
async function psql(sql: string[], ruolo = "service_role"): Promise<string> {
  if (BANCO_HOST) {
    identita ??= verificaIdentitaBancoHost(BANCO_HOST, (q) => psqlGrezzo([q], "postgres"));
    await identita;
  }
  return psqlGrezzo(sql, ruolo);
}

function letterale(v: unknown): string {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "number") return String(v);
  if (typeof v === "boolean") return v ? "true" : "false";
  if (Array.isArray(v)) return v.length ? `ARRAY[${v.map(letterale).join(",")}]::text[]` : "'{}'::text[]";
  return `'${String(v).replace(/'/g, "''")}'`;
}

const esecutorePsql: EsecutoreRpc = async (fn, args) => {
  if (!/^garmin_[a-z_]+$/.test(fn)) throw new Error("funzione non ammessa");
  const lista = Object.entries(args).map(([k, v]) => `${k} => ${letterale(v)}`).join(", ");
  const out = await psql([`select public.${fn}(${lista})::text`]);
  return out === "" ? null : JSON.parse(out);
};

/**
 * Le funzioni public.garmin_* create dalle quattro migrazioni Garmin, in ordine alfabetico (30/11/2026: 30).
 * Una migrazione che ne aggiunge o ne toglie una aggiorna QUESTO elenco, nominandola.
 */
const FUNZIONI_GARMIN_PUBLIC = [
  // 20261027100000_garmin_collegamento_diretto (14)
  "garmin_cancellazioni_da_revocare", "garmin_conn_attiva", "garmin_conn_leggi", "garmin_permessi_aggiorna",
  "garmin_rinnovo_acquisisci", "garmin_rinnovo_conferma", "garmin_rinnovo_rilascia", "garmin_scollega_esito",
  "garmin_scollega_inizia", "garmin_token_leggi", "garmin_tx_annulla", "garmin_tx_avvia", "garmin_tx_callback",
  "garmin_tx_reclama",
  // 20261027180000_garmin_ingestione (6)
  "garmin_dati_leggi", "garmin_ing_applica", "garmin_ing_fallisci", "garmin_ing_prendi", "garmin_ing_pulisci",
  "garmin_ing_ricevi",
  // 20261127120000_garmin_rinnovo_programmato (1)
  "garmin_rinnovi_in_scadenza",
  // 20261127200000_garmin_revoche_pendenti (9)
  "garmin_revoca_apri", "garmin_revoca_chiudi", "garmin_revoca_prendi", "garmin_revoca_rinnovata",
  "garmin_revoca_rinvia", "garmin_revoche_deregistrate", "garmin_revoche_perse_da_segnalare",
  "garmin_revoche_scadute", "garmin_revoche_stato",
].sort();

async function nuovoUtente(): Promise<string> {
  const id = crypto.randomUUID();
  await psql([`insert into auth.users (id, aud, role, email) values ('${id}', 'authenticated', 'authenticated', 'garmin01-${id}@esempio.invalid')`], "postgres");
  return id;
}

describe.skipIf(!ATTIVO)("deposito SQL su container isolato", () => {
  beforeAll(async () => {
    const nome = await psql(["select current_database()"], "postgres");
    expect(nome).toBeTruthy();
    // Stub di privacy_consents SOLO nel banco (in produzione la tabella esiste).
    await psql([`create table if not exists public.privacy_consents (
      user_id uuid primary key references auth.users(id) on delete cascade,
      data_deletion_requested_at timestamptz, data_deletion_completed_at timestamptz)`], "postgres");
  });

  it("cataloghi: RLS attiva senza policy, nessun privilegio per anon/authenticated", async () => {
    // Elenco ESPLICITO delle funzioni public.garmin_* attese, per nome: una funzione aggiunta, tolta o
    // sovraccaricata (stesso nome due volte in pg_proc) rende rosso il confronto e dice QUALE.
    const r = await psql([`select json_build_object(
      'fn_nomi', (select coalesce(json_agg(p.proname::text order by p.proname), '[]'::json) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'garmin\\_%'),
      'rls', (select bool_and(c.relrowsecurity) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='garmin_privato' and c.relkind='r'),
      'policy', (select count(*) from pg_policies where schemaname='garmin_privato'),
      'usage_anon', has_schema_privilege('anon','garmin_privato','USAGE'),
      'usage_auth', has_schema_privilege('authenticated','garmin_privato','USAGE'),
      'tab_anon', (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='garmin_privato' and c.relkind='r' and has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE')),
      'tab_auth', (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='garmin_privato' and c.relkind='r' and has_table_privilege('authenticated', c.oid, 'SELECT,INSERT,UPDATE,DELETE')),
      'fn_totali', (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'garmin\\_%'),
      'fn_anon', (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'garmin\\_%' and has_function_privilege('anon', p.oid, 'EXECUTE')),
      'fn_auth', (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'garmin\\_%' and has_function_privilege('authenticated', p.oid, 'EXECUTE')),
      'fn_service', (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'garmin\\_%' and has_function_privilege('service_role', p.oid, 'EXECUTE')),
      'fn_definer', (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'garmin\\_%' and p.prosecdef),
      'acl_public', (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where n.nspname='public' and p.proname like 'garmin\\_%' and a.grantee = 0)
    )::text`], "postgres");
    const { fn_nomi: nomi, ...c } = JSON.parse(r);
    expect(nomi).toEqual(FUNZIONI_GARMIN_PUBLIC);
    expect(c).toEqual({
      rls: true, policy: 0, usage_anon: false, usage_auth: false, tab_anon: 0, tab_auth: 0,
      // Tutte le funzioni dell'elenco: eseguibili SOLO da service_role, nessuna SECURITY DEFINER, nessun EXECUTE a PUBLIC.
      fn_totali: FUNZIONI_GARMIN_PUBLIC.length, fn_anon: 0, fn_auth: 0, fn_service: FUNZIONI_GARMIN_PUBLIC.length,
      fn_definer: 0, acl_public: 0,
    });
  });

  it("anon e authenticated: permesso negato su funzioni e tabelle (esecuzione, non solo cataloghi)", async () => {
    for (const ruolo of ["anon", "authenticated"]) {
      await expect(psql([`select public.garmin_conn_leggi('${crypto.randomUUID()}', now())`], ruolo))
        .rejects.toThrow(/permission denied/);
      await expect(psql(["select count(*) from garmin_privato.connessioni"], ruolo))
        .rejects.toThrow(/permission denied/);
    }
  });
});

contrattoDeposito("SQL su container isolato", async () => ({
  deposito: new DepositoSql(esecutorePsql),
  nuovoUtente,
  segnaCancellazione: async (u, richiestaIl) => {
    await psql([`insert into public.privacy_consents (user_id, data_deletion_requested_at) values ('${u}', '${richiestaIl.toISOString()}')`], "postgres");
  },
}), !ATTIVO);

describe.skipIf(!ATTIVO)("concorrenza reale (connessioni psql separate)", () => {
  it("dieci acquisizioni di lease in parallelo: una sola vince", async () => {
    const d = new DepositoSql(esecutorePsql);
    const u = await nuovoUtente();
    await d.connAttiva(u, `garmin-conc-${u}`, "0123456789abcdef", {
      accessCifrato: "a", refreshCifrato: "r", chiaveId: "k1", accessScadeIl: new Date(Date.now() + 1e6),
      accessDurataS: 86400, refreshScadeIl: new Date(Date.now() + 1e9),
    }, [], new Date());
    const ora = new Date();
    const esiti = await Promise.all(Array.from({ length: 10 }, () =>
      d.rinnovoAcquisisci(u, crypto.randomUUID(), ora, 60).then((r) => r.esito)));
    expect(esiti.filter((e) => e === "ok")).toHaveLength(1);
    expect(esiti.filter((e) => e === "occupato")).toHaveLength(9);
  });

  it("dieci reclami paralleli dello stesso ritorno: uno solo ottiene i segreti", async () => {
    const d = new DepositoSql(esecutorePsql);
    const u = await nuovoUtente();
    const s = crypto.randomUUID().replace(/-/g, "").padEnd(64, "0");
    const r = crypto.randomUUID().replace(/-/g, "").padEnd(64, "1");
    const ora = new Date();
    await d.txAvvia(u, s, "v1.k1.verifier", ora, 600);
    await d.txCallback(s, "autorizzata", "v1.k1.codice", r, ora, 300);
    const esiti = await Promise.all(Array.from({ length: 10 }, () => d.txReclama(u, r, ora).then((x) => x.esito)));
    expect(esiti.filter((e) => e === "ok")).toHaveLength(1);
    expect(esiti.filter((e) => e === "gia_usata")).toHaveLength(9);
  });

  it("due utenti attivano in parallelo lo stesso account Garmin: uno solo collegato", async () => {
    const d = new DepositoSql(esecutorePsql);
    const garminId = `garmin-gara-${crypto.randomUUID()}`;
    const utenti = await Promise.all(Array.from({ length: 6 }, () => nuovoUtente()));
    const t = { accessCifrato: "a", refreshCifrato: "r", chiaveId: "k1", accessScadeIl: new Date(Date.now() + 1e6),
      accessDurataS: 86400, refreshScadeIl: new Date(Date.now() + 1e9) };
    const esiti = await Promise.all(utenti.map((u) => d.connAttiva(u, garminId, "0123456789abcdef", t, [], new Date())
      .then((x) => x.esito)));
    expect(esiti.filter((e) => e === "ok")).toHaveLength(1);
    expect(esiti.filter((e) => e === "account_garmin_gia_collegato")).toHaveLength(5);
  });

  it("vincoli: una connessione attiva senza token viene rifiutata dal database", async () => {
    const u = await nuovoUtente();
    await expect(psql([`insert into garmin_privato.connessioni (user_id, stato, aggiornata_il) values ('${u}', 'attiva', now())`]))
      .rejects.toThrow(/connessioni_token_coerenti/);
  });
});

describe.skipIf(!ATTIVO)("route reali del contratto sul deposito SQL isolato (Garmin finto)", () => {
  it("A collega, B non vede nulla e non completa, rinnovo, verifica, scollegamento confermato", async () => {
    const { GarminFinto, Orologio, dipendenzeFinte, richiesta, deepLinkDaPagina, JWT_A, JWT_B, UTENTE_A, UTENTE_B,
      GARMIN_UTENTE_1 } = await import("./prova-sintetica");
    const h = await import("./http");
    for (const id of [UTENTE_A, UTENTE_B]) {
      await psql([`insert into auth.users (id, aud, role, email) values ('${id}', 'authenticated', 'authenticated', 'garmin01-${id}@esempio.invalid') on conflict (id) do nothing`], "postgres");
      await psql([`delete from garmin_privato.connessioni where user_id = '${id}'`, `delete from garmin_privato.transazioni where owner_user_id = '${id}'`], "postgres");
    }
    const garmin = new GarminFinto();
    garmin.utente(GARMIN_UTENTE_1, ["HEALTH_EXPORT"]);
    // Orologio vicino al reale: le funzioni SQL ricevono l'ora dal backend.
    const orologio = new Orologio(new Date());
    const { deps } = dipendenzeFinte({ garmin, orologio, deposito: new DepositoSql(esecutorePsql) });
    const P = "/api/v1/garmin/connection";
    const j = async (r: Response) => (await r.json()) as Record<string, any>;

    const avvio = await j(await h.gestisciAvvio(richiesta("POST", `${P}/start`, JWT_A, {}), deps));
    const pagina = await h.gestisciCallbackGarmin(new Request(garmin.autorizza(avvio.authorizeUrl, GARMIN_UTENTE_1)), deps);
    const ritorno = (await deepLinkDaPagina(pagina)).searchParams.get("ritorno");

    const sb = await j(await h.gestisciStato(richiesta("GET", P, JWT_B), deps));
    expect(sb.connessione.stato).toBe("non_collegato");

    const fine = await j(await h.gestisciCompletamento(richiesta("POST", `${P}/complete`, JWT_A, { ritorno }), deps));
    expect(fine.connessione).toMatchObject({ stato: "permessi_parziali", generazione: 1, permessi: { health: true, activity: false } });
    const ripetuto = await j(await h.gestisciCompletamento(richiesta("POST", `${P}/complete`, JWT_B, { ritorno }), deps));
    expect(ripetuto.error).toBe("transazione_gia_usata");

    // Nel database: token cifrati, nessun segreto in chiaro.
    const riga = await psql([`select row_to_json(c)::text from garmin_privato.connessioni c where user_id = '${UTENTE_A}'`], "postgres");
    for (const s of garmin.segretiEmessi) expect(riga).not.toContain(s);
    expect(riga).toContain('"access_cifrato":"v1.k1.');

    orologio.avanza(86400);
    garmin.utente(GARMIN_UTENTE_1, ["ACTIVITY_EXPORT", "HEALTH_EXPORT"]);
    const v = await j(await h.gestisciVerifica(richiesta("POST", `${P}/verify`, JWT_A, {}), deps));
    expect(v.connessione.stato).toBe("collegato");
    expect(garmin.richieste.filter((r) => (r.body ?? "").includes("grant_type=refresh_token"))).toHaveLength(1);

    const del = await j(await h.gestisciScollegamento(richiesta("DELETE", P, JWT_A), deps));
    expect(del).toMatchObject({ esitoRevoca: "confermata", connessione: { stato: "non_collegato", generazione: 2 } });
    const dopo = await psql([`select stato || '|' || coalesce(access_cifrato, 'null') from garmin_privato.connessioni where user_id = '${UTENTE_A}'`], "postgres");
    expect(dopo).toBe("chiusa|null");
  });
});
