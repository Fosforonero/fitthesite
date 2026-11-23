-- ============================================================================
-- ROLLBACK di supabase/migrations/20261027100000_garmin_collegamento_diretto.sql
--
-- NON e' una migration attiva. Si esegue a mano, DOPO il rollback di
-- 20261027180000_garmin_ingestione (che dipende da questa) e DOPO aver spento
-- il backend (GARMIN_DIRECT_ENABLED diverso da "true", poi Redeploy):
--
--   psql "$DB_URL" --single-transaction -v ON_ERROR_STOP=1 \
--     -f supabase/rollback/20261027100000_garmin_collegamento_diretto_rollback.sql
--
-- COSA RIMUOVE
--   tutte le funzioni public.garmin_* (tx, conn, token, rinnovo, permessi,
--   scollega, cancellazioni_da_revocare), le tabelle garmin_privato.transazioni
--   e garmin_privato.connessioni e lo schema garmin_privato.
--
-- QUELLO CHE SI PERDE E NON TORNA
--   i token cifrati sono l'UNICA copia con cui il backend puo' deregistrare
--   un utente presso Garmin (DELETE user/registration). Eliminarli con
--   connessioni ancora aperte lascia quegli utenti registrati presso Garmin
--   senza modo di revocarli da qui. Il guard RIFIUTA se esiste anche una sola
--   connessione con token. Scollegare prima (DELETE /api/v1/garmin/connection
--   a flag acceso), poi, solo se accettato per iscritto,
--   -v garmin_rollback_force=1.
-- ============================================================================

\set ON_ERROR_STOP on

\if :{?garmin_rollback_force}
\else
\set garmin_rollback_force 0
\endif

select set_config('garmin.rollback_force', :'garmin_rollback_force', false);

do $$
declare
  v_con_token bigint := 0;
  v_force boolean := (coalesce(current_setting('garmin.rollback_force', true), '') = '1');
begin
  if to_regclass('garmin_privato.voci') is not null then
    raise exception 'rollback rifiutato: eseguire prima 20261027180000_garmin_ingestione_rollback.sql';
  end if;
  if to_regclass('garmin_privato.connessioni') is not null then
    execute 'select count(*) from garmin_privato.connessioni where access_cifrato is not null or refresh_cifrato is not null'
      into v_con_token;
  end if;
  if v_con_token > 0 and not v_force then
    raise exception
      'rollback rifiutato: % connessioni Garmin custodiscono ancora token. Scollegarle prima o rieseguire con -v garmin_rollback_force=1.',
      v_con_token;
  end if;
  if v_con_token > 0 then
    raise warning 'rollback forzato: % connessioni Garmin con token stanno per essere eliminate.', v_con_token;
  end if;
end;
$$;

do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
      from pg_catalog.pg_proc p
      join pg_catalog.pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname like 'garmin\_%'
  loop
    execute pg_catalog.format('drop function %s', f);
  end loop;
end
$$;

drop table if exists garmin_privato.transazioni;
drop table if exists garmin_privato.connessioni;
drop schema if exists garmin_privato;
