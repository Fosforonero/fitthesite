/**
 * GARMIN-02: percorso concreto su Postgres ISOLATO
 * (ricezione -> voce -> worker -> riepilogo -> lettura dell'app).
 *
 * Gira solo con GARMIN01_PG_CONTAINER = `pg-garmin02-<n>` (migrazioni Garmin
 * applicate) o sul PostgreSQL usa-e-getta dell'host creato da
 * supabase/tests/garmin/prova-ingestione-pg-host.sh (guardia stretta in
 * banco-pg-host.ts). Senza, la suite e' SALTATA: saltata non vuol dire
 * provata. Le funzioni si chiamano via psql con `set role service_role`, come
 * in deposito.pg.test.ts; il passaggio supabase-js -> PostgREST non e' nel
 * banco. Ogni test usa utenti e ID Garmin nuovi; l'orologio e' sintetico.
 */
import { execFile } from "node:child_process";
import crypto from "node:crypto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { configFinta, GarminFinto, Orologio } from "../prova-sintetica";
import { DepositoSql, type EsecutoreRpc } from "../deposito";
import type { DipendenzeRoute } from "../http";
import { derivaConnessione } from "../servizio";
import { bancoHostDichiarato, verificaIdentitaBancoHost } from "./banco-pg-host";
import { DepositoIngestioneSql } from "./deposito-ingestione";
import { normalizzaVoce, type TipoNotifica } from "./normalizza";
import { allenamento, consegnaDiProva, corpoPush, daily, SENTINELLE, sonno } from "./prova-ingestione";
import { eseguiFinoAEsaurimento, eseguiTurno, POLITICA_CONSERVAZIONE } from "./worker";

const CONTAINER = process.env.GARMIN01_PG_CONTAINER ?? "";
// 27/11: in alternativa al container, il PostgreSQL 17 USA-E-GETTA dell'host
// creato da supabase/tests/garmin/prova-ingestione-pg-host.sh (solo socket
// Unix, nessuna porta TCP). Guardia stretta (banco-pg-host.ts): socket
// /tmp/garsock.XXXXXX, porta dello script, database dedicato e marca casuale;
// prima di ogni query si verifica che il server raggiunto sia proprio quello.
// Con variabili generiche (un socket qualunque) la suite resta SALTATA.
const BANCO_HOST = bancoHostDichiarato(process.env);
const SU_HOST = BANCO_HOST !== null;
const ATTIVO = /^pg-garmin02-\d+$/.test(CONTAINER) || SU_HOST;

