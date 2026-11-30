/**
 * 193 (27/11/2026): coda delle revoche Garmin pendenti su Postgres ISOLATO.
 *
 * Gira solo sul PostgreSQL 17 usa-e-getta dell'host creato da
 * supabase/tests/garmin/prova-ingestione-pg-host.sh (guardia stretta in
 * ingestione/banco-pg-host.ts) o nel container `pg-garmin02-<n>`. Senza, la
 * suite e' SALTATA: saltata non vuol dire provata. Le funzioni si chiamano via
 * psql con `set role service_role`; il passaggio supabase-js -> PostgREST non
 * e' nel banco. Il servizio e' quello vero, con il Garmin finto (nessuna rete).
 *
 * Il banco ha stub minimi di `public.privacy_consents` e `public.profiles` e la
 * `gdpr_process_deletions` della migrazione 20260616065134 (24 ore). NON ha i
 * lock della 20260825130300 (servono le tabelle billing): non cambiano la
 * condizione delle 24 ore.
 *
 * Isolamento (30/11/2026). Il banco puo' essere riusato (seconda corsa sullo
 * stesso cluster) e condiviso con le suite del deposito e dell'ingestione, che
 * lasciano le loro righe. gdpr_process_deletions e garmin_revoche_scadute
 * lavorano su TUTTE le righe, come in produzione, e i contatori di
 * revoche_esiti sono aggregati per giorno, senza utente. Quindi:
 *  - ogni corsa ha una marca (CORSA) negli utenti e negli account Garmin finti;
 *    prima delle prove si tolgono le righe lasciate da corse precedenti di
 *    QUESTA suite, dopo le prove quelle della corsa;
 *  - dove la funzione di prodotto tocca anche righe altrui, la prova conta le
 *    righe altrui davvero sparite e attende ESATTAMENTE quelle, piu' (o meno)
 *    la riga della prova: la proprieta' provata resta la stessa, solo limitata
 *    alle righe della corsa. Le suite girano una alla volta nello script.
 */
import { execFile } from "node:child_process";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GARMIN_REGISTRATION_URL } from "./config";
import { casuale43 } from "./cripto";
import { DepositoSql, type EsecutoreRpc } from "./deposito";
import { bancoHostDichiarato, verificaIdentitaBancoHost } from "./ingestione/banco-pg-host";
import { DepositoIngestioneSql } from "./ingestione/deposito-ingestione";
import { daily } from "./ingestione/prova-ingestione";
import { GarminFinto, Orologio, collegaDiretto, configFinta } from "./prova-sintetica";
import { POLITICA_REVOCHE, revocaPerCancellazioneAccount, svuotaRevochePendenti, type DipendenzeRevoca } from "./revoche";
import type { ConfigCompleta } from "./servizio";
import { ErroreTrasporto, type RichiestaGarmin } from "./trasporto";

const CONTAINER = process.env.GARMIN01_PG_CONTAINER ?? "";
const BANCO_HOST = bancoHostDichiarato(process.env);
const ATTIVO = /^pg-garmin02-\d+$/.test(CONTAINER) || BANCO_HOST !== null;

