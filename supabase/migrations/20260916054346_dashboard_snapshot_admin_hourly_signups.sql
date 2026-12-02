-- REVIEW ONLY — DO NOT APPLY.
-- Preparata il 15/09/2026, in attesa di approvazione esplicita di Matteo.
-- Non eseguita su fitmesh (xcdyhkuyxukaifhhtadr). Vedi LEGGIMI.md.
--
-- Contesto: il pannello "Iscrizioni orarie" della dashboard locale
-- (aggiunto lo stesso giorno) oggi è manuale — non lo aggiorna né il tasto
-- "Aggiorna dati" né refresh_dashboard.py, perché quel dato non fa parte
-- di quello che restituisce get_dashboard_snapshot_admin. Questa migration
-- lo aggiunge, per lo stesso motivo per cui "reconciliation" fu aggiunto
-- il 12/09: un solo giro di rete invece di uno separato, e coerenza fra
-- tasto e script (condividono la stessa RPC).
--
-- NON tocca in nessun modo il controllo di autorizzazione (v_authorized,
-- IS NOT TRUE) né get_dashboard_snapshot(): stesso identico rischio zero
-- della migration 20260912122735 che aggiunse "reconciliation" con lo
-- stesso pattern (funzione privata separata, unita al risultato con ||).
-- Definizione attuale del wrapper riletta fresca via pg_get_functiondef()
-- il 15/09/2026 prima di scrivere questo diff (non ricostruita a memoria):
--
--   create or replace function public.get_dashboard_snapshot_admin(launch_date date default '2026-05-13'::date)
--   returns jsonb
--   language plpgsql
--   stable security definer
--   set search_path to 'public', 'auth'
--   as $function$
--   declare
--     v_snapshot jsonb;
--     v_authorized boolean;
--   begin
--     v_authorized := public.is_admin() or (auth.role() = 'service_role');
--     if v_authorized is not true then
--       raise exception 'forbidden' using errcode = '42501';
--     end if;
--
--     v_snapshot := public.get_dashboard_snapshot(launch_date);
--
--     return v_snapshot || jsonb_build_object(
--       'reconciliation', private._billing_reconciliation_summary()
--     );
--   end;
--   $function$;
--
-- Questa migration aggiunge SOLO una seconda chiave al jsonb_build_object
-- già presente ('hourly_signups', accanto a 'reconciliation'): nessun
-- campo esistente rinominato o rimosso, contratto preservato.
--
-- private._hourly_signups_summary(): stessa forma di
-- private._billing_reconciliation_summary() (SECURITY DEFINER,
-- LANGUAGE sql, SET search_path TO '', un solo SELECT, nessun controllo
-- procedurale). Logica identica a quella già verificata a mano più volte
-- in questa stessa giornata via query dirette MCP (stesso risultato
-- prodotto, qui solo spostato lato server): ultime 48h zero-filled per
-- ora UTC, più la media per fascia oraria (0-23 UTC) sui 14 giorni interi
-- precedenti a oggi (oggi escluso, per non abbassare la media con un
-- giorno ancora parziale).
--
-- search_path/qualificazione: auth.users è l'unico oggetto non-pg_catalog
-- referenziato, già qualificato. now(), generate_series, date_trunc,
-- extract, count, jsonb_build_object, jsonb_agg, jsonb_build_array,
-- to_char, round sono tutti in pg_catalog, che resta implicitamente in
-- ricerca anche con search_path = '' (comportamento Postgres documentato,
-- non un'assunzione) — stessa base della funzione gemella.
--
-- ACL: trovato en passant (non era l'oggetto di questa verifica) che
-- private._billing_reconciliation_summary() ha oggi proacl NULL, cioè
-- l'ACL di default di Postgres (EXECUTE a PUBLIC) — non revocato quando
-- fu creata il 12/09. Non è una via di attacco reale: lo schema private
-- non è esposto da PostgREST e le uniche chiamanti sono i due wrapper
-- SECURITY DEFINER di proprietà di postgres, che essendo superuser non
-- sono comunque soggetti a controlli EXECUTE. Resta però un'incoerenza di
-- difesa in profondità rispetto alla convenzione già in uso per le
-- funzioni pubbliche di questo progetto (revoca esplicita da anon/
-- PUBLIC). Non corretta qui: fuori scope per questa migration, segnalata
-- a Matteo separatamente. La funzione nuova qui sotto NON ripete la
-- stessa svista: la revoca è esplicita.
--
-- EXECUTE sul wrapper: CREATE OR REPLACE su una funzione ESISTENTE non
-- tocca l'ACL (legata all'OID, verificato ancora una volta il 15/09/2026:
-- {postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres},
-- nessun anon, nessun PUBLIC nudo) — questa migration non lo cambia.
--
-- CORREZIONE 1 (prima review di Matteo, stesso giorno): hourly_counts non
-- aveva una clausola WHERE propria — contava ogni riga di auth.users
-- raggruppata per ora, su TUTTA la storia della tabella, affidandosi solo
-- al JOIN successivo con "hours" per scartare le ore fuori dalla finestra
-- delle 48h.
--
-- CORREZIONE 2 (seconda review di Matteo, stesso giorno, sostituisce
-- interamente il fix della correzione 1): il fix precedente aggiungeva sì
-- un WHERE, ma filtrava su `created_at AT TIME ZONE 'utc'` — un'espressione
-- calcolata sulla colonna, non sargable, quindi comunque non indicizzabile
-- (confermato con EXPLAIN, non assunto: piano "Seq Scan", costo 114.22
-- sulla tabella attuale). Riscritta per confrontare `created_at` (colonna
-- nuda, timestamptz) direttamente coi due limiti, anch'essi timestamptz
-- puri calcolati una sola volta in `bounds` — la conversione UTC resta
-- SOLO nel SELECT/GROUP BY per l'etichetta della fascia, mai nel WHERE.
-- Risultato verificato con EXPLAIN (FORMAT JSON), sola lettura, nessuna
-- riga letta: ora "Index Only Scan" su `idx_users_created_at_desc`
-- (indice esistente, verificato via pg_indexes, non creato da questa
-- migration), costo 4.81 — non più un Seq Scan sull'intera tabella.
-- Stessa finestra di 14 giorni per hod_counts, stesso principio.
--
-- CORREZIONE 3 (16/09/2026, review di Matteo, sostituisce il ragionamento
-- della correzione 2 su COME si calcolano i limiti in `bounds`, non tocca
-- il fatto che il WHERE resti su `created_at` nudo): la correzione 2
-- calcolava `date_trunc('hour', (select ts from now_ts))` senza fuso
-- esplicito, "corretta perché la sessione ha timezone = 'UTC'" — cioè
-- dipendeva da una CONFIGURAZIONE DI SESSIONE che oggi è vera ma non è
-- garantita: `date_trunc('hour', timestamptz)` senza terzo argomento
-- tronca nel fuso della sessione (`SHOW timezone`), non necessariamente
-- UTC. Con un fuso di sessione diverso da UTC (specialmente uno con
-- scarto non intero, es. 'Asia/Kolkata' UTC+5:30) i confini calcolati qui
-- si sarebbero spostati rispetto all'ora UTC intesa, disallineando la
-- finestra dalla serie di ore generata più sotto — un bug di correttezza,
-- non solo di prestazioni. Corretto usando la forma a 3 argomenti di
-- `date_trunc(campo, timestamptz, fuso)` (PostgreSQL 16+, fitmesh è su
-- 17.6 — verificato via get_project prima di scrivere questo diff, non
-- assunto), che tronca nel fuso ESPLICITO passato, ignorando del tutto
-- `SHOW timezone`. `hour_lower`/`hour_upper`/`day_lower`/`day_upper`
-- diventano così indipendenti dalla sessione per costruzione, non perché
-- "oggi capita che coincidano". La serie `hours` (sotto) è riscritta per
-- derivare DA QUESTI STESSI limiti (mai una seconda espressione
-- indipendente che potrebbe divergere), convertendoli con `AT TIME ZONE
-- 'utc'` in timestamp naive per restare dello stesso tipo di
-- `hourly_counts.hour_utc`/`hod_counts.hod` usato nell'etichetta — quella
-- conversione era già corretta prima (non dipende dalla sessione: il nome
-- di fuso è esplicito), il problema era solo a monte, nel calcolo dei
-- limiti stessi.
--
-- Verificato con lo stesso EXPLAIN (FORMAT JSON) di prima (nessuna
-- regressione: ancora Index Only Scan, costo 4.81) e con una prova
-- dedicata che chiama private._hourly_signups_summary() due volte nella
-- STESSA transazione con `SET LOCAL timezone` diverso ('UTC' e
-- 'Asia/Kolkata') e verifica che il JSON prodotto sia byte-identico nei
-- due casi (vedi 04_timezone_independence.sql) — non solo che il piano
-- di query sia lo stesso, che l'OUTPUT non cambi affatto.

create or replace function private._hourly_signups_summary()
returns jsonb
language sql
stable security definer
set search_path to ''
as $function$
  with now_ts as (
    select now() as ts
  ),
  bounds as (
    select
      date_trunc('hour', (select ts from now_ts), 'UTC') - interval '47 hours' as hour_lower,
      date_trunc('hour', (select ts from now_ts), 'UTC') + interval '1 hour' as hour_upper,
      date_trunc('day', (select ts from now_ts), 'UTC') - interval '14 days' as day_lower,
      date_trunc('day', (select ts from now_ts), 'UTC') as day_upper
  ),
  hours as (
    select generate_series(
      (select hour_lower from bounds) at time zone 'utc',
      (select hour_upper from bounds) at time zone 'utc' - interval '1 hour',
      interval '1 hour'
    ) as hour_utc
  ),
  hourly_counts as (
    select date_trunc('hour', created_at at time zone 'utc') as hour_utc, count(*) as n
    from auth.users, bounds
    where created_at >= bounds.hour_lower
      and created_at < bounds.hour_upper
    group by 1
  ),
  hourly as (
    select h.hour_utc, coalesce(c.n, 0) as signups
    from hours h
    left join hourly_counts c using (hour_utc)
  ),
  hod_range as (
    select generate_series(0, 23) as hod
  ),
  hod_counts as (
    select extract(hour from created_at at time zone 'utc')::int as hod, count(*) as cnt
    from auth.users, bounds
    where created_at >= bounds.day_lower
      and created_at < bounds.day_upper
    group by 1
  ),
  hod_avg as (
    select r.hod, round(coalesce(c.cnt, 0)::numeric / 14, 3) as avg_signups
    from hod_range r
    left join hod_counts c on c.hod = r.hod
  )
  select jsonb_build_object(
    'hourly', (select jsonb_agg(jsonb_build_array(to_char(hour_utc, 'YYYY-MM-DD"T"HH24:00:00"Z"'), signups) order by hour_utc) from hourly),
    'hour_avg_by_hod', (select jsonb_agg(avg_signups order by hod) from hod_avg),
    'generated_at', (select ts from now_ts)
  );
$function$;

-- CORREZIONE 4 (16/09/2026, "GO FINALE", review di Matteo): la revoca
-- copriva solo PUBLIC. Postgres concede EXECUTE a PUBLIC di default su
-- ogni funzione nuova, ma anon/authenticated/service_role potrebbero in
-- futuro ricevere un GRANT esplicito indipendente (default privilege di
-- progetto, o un GRANT manuale) che sopravviverebbe a una revoca sul solo
-- PUBLIC. Resa esplicita per tutti e quattro: nessuno dei tre ruoli reali
-- ne' PUBLIC deve avere EXECUTE diretto su questa funzione privata — solo
-- il wrapper SECURITY DEFINER, di proprieta' di postgres (superuser,
-- quindi non soggetto a controlli EXECUTE), la chiama. Verificato con
-- has_function_privilege per tutti e quattro (public, anon, authenticated,
-- service_role) nella sezione "2b" di test-hourly-15set/03_tests.sql.
revoke execute on function private._hourly_signups_summary()
  from public, anon, authenticated, service_role;

create or replace function public.get_dashboard_snapshot_admin(launch_date date default '2026-05-13'::date)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'auth'
as $function$
declare
  v_snapshot jsonb;
  v_authorized boolean;
begin
  v_authorized := public.is_admin() or (auth.role() = 'service_role');
  if v_authorized is not true then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  v_snapshot := public.get_dashboard_snapshot(launch_date);

  return v_snapshot || jsonb_build_object(
    'reconciliation', private._billing_reconciliation_summary(),
    'hourly_signups', private._hourly_signups_summary()
  );
end;
$function$;