function psqlGrezzo(sql: string[], ruolo: string): Promise<string> {
  const base = ["-At", "-q", "-X", "-v", "ON_ERROR_STOP=1"];
  const args = BANCO_HOST
    ? ["-h", BANCO_HOST.socket, "-p", BANCO_HOST.porta, "-U", "postgres", "-d", BANCO_HOST.db, ...base]
    : ["exec", "-i", CONTAINER, "psql", "-U", "postgres", ...base];
  if (ruolo !== "postgres") args.push("-c", `set role ${ruolo}`);
  for (const s of sql) args.push("-c", s);
  return new Promise((ok, ko) => {
    execFile(BANCO_HOST ? "psql" : "docker", args, { timeout: 30_000, maxBuffer: 16 * 1024 * 1024 }, (err, stdout, stderr) => {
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

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
function letterale(k: string, v: unknown): string {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "number") return String(v);
  if (typeof v === "boolean") return v ? "true" : "false";
  if (k === "p_permessi" && Array.isArray(v)) {
    return v.length ? `ARRAY[${v.map((x) => q(String(x))).join(",")}]::text[]` : "'{}'::text[]";
  }
  if (typeof v === "object") return `${q(JSON.stringify(v))}::jsonb`;
  return q(String(v));
}

const esecutore: EsecutoreRpc = async (fn, args) => {
  if (!/^garmin_[a-z_]+$/.test(fn)) throw new Error("funzione non ammessa");
  const lista = Object.entries(args).map(([k, v]) => `${k} => ${letterale(k, v)}`).join(", ");
  const out = await psql([`select public.${fn}(${lista})::text`]);
  return out === "" ? null : JSON.parse(out);
};

const conn = new DepositoSql(esecutore);
const dep = new DepositoIngestioneSql(esecutore);

const TOKEN = {
  accessCifrato: "v1.k1.finto-access", refreshCifrato: "v1.k1.finto-refresh", chiaveId: "k1",
  accessScadeIl: new Date("2027-01-01T00:00:00Z"), accessDurataS: 86_400, refreshScadeIl: new Date("2027-06-01T00:00:00Z"),
};
const TUTTI = ["ACTIVITY_EXPORT", "HEALTH_EXPORT"];

async function nuovoUtente(): Promise<string> {
  const id = crypto.randomUUID();
  await psql([`insert into auth.users (id, aud, role, email) values ('${id}', 'authenticated', 'authenticated', 'garmin02-${id}@esempio.invalid')`], "postgres");
  return id;
}
const nuovoGarmin = () => `garmin-finto-${crypto.randomUUID()}`;

async function collega(u: string, g: string, permessi: string[], orologio: Orologio): Promise<number> {
  const r = await conn.connAttiva(u, g, "0123456789abcdef", TOKEN, permessi, orologio.ora());
  if (r.esito !== "ok") throw new Error(`collegamento non riuscito: ${r.esito}`);
  return r.generazione;
}

/** Nessuna voce di un test precedente deve entrare nei conteggi del successivo. */
async function svuotaCoda() {
  await psql([`update garmin_privato.voci set stato = 'scartata', esito = 'banco_svuotato', corpo = null,
    lease_id = null, lease_scade_il = null, chiusa_il = now() where stato in ('in_coda', 'in_elaborazione')`], "postgres");
}

async function sql1(s: string): Promise<string> {
  return psql([s], "postgres");
}
async function json<T = Record<string, unknown>>(s: string): Promise<T> {
  return JSON.parse(await sql1(`select coalesce((${s})::text, 'null')`)) as T;
}

let orologio: Orologio;
const consegna = (tipo: TipoNotifica, voci: unknown[], opz: { grezzo?: string } = {}) =>
  consegnaDiProva(tipo, corpoPush(tipo, voci), { deposito: dep, ora: orologio.ora }, opz);
const turno = () => eseguiTurno({ deposito: dep, ora: orologio.ora, uuid: () => crypto.randomUUID() });
const tuttiITurni = () => eseguiFinoAEsaurimento({ deposito: dep, ora: orologio.ora, uuid: () => crypto.randomUUID() });
const leggi = (u: string) => dep.leggiDati(u, "2026-10-01", "2026-10-31");
const stato = async (u: string) => (await conn.connLeggi(u, orologio.ora())).riga;

let log: string[] = [];
beforeEach(async () => {
  orologio = new Orologio(new Date("2026-10-27T10:00:00.000Z"));
  log = [];
  for (const m of ["info", "log", "warn", "error"] as const) {
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => { log.push(a.map(String).join(" ")); });
  }
  if (ATTIVO) await svuotaCoda();
});
afterEach(() => { vi.restoreAllMocks(); });

describe.skipIf(!ATTIVO)("cataloghi e ruoli reali del database isolato", () => {
  it("tabelle nuove: RLS attiva, nessuna policy, nessun privilegio per anon/authenticated (anche sequenze)", async () => {
    const c = await json(`select json_build_object(
      'tabelle', (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='garmin_privato' and c.relkind='r'),
      'rls', (select bool_and(c.relrowsecurity) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='garmin_privato' and c.relkind='r'),
      'policy', (select count(*) from pg_policies where schemaname='garmin_privato'),
      'priv_tab', (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace cross join (values ('anon'),('authenticated')) r(nome)
                   where n.nspname='garmin_privato' and c.relkind='r' and has_table_privilege(r.nome, c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')),
      'priv_seq', (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace cross join (values ('anon'),('authenticated')) r(nome)
                   where n.nspname='garmin_privato' and c.relkind='S' and has_sequence_privilege(r.nome, c.oid, 'USAGE,SELECT,UPDATE')),
      'fn_ing', (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and (p.proname like 'garmin\\_ing\\_%' or p.proname='garmin_dati_leggi')),
      'fn_ing_service', (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and (p.proname like 'garmin\\_ing\\_%' or p.proname='garmin_dati_leggi') and has_function_privilege('service_role', p.oid, 'EXECUTE')),
      'fn_falle', (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace cross join (values ('anon'),('authenticated')) r(nome)
                   where ((n.nspname='public' and p.proname like 'garmin\\_%') or n.nspname='garmin_privato') and has_function_privilege(r.nome, p.oid, 'EXECUTE')),
      'fn_public', (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                   where ((n.nspname='public' and p.proname like 'garmin\\_%') or n.nspname='garmin_privato') and a.grantee = 0),
      'definer', (select coalesce(json_agg(p.proname order by p.proname), '[]'::json) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where ((n.nspname='public' and p.proname like 'garmin\\_%') or n.nspname='garmin_privato') and p.prosecdef),
      'trigger', (select count(*) from pg_trigger t where t.tgname='connessioni_revoca_dati_alla_chiusura' and not t.tgisinternal))`);
    // 27/11/2026 (20261127200000_garmin_revoche_pendenti): +2 tabelle (revoche_pendenti,
    // revoche_esiti) e le DUE sole funzioni SECURITY DEFINER, entrambe funzioni
    // trigger senza EXECUTE per nessun client (privacy_consents e cascata).
    expect(c).toEqual({ tabelle: 8, rls: true, policy: 0, priv_tab: 0, priv_seq: 0, fn_ing: 6, fn_ing_service: 6,
      fn_falle: 0, fn_public: 0, definer: ["conta_revoca_persa", "ferma_alla_richiesta_di_cancellazione"], trigger: 1 });
  });

  it("anon e authenticated: permesso negato ESEGUENDO funzioni e letture", async () => {
    const u = crypto.randomUUID();
    for (const ruolo of ["anon", "authenticated"]) {
      for (const s of [
        `select public.garmin_dati_leggi('${u}', '2026-10-01', '2026-10-02')`,
        `select public.garmin_ing_ricevi('dailies', repeat('a', 64), 1, '[]'::jsonb, '{}'::jsonb, now())`,
        `select public.garmin_ing_prendi(gen_random_uuid(), now(), 60, 10, 8)`,
        `select public.garmin_ing_applica(1, gen_random_uuid(), now(), '{}'::jsonb)`,
        `select public.garmin_ing_pulisci(now(), 86400, 86400, 86400)`,
        "select count(*) from garmin_privato.riepiloghi",
        "select count(*) from garmin_privato.voci",
        "select count(*) from garmin_privato.ricevute",
      ]) {
        await expect(psql([s], ruolo), `${ruolo}: ${s}`).rejects.toThrow(/permission denied/);
      }
    }
  });
});

describe.skipIf(!ATTIVO)("percorso concreto: ricezione, worker, lettura", () => {
  it("utenti A/B isolati, utente sconosciuto mai salvato, permesso parziale, primo/ultimo solo con dati validi", async () => {
    const [a, b] = [await nuovoUtente(), await nuovoUtente()];
    const [gA, gB, gX] = [nuovoGarmin(), nuovoGarmin(), nuovoGarmin()];
    await collega(a, gA, TUTTI, orologio);
    await collega(b, gB, ["HEALTH_EXPORT"], orologio);
    expect((await stato(a))?.primoDatoIl).toBeNull();

    const r1 = await consegna("dailies", [daily(gA), daily(gB, { steps: 4100 }), daily(gX, { steps: SENTINELLE.passi })]);
    expect(r1.status).toBe(200);
    const ric = await json<{ voci: number; scartate: Record<string, number>; grezzi_sconosciuto: number }>(`select json_build_object(
      'voci', (select count(*) from garmin_privato.voci v join garmin_privato.ricevute r on r.id=v.ricevuta_id where v.user_id in ('${a}','${b}')),
      'scartate', (select r.voci_scartate from garmin_privato.ricevute r order by r.id desc limit 1),
      'grezzi_sconosciuto', (select count(*) from garmin_privato.voci v where v.corpo::text like '%${gX}%'))`);
    expect(ric).toEqual({ voci: 2, scartate: { utente_non_collegato: 1 }, grezzi_sconosciuto: 0 });
    // Ricevuta persistita non e' un dato valido.
    expect((await stato(a))?.primoDatoIl).toBeNull();

    // Senza ACTIVITY_EXPORT: la voce si salva (un cambio permessi potrebbe
    // essere in coda) e si scarta all'elaborazione, frammento cancellato.
    const r2 = await consegna("activities", [allenamento(gB)]);
    expect(r2.status).toBe(200);
    expect(await json(`select voci_scartate from garmin_privato.ricevute order by id desc limit 1`)).toEqual({});

    const t = await turno();
    expect(t).toMatchObject({ prese: 3, applicate: 2, scartate: 1, decisioni: { nuovo: 2, permesso_assente: 1 } });
    const sa = await stato(a);
    expect(sa?.primoDatoIl?.toISOString()).toBe("2026-10-27T10:00:00.000Z");
    expect(sa?.ultimoDatoIl?.toISOString()).toBe("2026-10-27T10:00:00.000Z");

    const [la, lb] = [await leggi(a), await leggi(b)];
    expect(la.map((x) => [x.tipo, x.dataRiferimento, x.dati.passi])).toEqual([["dailies", "2026-10-26", 7300]]);
    expect(lb.map((x) => [x.tipo, x.dati.passi])).toEqual([["dailies", 4100]]);
    expect(JSON.stringify(la)).not.toContain(gA);
    expect(await json(`select count(*) from garmin_privato.voci where user_id in ('${a}','${b}') and corpo is not null`)).toBe(0);

    // Stessa consegna ripetuta: duplicata, nessuna voce, ultimo dato invariato.
    orologio.avanza(600);
    expect(await (await consegna("dailies", [daily(gA), daily(gB, { steps: 4100 }), daily(gX, { steps: SENTINELLE.passi })])).json())
      .toMatchObject({ esito: "duplicata" });
    expect((await turno()).prese).toBe(0);
    // Stesso contenuto con byte diversi: voce nuova, decisione «duplicato», ultimo invariato.
    const rovesciato = Object.fromEntries(Object.entries(daily(gA)).reverse());
    await consegna("dailies", [rovesciato]);
    expect((await turno()).decisioni).toEqual({ duplicato: 1 });
    expect((await stato(a))?.ultimoDatoIl?.toISOString()).toBe("2026-10-27T10:00:00.000Z");

    // Log: solo codici e conteggi.
    const tutto = log.join("\n");
    for (const s of [gA, gB, gX, a, b, String(SENTINELLE.passi), "7300", "4100"]) expect(tutto).not.toContain(s);
  });

  it("lettura dell'app: route reale sul deposito SQL, solo il proprietario del JWT, nessun identificativo Garmin", async () => {
    const [a, b] = [await nuovoUtente(), await nuovoUtente()];
    const [gA, gB] = [nuovoGarmin(), nuovoGarmin()];
    await collega(a, gA, TUTTI, orologio);
    await collega(b, gB, TUTTI, orologio);
    await consegna("dailies", [daily(gA), daily(gB, { steps: 4100 })]);
    await consegna("activities", [allenamento(gA, { summaryId: "garmin-finto-multi", isParent: true, activityType: "MULTI_SPORT" }),
      allenamento(gA, { summaryId: "garmin-finto-figlio", parentSummaryId: "garmin-finto-multi", activityType: "CYCLING" })]);
    await consegna("sleeps", [sonno(gA)]);
    await tuttiITurni();

    const jwt: Record<string, string> = { "Bearer jwt-garmin02-a": a, "Bearer jwt-garmin02-b": b };
    const deps: DipendenzeRoute = {
      config: () => configFinta(),
      // 193 scelta A: i due proprietari sono tester.
      disponibilita: () => ({ pubblica: false, tester: new Set([a, b]) }),
      credenzialiScollegamento: () => null,
      autentica: async (req) => {
        const h = req.headers.get("authorization");
        if (!h) return { errore: "missing_bearer_token" };
        return jwt[h] ? { userId: jwt[h] } : { errore: "invalid_or_expired_token" };
      },
      deposito: () => conn,
      letturaDati: () => dep,
      trasporto: new GarminFinto().trasporto,
      ora: orologio.ora,
    };
    const h = await import("../http");
    const chiedi = (tok: string | null, qs: string) => h.gestisciDati(new Request(`https://www.fitmesh.fit/api/v1/garmin/data?${qs}`,
      { headers: tok ? { authorization: tok } : {} }), deps);

    const ra = await chiedi("Bearer jwt-garmin02-a", "dal=2026-10-20&al=2026-10-31");
    expect(ra.status).toBe(200);
    const ja = await ra.json();
    expect(ja.connessione).toMatchObject({ stato: "collegato", primoDatoRicevutoIl: "2026-10-27T10:00:00.000Z" });
    expect(ja.dati.map((d: { tipo: string }) => d.tipo).sort()).toEqual(["allenamento", "allenamento", "giornaliero", "sonno"]);
    const figlio = ja.dati.find((d: { dati: { tipoAttivita: string } }) => d.dati.tipoAttivita === "CYCLING");
    const padre = ja.dati.find((d: { dati: { tipoAttivita: string } }) => d.dati.tipoAttivita === "MULTI_SPORT");
    expect(figlio.genitoreId).toBe(padre.id);
    expect(ja.aggregatiSonno).toEqual([{ dataRiferimento: "2026-10-26", sessioni: 1, durataSonnoS: 25_200, motivo: null }]);
    const testo = JSON.stringify(ja);
    for (const s of [gA, gB, "garmin-finto-multi", "garmin-finto-figlio", "garmin-finto-sonno-1", SENTINELLE.nomeAttivita, "4100"]) {
      expect(testo).not.toContain(s);
    }

    const jb = await (await chiedi("Bearer jwt-garmin02-b", "dal=2026-10-20&al=2026-10-31")).json();
    expect(jb.dati.map((d: { dati: { passi: number } }) => d.dati.passi)).toEqual([4100]);
    expect((await chiedi(null, "dal=2026-10-20&al=2026-10-31")).status).toBe(401);
    expect((await chiedi("Bearer jwt-garmin02-a", "dal=2026-09-01&al=2026-10-31")).status).toBe(400);
    expect((await chiedi("Bearer jwt-garmin02-a", "dal=2026-10-01&al=2026-10-02&dal=2026-01-01")).status).toBe(400);
  });
});

describe.skipIf(!ATTIVO)("aggiornamenti, ordine invertito, conflitti", () => {
  it("giorno parziale poi completo: sostituisce; il parziale tardivo non torna indietro", async () => {
    const u = await nuovoUtente();
    const g = nuovoGarmin();
    await collega(u, g, TUTTI, orologio);
    await consegna("dailies", [daily(g, { durationInSeconds: 43_200, steps: 3000 })]);
    await turno();
    orologio.avanza(3600);
    await consegna("dailies", [daily(g, { steps: 7300 })]);
    expect((await turno()).decisioni).toEqual({ sostituisce: 1 });
    orologio.avanza(3600);
    await consegna("dailies", [daily(g, { durationInSeconds: 43_200, steps: 3100 })]);
    expect((await turno()).decisioni).toEqual({ superata: 1 });
    const [r] = await leggi(u);
    expect([r.dati.passi, r.dati.periodoMonitoratoS, r.inConflitto, r.alternative]).toEqual([7300, 86_400, false, 0]);
    // L'ultimo dato e' quello della sostituzione, non della consegna superata.
    expect((await stato(u))?.ultimoDatoIl?.toISOString()).toBe("2026-10-27T11:00:00.000Z");
  });

  it("stessa finestra, dati diversi: stesso esito qualunque sia l'ordine di ELABORAZIONE; conflitto conservato", async () => {
    const esiti: unknown[] = [];
    for (const inverso of [false, true]) {
      await svuotaCoda();
      const u = await nuovoUtente();
      const g = nuovoGarmin();
      await collega(u, g, TUTTI, orologio);
      await consegna("dailies", [daily(g, { steps: 7000 })]);
      await consegna("dailies", [daily(g, { steps: 7500 })]);
      const lease = crypto.randomUUID();
      const { voci } = await dep.prendi(lease, orologio.ora(), 120, 10, 8);
      expect(voci).toHaveLength(2);
      const ordine = inverso ? [...voci].reverse() : voci;
      const decisioni = [];
      for (const v of ordine) {
        decisioni.push((await dep.applica(v.id, lease, orologio.ora(), normalizzaVoce(v.tipo, v.corpo))) as { decisione: string });
      }
      expect(decisioni.map((d) => d.decisione)).toEqual(inverso ? ["nuovo", "conflitto_conservata"] : ["nuovo", "conflitto_applicata"]);
      const [r] = await leggi(u);
      esiti.push({ passi: r.dati.passi, inConflitto: r.inConflitto, alternative: r.alternative });
    }
    expect(esiti).toEqual([
      { passi: 7500, inConflitto: true, alternative: 1 },
      { passi: 7500, inConflitto: true, alternative: 1 },
    ]);
  });

  it("sonno: il finale vince sul provvisorio in entrambi gli ordini d'arrivo; fasi sostituite senza duplicati", async () => {
    for (const finalePrima of [false, true]) {
      await svuotaCoda();
      const u = await nuovoUtente();
      const g = nuovoGarmin();
      await collega(u, g, TUTTI, orologio);
      const provvisorio = sonno(g, { validation: "ENHANCED_TENTATIVE", durationInSeconds: 18_000, remSleepInSeconds: 1000 });
      const inizio = provvisorio.startTimeInSeconds;
      const finale = sonno(g, { validation: "ENHANCED_FINAL", sleepLevelsMap: {
        deep: [{ startTimeInSeconds: inizio, endTimeInSeconds: inizio + 7000 }],
        light: [{ startTimeInSeconds: inizio + 7000, endTimeInSeconds: inizio + 25_200 }],
      } });
      for (const s of finalePrima ? [finale, provvisorio] : [provvisorio, finale]) {
        await consegna("sleeps", [s]);
        await turno();
      }
      const righe = await leggi(u);
      expect(righe).toHaveLength(1);
      expect(righe[0].dati.validazione).toBe("ENHANCED_FINAL");
      expect((righe[0].dati.intervalli as unknown[]).length).toBe(2);
      expect(righe[0].inConflitto).toBe(false);
    }
  });

  it("sonno: stesso inizio con summaryId diverso = aggiornamento; sessione separata resta separata e non diventa pisolino", async () => {
    const u = await nuovoUtente();
    const g = nuovoGarmin();
    await collega(u, g, TUTTI, orologio);
    await consegna("sleeps", [sonno(g, { validation: "AUTO_TENTATIVE" })]);
    await turno();
    await consegna("sleeps", [sonno(g, { summaryId: "garmin-finto-sonno-1-bis", validation: "AUTO_FINAL" })]);
    expect((await turno()).decisioni).toEqual({ sostituisce: 1 });
    const pomeriggio = Date.UTC(2026, 9, 26, 13, 0, 0) / 1000;
    await consegna("sleeps", [sonno(g, { summaryId: "garmin-finto-sonno-diurno", startTimeInSeconds: pomeriggio,
      durationInSeconds: 2400, awakeDurationInSeconds: 0, sleepLevelsMap: undefined, validation: "AUTO_FINAL" })]);
    await turno();
    const righe = await leggi(u);
    expect(righe).toHaveLength(2);
    expect(righe.every((r) => (r.dati.pisolini as unknown[]).length === 0)).toBe(true);
    const { aggregatiSonno } = (await import("./lettura")).versoApp(righe);
    expect(aggregatiSonno).toEqual([{ dataRiferimento: "2026-10-26", sessioni: 2, durataSonnoS: 27_600, motivo: null }]);
  });

  it("allenamento con stesso summaryId e contenuto diverso: conflitto, nessuna perdita, al massimo 3 alternative", async () => {
    const u = await nuovoUtente();
    const g = nuovoGarmin();
    await collega(u, g, TUTTI, orologio);
    for (const d of [7000, 7100, 7200, 7300, 7400]) {
      await consegna("activities", [allenamento(g, { distanceInMeters: d })]);
    }
    await tuttiITurni();
    const [r] = await leggi(u);
    expect([r.dati.distanzaM, r.inConflitto, r.alternative]).toEqual([7400, true, 3]);
  });
});

describe.skipIf(!ATTIVO)("concorrenza, riavvio del worker, persistenza prima dell'ACK", () => {
  it("quattro worker concorrenti: ogni voce elaborata una sola volta, esito deterministico", async () => {
    const u = await nuovoUtente();
    const g = nuovoGarmin();
    await collega(u, g, TUTTI, orologio);
    for (let i = 0; i < 12; i += 1) await consegna("dailies", [daily(g, { steps: 6000 + i })]);
    const corse = await Promise.all(Array.from({ length: 4 }, async () => {
      const turni = [];
      for (let k = 0; k < 6; k += 1) {
        turni.push(await eseguiTurno({ deposito: dep, ora: orologio.ora, uuid: () => crypto.randomUUID() }, { limite: 3 }));
      }
      return turni;
    }));
    const tutti = corse.flat();
    expect(tutti.reduce((s, t) => s + t.prese, 0)).toBe(12);
    expect(tutti.reduce((s, t) => s + t.lease_perse + t.errori, 0)).toBe(0);
    const chiuse = await json<Array<{ esito: string; n: number }>>(`select json_agg(x) from (select esito, count(*) as n
      from garmin_privato.voci where user_id = '${u}' group by esito order by esito) x`);
    const totale = chiuse.reduce((s, x) => s + x.n, 0);
    expect(totale).toBe(12);
    expect(chiuse.find((x) => x.esito === "nuovo")?.n).toBe(1);
    const [r] = await leggi(u);
    expect(r.dati.passi).toBe(6011);
    expect(r.alternative).toBe(3);
  });

  it("due prese simultanee non condividono voci", async () => {
    const u = await nuovoUtente();
    const g = nuovoGarmin();
    await collega(u, g, TUTTI, orologio);
    for (let i = 0; i < 6; i += 1) await consegna("dailies", [daily(g, { steps: 100 + i })]);
    const [x, y] = await Promise.all([1, 2].map(() => dep.prendi(crypto.randomUUID(), orologio.ora(), 120, 4, 8)));
    const ix = x.voci.map((v) => v.id);
    const iy = y.voci.map((v) => v.id);
    expect(ix.length + iy.length).toBe(6);
    expect(ix.filter((i) => iy.includes(i))).toEqual([]);
  });

  it("worker morto: la voce torna disponibile alla scadenza della lease; la vecchia lease non applica piu'", async () => {
    const u = await nuovoUtente();
    const g = nuovoGarmin();
    await collega(u, g, TUTTI, orologio);
    await consegna("dailies", [daily(g)]);
    const vecchia = crypto.randomUUID();
    const { voci: [v] } = await dep.prendi(vecchia, orologio.ora(), 120, 10, 8);
    // «crash»: nessuna applicazione. Prima della scadenza nessuno la riprende.
    orologio.avanza(60);
    expect((await turno()).prese).toBe(0);
    orologio.avanza(61);
    const t = await turno();
    expect(t).toMatchObject({ prese: 1, applicate: 1 });
    expect(await dep.applica(v.id, vecchia, orologio.ora(), normalizzaVoce(v.tipo, v.corpo))).toEqual({ esito: "lease_persa" });
    expect(await json(`select tentativi from garmin_privato.voci where id = ${v.id}`)).toBe(2);
    expect(await leggi(u)).toHaveLength(1);
  });

  it("tentativi esauriti: errore definitivo, frammento conservato al massimo 7 giorni, metadati al massimo 30", async () => {
    const u = await nuovoUtente();
    const g = nuovoGarmin();
    await collega(u, g, TUTTI, orologio);
    await consegna("dailies", [daily(g)]);
    await dep.prendi(crypto.randomUUID(), orologio.ora(), 120, 10, 2);
    orologio.avanza(121);
    await dep.prendi(crypto.randomUUID(), orologio.ora(), 120, 10, 2);
    orologio.avanza(121);
    const terza = await dep.prendi(crypto.randomUUID(), orologio.ora(), 120, 10, 2);
    expect(terza).toEqual({ voci: [], esaurite: 1 });
    const voce = `select json_build_object('stato', stato, 'corpo', corpo is not null, 'errore', ultimo_errore) from garmin_privato.voci where user_id = '${u}'`;
    expect(await json(voce)).toEqual({ stato: "errore_definitivo", corpo: true, errore: "lease_scaduta" });
    orologio.avanza(7 * 86_400 + 1);
    await dep.pulisci(orologio.ora(), POLITICA_CONSERVAZIONE);
    expect(await json(voce)).toEqual({ stato: "errore_definitivo", corpo: false, errore: "lease_scaduta" });
    orologio.avanza(23 * 86_400);
    await dep.pulisci(orologio.ora(), POLITICA_CONSERVAZIONE);
    expect(await json(voce)).toBeNull();
    await expect(dep.pulisci(orologio.ora(), { metadatiS: 60, erroriS: 60, alternativeS: 60 })).rejects.toThrow();
  });

  it("errore di persistenza PRIMA del commit: 503 e nulla salvato; ACK perso DOPO il commit: la ripetizione e' una duplicata", async () => {
    const u = await nuovoUtente();
    const g = nuovoGarmin();
    await collega(u, g, TUTTI, orologio);
    const prima = await json(`select count(*) from garmin_privato.ricevute`);
    const rotto = new DepositoIngestioneSql(async (fn, args) => {
      if (fn === "garmin_ing_ricevi") throw new Error("connessione caduta");
      return esecutore(fn, args);
    });
    const corpo = corpoPush("dailies", [daily(g)]);
    const r1 = await consegnaDiProva("dailies", corpo, { deposito: rotto, ora: orologio.ora });
    expect(r1.status).toBe(503);
    expect(await json(`select count(*) from garmin_privato.ricevute`)).toBe(prima);

    const ackPerso = new DepositoIngestioneSql(async (fn, args) => {
      const out = await esecutore(fn, args);
      if (fn === "garmin_ing_ricevi") throw new Error("risposta persa");
      return out;
    });
    expect((await consegnaDiProva("dailies", corpo, { deposito: ackPerso, ora: orologio.ora })).status).toBe(503);
    expect(await (await consegnaDiProva("dailies", corpo, { deposito: dep, ora: orologio.ora })).json()).toMatchObject({ esito: "duplicata" });
    expect(await tuttiITurni()).toBeTruthy();
    expect(await json(`select count(*) from garmin_privato.voci where user_id = '${u}'`)).toBe(1);
    expect(await leggi(u)).toHaveLength(1);
  });
});

describe.skipIf(!ATTIVO)("revoca, scollegamento, cancellazione ed eventi tardivi", () => {
  it("scollegamento confermato: dati cancellati, voci aperte scartate; dopo il ricollegamento i vecchi dati non tornano", async () => {
    const u = await nuovoUtente();
    const g = nuovoGarmin();
    const gen1 = await collega(u, g, TUTTI, orologio);
    await consegna("dailies", [daily(g)]);
    await turno();
    orologio.avanza(60);
    const vecchioCorpo = corpoPush("sleeps", [sonno(g)]);
    await consegnaDiProva("sleeps", vecchioCorpo, { deposito: dep, ora: orologio.ora }); // in coda, non elaborata

    orologio.avanza(60);
    const ini = await conn.scollegaInizia(u, orologio.ora(), 60);
    if (ini.esito !== "ok") throw new Error(ini.esito);
    expect(await conn.scollegaEsito(u, ini.generazione, "confermata", null, orologio.ora())).toBe("ok");
    const chiusura = orologio.ora();
    expect(await leggi(u)).toEqual([]);
    expect(await json(`select json_agg(json_build_object('stato', stato, 'esito', esito, 'corpo', corpo is not null))
      from garmin_privato.voci where user_id = '${u}' and tipo = 'sleeps'`))
      .toEqual([{ stato: "scartata", esito: "connessione_chiusa", corpo: false }]);

    // Consegna tardiva mentre e' scollegato: non salvata.
    orologio.avanza(60);
    await consegna("dailies", [daily(g, { steps: 1 })]);
    expect(await json(`select voci_scartate from garmin_privato.ricevute order by id desc limit 1`)).toEqual({ utente_non_collegato: 1 });

    // Ricollegamento dello STESSO account Garmin.
    orologio.avanza(60);
    const gen2 = await collega(u, g, TUTTI, orologio);
    expect(gen2).toBeGreaterThan(gen1);
    expect((await stato(u))?.primoDatoIl).toBeNull();
    // La vecchia consegna ripetuta identica: duplicata.
    expect(await (await consegnaDiProva("sleeps", vecchioCorpo, { deposito: dep, ora: orologio.ora })).json())
      .toMatchObject({ esito: "duplicata" });
    // Vecchi dati in un corpo nuovo: arrivano dopo il ricollegamento ma iniziano
    // prima della revoca -> scartati con motivo, mai attribuiti alla connessione nuova.
    await consegna("dailies", [daily(g, { steps: 7301 })]);
    expect((await turno()).decisioni).toEqual({ precede_revoca: 1 });
    expect(await leggi(u)).toEqual([]);
    expect((await stato(u))?.primoDatoIl).toBeNull();
    // Dati nuovi (giorno successivo, iniziato dopo la revoca): accettati.
    await consegna("dailies", [daily(g, { calendarDate: "2026-10-28", startTimeInSeconds: Date.UTC(2026, 9, 27, 23, 0, 0) / 1000 })]);
    expect((await turno()).decisioni).toEqual({ nuovo: 1 });
    expect((await leggi(u)).map((r) => r.dataRiferimento)).toEqual(["2026-10-28"]);
    expect((await stato(u))?.primoDatoIl?.getTime()).toBeGreaterThan(chiusura.getTime());
  });

  it("voce ricevuta in una generazione ed elaborata nella successiva: scartata (generazione_non_attiva)", async () => {
    const u = await nuovoUtente();
    const g = nuovoGarmin();
    await collega(u, g, TUTTI, orologio);
    await consegna("dailies", [daily(g)]);
    // Rinnovo rifiutato: revocata (nessuna chiusura, la voce resta in coda).
    const lease = crypto.randomUUID();
    await conn.rinnovoAcquisisci(u, lease, orologio.ora(), 60);
    expect(await conn.rinnovoRilascia(u, lease, true, "riautorizzazione_necessaria", orologio.ora())).toBe("ok");
    orologio.avanza(60);
    await collega(u, g, TUTTI, orologio);
    expect((await turno()).decisioni).toEqual({ generazione_non_attiva: 1 });
    expect(await leggi(u)).toEqual([]);
  });

  async function revocaPerRinnovo(u: string) {
    const lease = crypto.randomUUID();
    await conn.rinnovoAcquisisci(u, lease, orologio.ora(), 60);
    expect(await conn.rinnovoRilascia(u, lease, true, "riautorizzazione_necessaria", orologio.ora())).toBe("ok");
  }

  it("R7 poi ricollegamento con un ALTRO account Garmin: i dati del vecchio account spariscono e non si confrontano con il nuovo", async () => {
    const u = await nuovoUtente();
    const [g1, g2] = [nuovoGarmin(), nuovoGarmin()];
    await collega(u, g1, TUTTI, orologio);
    await consegna("dailies", [daily(g1)]);
    await consegna("sleeps", [sonno(g1)]);
    expect((await turno()).decisioni).toEqual({ nuovo: 2 });
    await revocaPerRinnovo(u);
    expect(await leggi(u)).toHaveLength(2); // R7: finche' revocata i dati restano
    orologio.avanza(60);
    await collega(u, g2, TUTTI, orologio);
    expect(await leggi(u)).toEqual([]);
    expect((await stato(u))?.primoDatoIl).toBeNull();
    // Stesso giorno (daily parziale contenuto nella finestra di g1) e stesso
    // summaryId/inizio del sonno di g1: per il nuovo account sono dati nuovi.
    await consegna("dailies", [daily(g2, { steps: 4000, durationInSeconds: 36_000 })]);
    await consegna("sleeps", [sonno(g2)]);
    expect((await turno()).decisioni).toEqual({ nuovo: 2 });
    const righe = await leggi(u);
    expect(righe.map((r) => [r.tipo, r.inConflitto, r.alternative]).sort()).toEqual([["dailies", false, 0], ["sleeps", false, 0]]);
    expect(righe.find((r) => r.tipo === "dailies")?.dati.passi).toBe(4000);
    expect((await stato(u))?.primoDatoIl).not.toBeNull();
  });

  it("R7 poi ricollegamento dello STESSO account: i dati restano e primo/ultimo dato restano coerenti con dati[]", async () => {
    const u = await nuovoUtente();
    const g = nuovoGarmin();
    await collega(u, g, TUTTI, orologio);
    await consegna("dailies", [daily(g)]);
    expect((await turno()).decisioni).toEqual({ nuovo: 1 });
    const prima = await stato(u);
    await revocaPerRinnovo(u);
    orologio.avanza(60);
    await collega(u, g, TUTTI, orologio);
    expect(await leggi(u)).toHaveLength(1);
    const dopo = await stato(u);
    expect(dopo?.primoDatoIl?.toISOString()).toBe(prima?.primoDatoIl?.toISOString());
    expect(dopo?.ultimoDatoIl?.toISOString()).toBe(prima?.ultimoDatoIl?.toISOString());
  });

  it("deregistrazione e revoca per rinnovo in entrambi gli ordini: i dati si cancellano sempre (R5)", async () => {
    const datiRevocati = (u: string) =>
      json(`select dati_revocati_fino_al is not null from garmin_privato.connessioni where user_id = '${u}'`);
    // Ordine A: deregistrazione in coda, poi rinnovo rifiutato, poi il worker.
    const a = await nuovoUtente();
    const gA = nuovoGarmin();
    await collega(a, gA, TUTTI, orologio);
    await consegna("dailies", [daily(gA)]);
    await turno();
    await consegna("deregistrations", [{ userId: gA }]);
    await revocaPerRinnovo(a);
    expect((await turno()).decisioni).toEqual({ connessione_revocata: 1 });
    expect(await leggi(a)).toEqual([]);
    expect(await datiRevocati(a)).toBe(true);
    expect(derivaConnessione(await stato(a), null, orologio.ora())).toMatchObject({ stato: "revocato", riautorizzazioneNecessaria: true });

    // Ordine B: rinnovo rifiutato prima, deregistrazione dopo: accettata alla ricezione.
    const b = await nuovoUtente();
    const gB = nuovoGarmin();
    await collega(b, gB, TUTTI, orologio);
    await consegna("dailies", [daily(gB)]);
    await turno();
    await revocaPerRinnovo(b);
    orologio.avanza(60);
    await consegna("deregistrations", [{ userId: gB }]);
    expect(await json(`select json_build_object('accodate', voci_accodate, 'scartate', voci_scartate)
      from garmin_privato.ricevute order by id desc limit 1`)).toEqual({ accodate: 1, scartate: {} });
    expect((await turno()).decisioni).toEqual({ connessione_revocata: 1 });
    expect(await leggi(b)).toEqual([]);
    expect(await datiRevocati(b)).toBe(true);
    expect((await stato(b))?.stato).toBe("revocata");
  });

  it("due deregistrazioni identiche dello stesso account separate da un ricollegamento: la seconda revoca", async () => {
    const u = await nuovoUtente();
    const g = nuovoGarmin();
    await collega(u, g, TUTTI, orologio);
    const ini = await conn.scollegaInizia(u, orologio.ora(), 60);
    if (ini.esito !== "ok") throw new Error(ini.esito);
    expect(await conn.scollegaEsito(u, ini.generazione, "confermata", null, orologio.ora())).toBe("ok");
    // La deregistrazione che conferma la nostra revoca: connessione gia' chiusa.
    orologio.avanza(60);
    await consegna("deregistrations", [{ userId: g }]);
    expect(await json(`select voci_scartate from garmin_privato.ricevute order by id desc limit 1`)).toEqual({ utente_non_collegato: 1 });
    // Ricollegamento dello stesso account, dati nuovi applicati.
    orologio.avanza(60);
    await collega(u, g, TUTTI, orologio);
    await consegna("dailies", [daily(g, { calendarDate: "2026-10-28", startTimeInSeconds: Date.UTC(2026, 9, 27, 23, 0, 0) / 1000 })]);
    expect((await turno()).decisioni).toEqual({ nuovo: 1 });
    // L'utente revoca da Garmin Connect: corpo identico byte per byte al primo.
    orologio.avanza(3600);
    expect(await (await consegna("deregistrations", [{ userId: g }])).json()).toMatchObject({ esito: "accodata" });
    expect((await turno()).decisioni).toEqual({ connessione_revocata: 1 });
    expect((await stato(u))?.stato).toBe("revocata");
    expect(await leggi(u)).toEqual([]);
  });

  it("permesso concesso ma ancora in coda: il push che arriva subito dopo si salva e si applica", async () => {
    const u = await nuovoUtente();
    const g = nuovoGarmin();
    await collega(u, g, ["HEALTH_EXPORT"], orologio);
    const t0 = orologio.ora().getTime() / 1000;
    await consegna("userPermissionsChange", [{ userId: g, summaryId: "x-perm-concesso", permissions: TUTTI, changeTimeInSeconds: t0 + 30 }]);
    await consegna("activities", [allenamento(g)]);
    expect(await json(`select json_build_object('accodate', voci_accodate, 'scartate', voci_scartate)
      from garmin_privato.ricevute order by id desc limit 1`)).toEqual({ accodate: 1, scartate: {} });
    expect((await turno()).decisioni).toEqual({ permessi_aggiornati: 1, nuovo: 1 });
    expect((await leggi(u)).map((r) => r.tipo)).toEqual(["activities"]);
  });

  it("deregistrazione Garmin su connessione attiva: revocata, dati cancellati, voci in coda scartate", async () => {
    const u = await nuovoUtente();
    const g = nuovoGarmin();
    await collega(u, g, TUTTI, orologio);
    await consegna("dailies", [daily(g)]);
    await turno();
    await consegna("deregistrations", [{ userId: g }]);
    await consegna("sleeps", [sonno(g)]);
    const t = await turno();
    expect(t.decisioni).toEqual({ connessione_revocata: 1 });
    expect(t.lease_perse).toBe(1);
    const riga = await stato(u);
    expect(riga?.stato).toBe("revocata");
    expect(derivaConnessione(riga, null, orologio.ora())).toMatchObject({ stato: "revocato", riautorizzazioneNecessaria: true });
    expect(await leggi(u)).toEqual([]);
    expect(await json(`select count(*) from garmin_privato.voci where user_id = '${u}' and corpo is not null`)).toBe(0);
    // Un dato tardivo dopo la deregistrazione non viene nemmeno salvato.
    await consegna("dailies", [daily(g, { steps: 2 })]);
    expect(await json(`select voci_scartate from garmin_privato.ricevute order by id desc limit 1`)).toEqual({ utente_non_collegato: 1 });
  });

  it("deregistrazione durante uno scollegamento incerto: conferma e chiude", async () => {
    const u = await nuovoUtente();
    const g = nuovoGarmin();
    await collega(u, g, TUTTI, orologio);
    const ini = await conn.scollegaInizia(u, orologio.ora(), 60);
    if (ini.esito !== "ok") throw new Error(ini.esito);
    await conn.scollegaEsito(u, ini.generazione, "incerta", "revoca_remota_incerta", orologio.ora());
    await consegna("deregistrations", [{ userId: g }]);
    expect((await turno()).decisioni).toEqual({ scollegamento_confermato_da_garmin: 1 });
    expect((await stato(u))?.stato).toBe("chiusa");
  });

  it("cambio permessi: si applica solo se piu' recente; senza HEALTH_EXPORT i dailies non diventano riepiloghi", async () => {
    const u = await nuovoUtente();
    const g = nuovoGarmin();
    await collega(u, g, TUTTI, orologio);
    const t0 = orologio.ora().getTime() / 1000;
    await consegna("userPermissionsChange", [{ userId: g, summaryId: "x-perm-1", permissions: ["ACTIVITY_EXPORT"], changeTimeInSeconds: t0 + 60 }]);
    await consegna("userPermissionsChange", [{ userId: g, summaryId: "x-perm-0", permissions: TUTTI, changeTimeInSeconds: t0 + 30 }]);
    expect((await turno()).decisioni).toEqual({ permessi_aggiornati: 1, permessi_superati: 1 });
    expect((await stato(u))?.permessi).toEqual(["ACTIVITY_EXPORT"]);
    await consegna("dailies", [daily(g)]);
    await consegna("activities", [allenamento(g)]);
    expect((await turno()).decisioni).toEqual({ permesso_assente: 1, nuovo: 1 });
    expect((await leggi(u)).map((r) => r.tipo)).toEqual(["activities"]);
    expect(await json(`select count(*) from garmin_privato.voci where user_id = '${u}' and corpo is not null`)).toBe(0);
  });

  it("cancellazione dell'account: a cascata spariscono riepiloghi, voci e alternative; l'altro utente resta; le ricevute non contengono dati", async () => {
    const [a, b] = [await nuovoUtente(), await nuovoUtente()];
    const [gA, gB] = [nuovoGarmin(), nuovoGarmin()];
    await collega(a, gA, TUTTI, orologio);
    await collega(b, gB, TUTTI, orologio);
    await consegna("activities", [allenamento(gA, { distanceInMeters: 1 }), allenamento(gB)]);
    await consegna("activities", [allenamento(gA, { distanceInMeters: 2 })]);
    await tuttiITurni();
    await consegna("dailies", [daily(gA), daily(gB)]); // in coda
    await sql1(`delete from auth.users where id = '${a}'`);
    expect(await json(`select json_build_object(
      'riepiloghi', (select count(*) from garmin_privato.riepiloghi where user_id = '${a}'),
      'voci', (select count(*) from garmin_privato.voci where user_id = '${a}'),
      'alternative', (select count(*) from garmin_privato.versioni_alternative where user_id = '${a}'),
      'connessione', (select count(*) from garmin_privato.connessioni where user_id = '${a}'),
      'b_riepiloghi', (select count(*) from garmin_privato.riepiloghi where user_id = '${b}'),
      'b_voci_aperte', (select count(*) from garmin_privato.voci where user_id = '${b}' and stato = 'in_coda'),
      'ricevute_con_id_garmin', (select count(*) from garmin_privato.ricevute r where row_to_json(r)::text like '%${gA}%'))`))
      .toEqual({ riepiloghi: 0, voci: 0, alternative: 0, connessione: 0, b_riepiloghi: 1, b_voci_aperte: 1, ricevute_con_id_garmin: 0 });
  });
});

describe.skipIf(!ATTIVO)("payload malformati, voci non valide, conservazione", () => {
  it("JSON malformato: 400, nessuna ricevuta; voce non normalizzabile: scartata con motivo e frammento cancellato", async () => {
    const u = await nuovoUtente();
    const g = nuovoGarmin();
    await collega(u, g, TUTTI, orologio);
    const prima = await json(`select count(*) from garmin_privato.ricevute`);
    expect((await consegna("dailies", [], { grezzo: `{"dailies":[{"userId":"${g}"` })).status).toBe(400);
    expect(await json(`select count(*) from garmin_privato.ricevute`)).toBe(prima);
    await consegna("dailies", [daily(g, { calendarDate: undefined }), { userId: g, steps: "molti" }]);
    expect((await turno()).decisioni).toEqual({ data_fonte_assente: 2 });
    expect(await json(`select json_agg(distinct stato) from garmin_privato.voci where user_id = '${u}'`)).toEqual(["scartata"]);
    expect(await json(`select count(*) from garmin_privato.voci where user_id = '${u}' and corpo is not null`)).toBe(0);
  });

  it("pulizia: metadati e alternative oltre la conservazione cancellati, i riepiloghi restano", async () => {
    const u = await nuovoUtente();
    const g = nuovoGarmin();
    await collega(u, g, TUTTI, orologio);
    await consegna("activities", [allenamento(g, { distanceInMeters: 10 })]);
    await consegna("activities", [allenamento(g, { distanceInMeters: 20 })]);
    await tuttiITurni();
    expect((await leggi(u))[0].alternative).toBe(1);
    orologio.avanza(31 * 86_400);
    const r = await dep.pulisci(orologio.ora(), POLITICA_CONSERVAZIONE);
    expect(r.voci_cancellate).toBeGreaterThanOrEqual(2);
    expect(r.alternative_cancellate).toBeGreaterThanOrEqual(1);
    expect(await json(`select count(*) from garmin_privato.voci where user_id = '${u}'`)).toBe(0);
    const [riga] = await leggi(u);
    expect([riga.dati.distanzaM, riga.alternative, riga.inConflitto]).toEqual([20, 0, true]);
  });
});

// 27/11/2026 — dal «Connetti» ai primi dati che l'app legge, tutto sul deposito SQL.
// Garmin finto al livello del trasporto (PKCE S256, client_id/secret nel corpo
// come in OAuth2 PKCE 2.0 §2, rotazione del refresh); push con le forme di
// Health API 2.1 §4 (dailies) e Activity API 2.1 §4.1/§6.1 (activities). Per i
// collaudi senza orologio Activity API 2.1 §6.1 indica l'attivita' MANUALE su
// connect.garmin.com/modern/activity/manual: deviceName «unknown», manual=true.
describe.skipIf(!ATTIVO)("percorso completo: Connetti -> callback -> completa -> push -> worker -> /data", () => {
  it("il tester collega, Garmin consegna un daily e un'attivita' manuale, l'app li legge; scollegato non legge piu'", async () => {
    const h = await import("../http");
    const tester = await nuovoUtente();
    const altro = await nuovoUtente();
    const gTester = nuovoGarmin();
    const garmin = new GarminFinto();
    garmin.utente(gTester);
    const jwt: Record<string, string> = { "Bearer jwt-e2e-tester": tester, "Bearer jwt-e2e-altro": altro };
    const deps: DipendenzeRoute = {
      config: () => configFinta(),
      disponibilita: () => ({ pubblica: false, tester: new Set([tester]) }),
      credenzialiScollegamento: () => null,
      autentica: async (req) => {
        const a = req.headers.get("authorization");
        if (!a) return { errore: "missing_bearer_token" };
        return jwt[a] ? { userId: jwt[a] } : { errore: "invalid_or_expired_token" };
      },
      deposito: () => conn,
      letturaDati: () => dep,
      trasporto: garmin.trasporto,
      ora: orologio.ora,
      limita: () => true,
    };
    const req = (metodo: string, percorso: string, chi: string | null, corpo?: unknown) =>
      new Request(`https://www.fitmesh.fit${percorso}`, {
        method: metodo,
        headers: chi ? { authorization: `Bearer jwt-e2e-${chi}` } : {},
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
      });
    const leggiJson = async (r: Response) => ({ status: r.status, j: (await r.json()) as Record<string, any> });

    // 0. Stato: il tester vede «Connetti», l'altro account no.
    const s0 = await leggiJson(await h.gestisciStato(req("GET", "/api/v1/garmin/connection", "tester"), deps));
    expect(s0.j).toMatchObject({ disponibile: true, connessione: { stato: "non_collegato" } });
    const sAltro = await leggiJson(await h.gestisciStato(req("GET", "/api/v1/garmin/connection", "altro"), deps));
    expect(sAltro.j.disponibile).toBe(false);

    // 1. Connetti -> authorize (finto) -> callback -> deep link -> completa.
    const avvio = await leggiJson(await h.gestisciAvvio(req("POST", "/api/v1/garmin/connection/start", "tester", {}), deps));
    expect(avvio.status).toBe(201);
    const pagina = await h.gestisciCallbackGarmin(new Request(garmin.autorizza(avvio.j.authorizeUrl, gTester)), deps);
    const link = /<a href="([^"]+)">/.exec(await pagina.text())?.[1].replace(/&amp;/g, "&") ?? "";
    const deep = new URL(link);
    expect(deep.searchParams.get("esito")).toBe("autorizzata");
    const fine = await leggiJson(await h.gestisciCompletamento(
      req("POST", "/api/v1/garmin/connection/complete", "tester", { ritorno: deep.searchParams.get("ritorno") }), deps));
    expect(fine.status).toBe(200);
    expect(fine.j.connessione).toMatchObject({ stato: "collegato", permessi: { health: true, activity: true }, primoDatoRicevutoIl: null });
    expect(await json(`select count(*) from garmin_privato.connessioni where user_id = '${tester}' and stato = 'attiva'`)).toBe(1);

    // 2. Prima del primo push: collegato, nessun dato.
    const vuota = await leggiJson(await h.gestisciDati(req("GET", "/api/v1/garmin/data?dal=2026-10-20&al=2026-10-31", "tester"), deps));
    expect(vuota.status).toBe(200);
    expect(vuota.j.dati).toEqual([]);

    // 3. Garmin consegna (push) un daily e un'attivita' manuale; il worker elabora.
    orologio.avanza(3600);
    expect((await consegna("dailies", [daily(gTester, { calendarDate: "2026-10-27", summaryId: "garmin-finto-daily-e2e",
      startTimeInSeconds: Date.UTC(2026, 9, 26, 23, 0, 0) / 1000, steps: 6543 })])).status).toBe(200);
    expect((await consegna("activities", [allenamento(gTester, { summaryId: "garmin-finto-manuale-e2e", activityType: "WALKING",
      startTimeInSeconds: Date.UTC(2026, 9, 27, 11, 0, 0) / 1000, durationInSeconds: 1800, deviceName: "unknown", manual: true,
      isWebUpload: false, distanceInMeters: 2400, steps: undefined, startingLatitudeInDegree: undefined,
      startingLongitudeInDegree: undefined })])).status).toBe(200);
    await tuttiITurni();

    // 4. L'app legge: il daily (passi in Home) e l'allenamento manuale, senza identificativi Garmin.
    const piena = await leggiJson(await h.gestisciDati(req("GET", "/api/v1/garmin/data?dal=2026-10-20&al=2026-10-31", "tester"), deps));
    expect(piena.status).toBe(200);
    expect(piena.j.connessione.primoDatoRicevutoIl).not.toBeNull();
    const giornaliero = piena.j.dati.find((d: { tipo: string }) => d.tipo === "giornaliero");
    const allen = piena.j.dati.find((d: { tipo: string }) => d.tipo === "allenamento");
    expect(giornaliero?.dati.passi).toBe(6543);
    expect(allen?.dati).toMatchObject({ tipoAttivita: "WALKING", durataS: 1800, manuale: true, dispositivo: null });
    const testo = JSON.stringify(piena.j);
    for (const s of [gTester, "garmin-finto-daily-e2e", "garmin-finto-manuale-e2e", ...garmin.segretiEmessi]) {
      expect(testo).not.toContain(s);
    }
    // L'altro account non legge niente (fuori elenco).
    expect((await h.gestisciDati(req("GET", "/api/v1/garmin/data?dal=2026-10-20&al=2026-10-31", "altro"), deps)).status)
      .toBeGreaterThanOrEqual(400);

    // 5. Disconnetti: DELETE registration su Garmin (obbligatoria, PKCE 2.0 §6), dati cancellati.
    const via = await leggiJson(await h.gestisciScollegamento(req("DELETE", "/api/v1/garmin/connection", "tester", {}), deps));
    expect(via.status).toBe(200);
    expect(via.j.esitoRevoca).toBe("confermata");
    expect(garmin.revocheRicevute).toBe(1);
    const dopo = await leggiJson(await h.gestisciDati(req("GET", "/api/v1/garmin/data?dal=2026-10-20&al=2026-10-31", "tester"), deps));
    expect(dopo.j.dati ?? []).toEqual([]);
  });
});

// 27/11/2026: rinnovo programmato (OAuth2 PKCE 2.0 §3) sul deposito SQL vero.
describe.skipIf(!ATTIVO)("rinnovo programmato su SQL: elenco, lease fra connessioni separate, invalid_grant", () => {
  const GIORNO = 86_400;
  async function collegaVero(garmin: GarminFinto, u: string, g: string) {
    const h = await import("../http");
    const deps: DipendenzeRoute = {
      config: () => configFinta(),
      disponibilita: () => ({ pubblica: false, tester: new Set([u]) }),
      credenzialiScollegamento: () => null,
      autentica: async () => ({ userId: u }),
      deposito: () => conn,
      letturaDati: () => dep,
      trasporto: garmin.trasporto,
      ora: orologio.ora,
      limita: () => true,
    };
    const r = (p: string, corpo: unknown) => new Request(`https://www.fitmesh.fit${p}`, {
      method: "POST", headers: { authorization: "Bearer jwt-rinnovo" }, body: JSON.stringify(corpo),
    });
    const avvio = (await (await h.gestisciAvvio(r("/api/v1/garmin/connection/start", {}), deps)).json()) as { authorizeUrl: string };
    const pagina = await h.gestisciCallbackGarmin(new Request(garmin.autorizza(avvio.authorizeUrl, g)), deps);
    const link = new URL(/<a href="([^"]+)">/.exec(await pagina.text())?.[1].replace(/&amp;/g, "&") ?? "");
    const fine = await h.gestisciCompletamento(r("/api/v1/garmin/connection/complete", { ritorno: link.searchParams.get("ritorno") }), deps);
    expect(fine.status).toBe(200);
  }
  const servizio = async (garmin: GarminFinto) => {
    const s = await import("../servizio");
    const sd = {
      config: configFinta() as import("../servizio").ConfigCompleta, deposito: conn, trasporto: garmin.trasporto,
      ora: orologio.ora, casuale: () => "", uuid: () => crypto.randomUUID(),
    };
    return { s, sd };
  };
  const rinnovi = (garmin: GarminFinto) => garmin.richieste.filter((r) => (r.body ?? "").includes("grant_type=refresh_token")).length;

  it("due esecuzioni concorrenti su connessioni psql separate: un solo rinnovo; poi fuori soglia", async () => {
    const u = await nuovoUtente();
    const g = nuovoGarmin();
    const garmin = new GarminFinto();
    garmin.utente(g);
    await collegaVero(garmin, u, g);
    const prima = await json<{ v: number }>(`select json_build_object('v', versione_token) from garmin_privato.connessioni where user_id = '${u}'`);
    orologio.avanza(80 * GIORNO);
    garmin.ritardoTokenMs = 300;
    const { s, sd } = await servizio(garmin);
    const elenco = await conn.rinnoviInScadenza(orologio.ora(), 14 * GIORNO, 1000);
    expect(elenco).toContain(u);
    const [a, b] = await Promise.all([s.rinnovaRefreshInScadenza(sd, u, 14 * GIORNO), s.rinnovaRefreshInScadenza(sd, u, 14 * GIORNO)]);
    expect([a, b].sort()).toEqual(["occupato", "rinnovato"]);
    expect(rinnovi(garmin)).toBe(1);
    const dopo = await json<{ v: number; stato: string; lease: boolean; giorni: number }>(`select json_build_object('v', versione_token,
      'stato', stato, 'lease', lease_id is not null,
      'giorni', round(extract(epoch from (refresh_scade_il - '${orologio.ora().toISOString()}'::timestamptz)) / 86400))
      from garmin_privato.connessioni where user_id = '${u}'`);
    expect(dopo).toEqual({ v: prima.v + 1, stato: "attiva", lease: false, giorni: 90 });
    expect(await conn.rinnoviInScadenza(orologio.ora(), 14 * GIORNO, 1000)).not.toContain(u);
    expect(await s.rinnovaRefreshInScadenza(sd, u, 14 * GIORNO)).toBe("non_necessario");
    expect(rinnovi(garmin)).toBe(1);
  });

  it("invalid_grant: revocata senza token sul database, esce dall'elenco (nessun loop)", async () => {
    const u = await nuovoUtente();
    const g = nuovoGarmin();
    const garmin = new GarminFinto();
    garmin.utente(g);
    await collegaVero(garmin, u, g);
    orologio.avanza(80 * GIORNO);
    garmin.guasti.set("https://diauth.garmin.com/di-oauth2-service/oauth/token", [{ status: 400, corpo: '{"error":"invalid_grant"}' }]);
    const { s, sd } = await servizio(garmin);
    expect(await s.rinnovaRefreshInScadenza(sd, u, 14 * GIORNO)).toBe("riautorizzazione");
    expect(await json(`select json_build_object('stato', stato, 'access', access_cifrato is null, 'refresh', refresh_cifrato is null,
      'errore', ultimo_errore) from garmin_privato.connessioni where user_id = '${u}'`))
      .toEqual({ stato: "revocata", access: true, refresh: true, errore: "riautorizzazione_necessaria" });
    expect(await conn.rinnoviInScadenza(orologio.ora(), 14 * GIORNO, 1000)).not.toContain(u);
    expect(rinnovi(garmin)).toBe(1);
  });

  it("la funzione dell'elenco e' eseguibile solo da service_role", async () => {
    for (const ruolo of ["anon", "authenticated"]) {
      await expect(psql([`select public.garmin_rinnovi_in_scadenza(now(), 1, 1)`], ruolo)).rejects.toThrow(/permission denied/);
    }
  });
});