function psqlGrezzo(sql: string[], ruolo: string): Promise<string> {
  const base = ["-At", "-q", "-X", "-v", "ON_ERROR_STOP=1"];
  const args = BANCO_HOST
    ? ["-h", BANCO_HOST.socket, "-p", BANCO_HOST.porta, "-U", "postgres", "-d", BANCO_HOST.db, ...base]
    : ["exec", "-i", CONTAINER, "psql", "-U", "postgres", ...base];
  if (ruolo !== "postgres") args.push("-c", `set role ${ruolo}`);
  for (const s of sql) args.push("-c", s);
  return new Promise((ok, ko) => {
    execFile(BANCO_HOST ? "psql" : "docker", args, { timeout: 30_000, maxBuffer: 4 * 1024 * 1024 }, (err, stdout, stderr) => {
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
  if ((k === "p_permessi" || k === "p_garmin_ids") && Array.isArray(v)) {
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

const dep = new DepositoSql(esecutore);
const ingestione = new DepositoIngestioneSql(esecutore);
const sql1 = (s: string) => psql([s], "postgres");
const num = async (s: string) => Number(await sql1(s));

let orologio: Orologio;
let garmin: GarminFinto;
let giu: boolean;
let sd: DipendenzeRevoca;

/** Marca della corsa: 8 cifre esadecimali, negli utenti e negli account Garmin finti di questa suite. */
const CORSA = crypto.randomBytes(4).toString("hex");
const PREFISSO_EMAIL = "revoche-";
const PREFISSO_GARMIN = "garmin-revoche-";

async function nuovoUtente(): Promise<string> {
  const id = crypto.randomUUID();
  await sql1(`insert into auth.users (id, aud, role, email) values ('${id}', 'authenticated', 'authenticated', '${PREFISSO_EMAIL}${CORSA}-${id}@esempio.invalid')`);
  await sql1(`insert into public.profiles (id) values ('${id}')`);
  return id;
}
const nuovoGarmin = () => `${PREFISSO_GARMIN}${CORSA}-${crypto.randomUUID()}`;

/**
 * Toglie le righe di questa suite: con `marca` solo quelle della corsa, senza tutte (corse precedenti,
 * anche interrotte). Gli utenti si cancellano come in produzione (cascata su profili, consensi e
 * connessioni); i log di audit dei loro passi del runbook prima, perche' restano con user_id nullo.
 */
async function pulisciSuite(marca?: string): Promise<void> {
  const email = `${PREFISSO_EMAIL}${marca ? `${marca}-` : ""}%@esempio.invalid`;
  const garmin = `${PREFISSO_GARMIN}${marca ? `${marca}-` : ""}%`;
  await psql([
    `delete from garmin_privato.revoche_pendenti where garmin_user_id like ${q(garmin)}`,
    `delete from public.audit_logs where user_id in (select id from auth.users where email like ${q(email)})`,
    `delete from auth.users where email like ${q(email)}`,
  ], "postgres");
}

/**
 * La cascata GDPR e' globale: cancella tutti gli utenti con la richiesta oltre le 24 ore, anche quelli
 * di altre suite o corse (il contratto del deposito segna cancellazioni del 27/10/2026). In UNA sessione:
 * si fotografano le connessioni con token degli ALTRI utenti, si esegue la cascata, si leggono la crescita
 * di persa_in_cascata e quante di quelle connessioni altrui sono sparite.
 */
async function cascataGdpr(u: string): Promise<{ crescita: number; perseAltrui: number }> {
  const contatore = "(select coalesce(sum(conteggio), 0) from garmin_privato.revoche_esiti where esito = 'persa_in_cascata')";
  const righe = (await psql([
    `create temp table altrui_con_token as select user_id from garmin_privato.connessioni where refresh_cifrato is not null and user_id <> '${u}'`,
    `create temp table perse_prima as select ${contatore} as n`,
    "select public.gdpr_process_deletions()",
    `select json_build_object('crescita', ${contatore} - (select n from perse_prima),
      'perseAltrui', (select count(*) from altrui_con_token a where not exists (select 1 from garmin_privato.connessioni c where c.user_id = a.user_id)))::text`,
  ], "postgres")).split("\n");
  return JSON.parse(righe[righe.length - 1]);
}

/**
 * garmin_revoche_scadute e' globale: oltre alla riga della prova puo' chiudere righe altrui. Si
 * fotografano le righe altrui, si chiama il deposito e si conta quante di quelle sono sparite.
 */
async function scaduteDelDeposito(ora: Date, g: string): Promise<{ chiuse: number; altruiSparite: number }> {
  const altrui = (await sql1(`select coalesce(string_agg(id::text, ','), '') from garmin_privato.revoche_pendenti where garmin_user_id <> ${q(g)}`))
    .split(",").filter(Boolean);
  const chiuse = await dep.revocheScadute(ora);
  const altruiSparite = altrui.length === 0 ? 0 : await num(`select count(*) from unnest(array[${altrui.map(q).join(",")}]::uuid[]) x(id)
    where not exists (select 1 from garmin_privato.revoche_pendenti p where p.id = x.id)`);
  return { chiuse, altruiSparite };
}

// La pulizia delle corse precedenti si fa una volta, prima della prima prova, in un beforeEach e non
// in un beforeAll: se il banco dichiarato non risponde, ogni prova risulta FALLITA (un beforeAll
// fallito le farebbe contare come saltate).
let pulizia: Promise<void> | null = null;
beforeEach(async () => {
  if (!ATTIVO) return;
  pulizia ??= pulisciSuite();
  await pulizia;
});
afterAll(async () => { if (ATTIVO && pulizia) await pulisciSuite(CORSA); });
const esito = (e: string) => num(`select coalesce(sum(conteggio), 0) from garmin_privato.revoche_esiti where esito = ${q(e)}`);
const righeDi = (g: string) => num(`select count(*) from garmin_privato.revoche_pendenti where garmin_user_id = ${q(g)}`);

beforeEach(() => {
  orologio = new Orologio(new Date("2026-11-27T10:00:00.000Z"));
  garmin = new GarminFinto();
  giu = false;
  sd = {
    config: configFinta() as ConfigCompleta, deposito: dep, ora: orologio.ora, casuale: casuale43,
    uuid: () => crypto.randomUUID(),
    trasporto: async (r: RichiestaGarmin) => {
      if (giu && r.url === GARMIN_REGISTRATION_URL) throw new ErroreTrasporto("timeout");
      return garmin.trasporto(r);
    },
  };
  for (const m of ["info", "log", "warn", "error"] as const) vi.spyOn(console, m).mockImplementation(() => {});
});
afterEach(() => { vi.restoreAllMocks(); });

describe.skipIf(!ATTIVO)("coda delle revoche: privilegi", () => {
  it("RLS attiva, nessuna policy, nessun privilegio ne' EXECUTE per anon/authenticated", async () => {
    const r = JSON.parse(await sql1(`select json_build_object(
      'rls', (select bool_and(c.relrowsecurity) from pg_class c join pg_namespace n on n.oid=c.relnamespace
              where n.nspname='garmin_privato' and c.relname in ('revoche_pendenti','revoche_esiti')),
      'tabelle', (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
              where n.nspname='garmin_privato' and c.relname in ('revoche_pendenti','revoche_esiti')),
      'policy', (select count(*) from pg_policies where schemaname='garmin_privato' and tablename like 'revoche%'),
      'tab_priv', (select count(*) from (values ('anon'),('authenticated')) r(n), pg_class c join pg_namespace s on s.oid=c.relnamespace
              where s.nspname='garmin_privato' and c.relname like 'revoche%'
                and has_table_privilege(r.n, c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')),
      'fun_priv', (select count(*) from (values ('anon'),('authenticated')) r(n), pg_proc p join pg_namespace s on s.oid=p.pronamespace
              where ((s.nspname='public' and p.proname like 'garmin\\_revoc%')
                     or (s.nspname='garmin_privato' and p.proname in ('ferma_alla_richiesta_di_cancellazione','conta_revoca_persa')))
                and has_function_privilege(r.n, p.oid, 'EXECUTE')),
      'fun_tot', (select count(*) from pg_proc p join pg_namespace s on s.oid=p.pronamespace
              where (s.nspname='public' and p.proname like 'garmin\\_revoc%')
                 or (s.nspname='garmin_privato' and p.proname in ('ferma_alla_richiesta_di_cancellazione','conta_revoca_persa'))),
      'colonne', (select json_agg(column_name order by column_name) from information_schema.columns
              where table_schema='garmin_privato' and table_name='revoche_pendenti'),
      'fk', (select count(*) from pg_constraint where conrelid='garmin_privato.revoche_pendenti'::regclass and contype='f'))::text`));
    // 28/11: +1 funzione (garmin_revoche_perse_da_segnalare).
    expect(r).toMatchObject({ rls: true, tabelle: 2, policy: 0, tab_priv: 0, fun_priv: 0, fun_tot: 11, fk: 0 });
    expect(r.colonne).toEqual([
      "access_cifrato", "access_durata_s", "access_scade_il", "chiave_id", "garmin_user_id", "id", "lease_id",
      "lease_scade_il", "prossimo_tentativo_il", "refresh_cifrato", "refresh_scade_il", "scade_il", "tentativi",
      "ultimo_esito", "versione_token",
    ]);
    for (const ruolo of ["anon", "authenticated"]) {
      await expect(psql(["select count(*) from garmin_privato.revoche_pendenti"], ruolo)).rejects.toThrow(/permission denied/);
      await expect(psql([`select public.garmin_revoche_stato(p_ora => now())`], ruolo)).rejects.toThrow(/permission denied/);
    }
  });
});

describe.skipIf(!ATTIVO)("richiesta di cancellazione dal sito: stop immediato nel database", () => {
  it("l'upsert di privacy_consents fatto da `authenticated` ferma subito la connessione: push scartato, niente rinnovo", async () => {
    const u = await nuovoUtente();
    const g = nuovoGarmin();
    await collegaDiretto(sd, garmin, u, g);
    expect((await dep.connLeggi(u, orologio.ora())).riga?.stato).toBe("attiva");
    await psql([`insert into public.privacy_consents (user_id, data_deletion_requested_at) values ('${u}', now())
      on conflict (user_id) do update set data_deletion_requested_at = excluded.data_deletion_requested_at`], "authenticated");
    const riga = (await dep.connLeggi(u, orologio.ora())).riga;
    expect(riga?.stato).toBe("scollegamento_incerto");
    expect(riga?.ultimoErrore).toBe("cancellazione_richiesta");
    const r = await ingestione.ricevi("dailies", crypto.randomBytes(32).toString("hex"), 10,
      [{ garminUserId: g, corpo: daily(g) }], {}, orologio.ora());
    expect(r.accodate).toBe(0);
    expect(r.scartate).toEqual({ utente_non_collegato: 1 });
    orologio.avanza(85 * 86_400);
    expect(await dep.rinnoviInScadenza(orologio.ora(), 14 * 86_400, 1000)).not.toContain(u);
  });

  it("senza connessione Garmin la richiesta si scrive come prima", async () => {
    const u = await nuovoUtente();
    await psql([`insert into public.privacy_consents (user_id, data_deletion_requested_at) values ('${u}', now())`], "authenticated");
    expect(await num(`select count(*) from public.privacy_consents where user_id='${u}' and data_deletion_requested_at is not null`)).toBe(1);
  });
});

describe.skipIf(!ATTIVO)("coda: passaggio, cascata a 24 ore, Garmin che torna", () => {
  it("Garmin giu': riga senza utente FitMesh, connessione chiusa; la cascata a 24 h non la tocca; Garmin torna e revoca", async () => {
    const u = await nuovoUtente();
    const g = nuovoGarmin();
    await collegaDiretto(sd, garmin, u, g);
    await sql1(`insert into public.privacy_consents (user_id, data_deletion_requested_at) values ('${u}', now() - interval '23 hours')`);
    giu = true;
    const r = await revocaPerCancellazioneAccount(sd, u);
    expect(r.revocaGarmin.stato).toBe("in_corso");
    expect(await righeDi(g)).toBe(1);
    const c = await sql1(`select stato || ',' || (access_cifrato is null)::text || ',' || (refresh_cifrato is null)::text
      from garmin_privato.connessioni where user_id='${u}'`);
    expect(c).toBe("chiusa,true,true");

    // Cascata: a 23 ore l'utente c'e' ancora, a 25 no; la riga resta. persa_in_cascata cresce SOLO delle
    // connessioni altrui con token sparite nella stessa cascata: quella della prova non e' contata.
    const a23 = await cascataGdpr(u);
    expect(await num(`select count(*) from auth.users where id='${u}'`)).toBe(1);
    expect(a23.crescita).toBe(a23.perseAltrui);
    await sql1(`update public.privacy_consents set data_deletion_requested_at = now() - interval '25 hours' where user_id='${u}'`);
    const a25 = await cascataGdpr(u);
    expect(await num(`select count(*) from auth.users where id='${u}'`)).toBe(0);
    expect(await num(`select count(*) from garmin_privato.connessioni where user_id='${u}'`)).toBe(0);
    expect(await righeDi(g)).toBe(1);
    expect(a25.crescita).toBe(a25.perseAltrui);

    // Garmin torna dopo la cancellazione dell'account.
    giu = false;
    const confermatePrima = await esito("confermata");
    orologio.avanza(3600);
    const conti = await svuotaRevochePendenti(sd);
    expect(conti.confermate).toBeGreaterThanOrEqual(1);
    expect(garmin.revocheRicevute).toBe(1);
    expect(await righeDi(g)).toBe(0);
    expect(await esito("confermata")).toBe(confermatePrima + 1);

    // Un push o una deregistrazione per quell'utente Garmin non crea nulla.
    const push = await ingestione.ricevi("dailies", crypto.randomBytes(32).toString("hex"), 10,
      [{ garminUserId: g, corpo: daily(g) }], {}, orologio.ora());
    expect(push.scartate).toEqual({ utente_non_collegato: 1 });
    const dereg = await ingestione.ricevi("deregistrations", crypto.randomBytes(32).toString("hex"), 10,
      [{ garminUserId: g, corpo: { userId: g } }], {}, orologio.ora());
    expect(dereg.accodate).toBe(0);
    expect(await dep.revocheDeregistrate([g], orologio.ora())).toBe(0);
    expect(await num(`select count(*) from garmin_privato.connessioni where garmin_user_id=${q(g)}`)).toBe(0);
    expect(await num(`select count(*) from garmin_privato.voci v where not exists (select 1 from auth.users a where a.id = v.user_id)`)).toBe(0);
  });

  it("revoca riuscita al primo tentativo: nessuna riga, esito contato", async () => {
    const u = await nuovoUtente();
    const g = nuovoGarmin();
    await collegaDiretto(sd, garmin, u, g);
    const prima = await esito("confermata");
    const r = await revocaPerCancellazioneAccount(sd, u);
    expect(r.revocaGarmin.stato).toBe("completata");
    expect(await righeDi(g)).toBe(0);
    expect(await esito("confermata")).toBe(prima + 1);
  });

  it("la deregistrazione di Garmin chiude la riga pendente", async () => {
    const u = await nuovoUtente();
    const g = nuovoGarmin();
    await collegaDiretto(sd, garmin, u, g);
    giu = true;
    await revocaPerCancellazioneAccount(sd, u);
    const prima = await esito("deregistrazione_ricevuta");
    expect(await dep.revocheDeregistrate([g, nuovoGarmin()], orologio.ora())).toBe(1);
    expect(await righeDi(g)).toBe(0);
    expect(await esito("deregistrazione_ricevuta")).toBe(prima + 1);
  });

  it("alla scadenza la riga si cancella ed e' contata come esaurita", async () => {
    const u = await nuovoUtente();
    const g = nuovoGarmin();
    await collegaDiretto(sd, garmin, u, g);
    giu = true;
    await revocaPerCancellazioneAccount(sd, u);
    const prima = await esito("esaurita");
    // A 6 giorni la riga della prova resta, e il deposito chiude solo righe altrui (di solito nessuna).
    orologio.avanza(6 * 86_400);
    const a6 = await scaduteDelDeposito(orologio.ora(), g);
    expect(await righeDi(g)).toBe(1);
    expect(a6.chiuse).toBe(a6.altruiSparite);
    // A 7 giorni scade: chiusa e contata, una in piu' delle altrui.
    orologio.avanza(86_400);
    const a7 = await scaduteDelDeposito(orologio.ora(), g);
    expect(await righeDi(g)).toBe(0);
    expect(a7.chiuse).toBe(a7.altruiSparite + 1);
    expect(await esito("esaurita")).toBe(prima + a6.chiuse + a7.chiuse);
  });

  it("due esecuzioni concorrenti: la stessa riga la prende una sola", async () => {
    const u = await nuovoUtente();
    const g = nuovoGarmin();
    await collegaDiretto(sd, garmin, u, g);
    giu = true;
    await revocaPerCancellazioneAccount(sd, u);
    const riga = await sql1(`select id from garmin_privato.revoche_pendenti where garmin_user_id=${q(g)}`);
    orologio.avanza(2 * 3600);
    const prese = await Promise.all([1, 2].map(() => dep.revocaPrendi(riga, crypto.randomUUID(), orologio.ora(), 60)));
    expect(prese.filter((p) => p !== null)).toHaveLength(1);
  });

  it("una riga con la lease viva non si riprende; scaduta la lease si'", async () => {
    const u = await nuovoUtente();
    const g = nuovoGarmin();
    await collegaDiretto(sd, garmin, u, g);
    giu = true;
    await revocaPerCancellazioneAccount(sd, u);
    const riga = await sql1(`select id from garmin_privato.revoche_pendenti where garmin_user_id=${q(g)}`);
    orologio.avanza(2 * 3600);
    expect(await dep.revocaPrendi(riga, crypto.randomUUID(), orologio.ora(), 60)).not.toBeNull();
    orologio.avanza(30);
    expect(await dep.revocaPrendi(riga, crypto.randomUUID(), orologio.ora(), 60)).toBeNull();
    orologio.avanza(31);
    expect(await dep.revocaPrendi(riga, crypto.randomUUID(), orologio.ora(), 60)).not.toBeNull();
  });

  it("lo stesso account Garmin collegato a un altro utente: la riga risulta superata", async () => {
    const [a, b] = [await nuovoUtente(), await nuovoUtente()];
    const g = nuovoGarmin();
    await collegaDiretto(sd, garmin, a, g);
    giu = true;
    await revocaPerCancellazioneAccount(sd, a);
    await sql1(`delete from auth.users where id='${a}'`);
    await collegaDiretto(sd, garmin, b, g);
    const riga = await sql1(`select id from garmin_privato.revoche_pendenti where garmin_user_id=${q(g)}`);
    orologio.avanza(2 * 3600);
    const p = await dep.revocaPrendi(riga, crypto.randomUUID(), orologio.ora(), 60);
    expect(p?.superata).toBe(true);
  });

  it("una connessione coi token cancellata in cascata senza passare dalla coda e' contata (persa_in_cascata)", async () => {
    const u = await nuovoUtente();
    await collegaDiretto(sd, garmin, u, nuovoGarmin());
    const prima = await esito("persa_in_cascata");
    await sql1(`delete from auth.users where id='${u}'`);
    expect(await esito("persa_in_cascata")).toBe(prima + 1);
  });

  it("28/11 (m4b): garmin_revoche_perse_da_segnalare restituisce le perse nuove una volta sola, anche a cavallo della mezzanotte", async () => {
    // Banco condiviso fra le prove: si azzera lo stato delle perse e delle segnalate.
    await sql1("delete from garmin_privato.revoche_esiti where esito in ('persa_in_cascata', 'persa_segnalata')");
    const ora = orologio.ora();
    expect(await dep.revochePerseDaSegnalare(ora)).toBe(0);
    const u = await nuovoUtente();
    await collegaDiretto(sd, garmin, u, nuovoGarmin());
    await sql1(`delete from auth.users where id='${u}'`);
    const oggi = (await sql1("select (now() at time zone 'UTC')::date::text"));
    expect(await dep.revochePerseDaSegnalare(new Date(`${oggi}T12:00:00.000Z`))).toBe(1);
    expect(await dep.revochePerseDaSegnalare(new Date(`${oggi}T13:00:00.000Z`))).toBe(0);
    // Il giorno dopo (mezzanotte passata): la persa di ieri non si ripete, una nuova di ieri si'.
    const domani = new Date(new Date(`${oggi}T00:07:00.000Z`).getTime() + 86_400_000);
    await sql1(`insert into garmin_privato.revoche_esiti (giorno, esito, conteggio) values ('${oggi}', 'persa_in_cascata', 1)
      on conflict (giorno, esito) do update set conteggio = garmin_privato.revoche_esiti.conteggio + 1`);
    expect(await dep.revochePerseDaSegnalare(domani)).toBe(1);
    expect(await dep.revochePerseDaSegnalare(domani)).toBe(0);
    // Lo stato non mostra il contatore interno delle segnalate.
    expect(Object.keys((await dep.revocheStato(domani)).esiti_30_giorni)).not.toContain("persa_segnalata");
    for (const ruolo of ["anon", "authenticated"]) {
      await expect(psql([`select public.garmin_revoche_perse_da_segnalare(p_ora => now())`], ruolo)).rejects.toThrow(/permission denied/);
    }
  });

  it("revoca_apri rifiuta una lease o una versione diverse e lascia la connessione com'era", async () => {
    const u = await nuovoUtente();
    await collegaDiretto(sd, garmin, u, nuovoGarmin());
    await dep.scollegaInizia(u, orologio.ora(), 60);
    const t = { accessCifrato: "v1.k1.a", refreshCifrato: "v1.k1.r", chiaveId: "k1", accessScadeIl: orologio.ora(),
      accessDurataS: 86_400, refreshScadeIl: orologio.ora() };
    expect(await dep.revocaApri(u, crypto.randomUUID(), 1, crypto.randomUUID(), t, orologio.ora(), orologio.ora())).toBe("superata");
    expect((await dep.connLeggi(u, orologio.ora())).riga?.stato).toBe("scollegamento_in_corso");
  });
});

/**
 * Revisione R2 (REVISIONE-GARMIN-SITO-TESTI-R2.md, punto 1, 27/11 notte): la
 * scadenza della riga parte dalla registrazione della richiesta. La funzione
 * SQL restituisce anche `data_deletion_requested_at`.
 */
describe.skipIf(!ATTIVO)("cancellazioni dal sito: l'ora della richiesta arriva dal database", () => {
  it("garmin_cancellazioni_da_revocare restituisce l'ora della richiesta; la riga scade 165 ore dopo la richiesta, non dopo il passaggio", async () => {
    const u = await nuovoUtente();
    const g = nuovoGarmin();
    await collegaDiretto(sd, garmin, u, g);
    const richiesta = new Date(orologio.ora().getTime() - 23 * 3600 * 1000);
    await sql1(`insert into public.privacy_consents (user_id, data_deletion_requested_at) values ('${u}', '${richiesta.toISOString()}')`);
    const voce = (await dep.cancellazioniDaRevocare(1000)).find((e) => e.userId === u);
    expect(voce?.richiestaIl.getTime()).toBe(richiesta.getTime());
    giu = true;
    const r = await revocaPerCancellazioneAccount(sd, u, undefined, true, voce!.richiestaIl);
    expect(r.revocaGarmin.stato).toBe("in_corso");
    const scade = new Date(await sql1(`select to_json(scade_il)#>>'{}' from garmin_privato.revoche_pendenti where garmin_user_id=${q(g)}`));
    expect(scade.getTime() - richiesta.getTime()).toBe(POLITICA_REVOCHE.durataMassimaS * 1000);
  });
});

/**
 * Revisione R2 (punto 3): il passo 3 del runbook delle cancellazioni via email
 * si esegue COSI' COM'E' SCRITTO (estratto dal file), nei tre casi: utente
 * senza riga in privacy_consents, riga con richiesta nulla, richiesta gia'
 * fatta dal sito. Un `on conflict (user_id) do nothing` lascerebbe la riga con
 * la richiesta nulla senza richiesta: la coda non la vedrebbe mai.
 */
describe.skipIf(!ATTIVO)("runbook email, passo 3 eseguito dal file", () => {
  const RUNBOOK = path.resolve(__dirname, "../../docs/runbooks/cancellazione-account-via-email.md");
  const passo3 = () => {
    const testo = readFileSync(RUNBOOK, "utf8");
    const inizio = testo.indexOf("3. **Segna la richiesta");
    const fine = testo.indexOf("4. **", inizio);
    expect(inizio).toBeGreaterThan(0);
    expect(fine).toBeGreaterThan(inizio);
    const m = /```sql\n([\s\S]*?)```/.exec(testo.slice(inizio, fine));
    expect(m).not.toBeNull();
    return m![1].replace(/^ {3}/gm, "");
  };
  const esegui = (u: string) => {
    const sql = passo3();
    expect(sql).toContain("'<user_id>'");
    return sql1(sql.replaceAll("'<user_id>'", `'${u}'`));
  };
  const richiestaDi = async (u: string) =>
    sql1(`select coalesce(to_json(data_deletion_requested_at)#>>'{}', 'nulla') from public.privacy_consents where user_id='${u}'`);
  const controlla = async (u: string, attesa: Date | null) => {
    const r = await richiestaDi(u);
    expect(r).not.toBe("nulla");
    if (attesa) expect(new Date(r).getTime()).toBe(attesa.getTime());
    const c = (await dep.connLeggi(u, orologio.ora())).riga;
    expect(c?.stato).toBe("scollegamento_incerto");
    expect(c?.ultimoErrore).toBe("cancellazione_richiesta");
    const voce = (await dep.cancellazioniDaRevocare(1000)).find((e) => e.userId === u);
    expect(voce).toBeDefined();
    if (attesa) expect(voce!.richiestaIl.getTime()).toBe(attesa.getTime());
    expect(await num(`select count(*) from public.audit_logs where user_id='${u}' and action='deletion_requested' and detail->>'method'='email'`)).toBe(1);
  };

  it("utente senza riga in privacy_consents: la richiesta si segna e la connessione si ferma", async () => {
    const u = await nuovoUtente();
    await collegaDiretto(sd, garmin, u, nuovoGarmin());
    await esegui(u);
    await controlla(u, null);
  });

  it("riga con la richiesta nulla: la richiesta si segna (do update, non do nothing)", async () => {
    const u = await nuovoUtente();
    await collegaDiretto(sd, garmin, u, nuovoGarmin());
    await sql1(`insert into public.privacy_consents (user_id) values ('${u}')`);
    expect(await richiestaDi(u)).toBe("nulla");
    await esegui(u);
    await controlla(u, null);
  });

  it("richiesta gia' fatta dal sito 3 ore prima: non si sposta (coalesce), la scadenza resta ancorata li'", async () => {
    const u = await nuovoUtente();
    await collegaDiretto(sd, garmin, u, nuovoGarmin());
    const prima = new Date(Date.now() - 3 * 3600 * 1000);
    prima.setMilliseconds(0);
    await sql1(`insert into public.privacy_consents (user_id, data_deletion_requested_at) values ('${u}', '${prima.toISOString()}')`);
    await esegui(u);
    await controlla(u, prima);
  });
});
