-- ============================================================================
-- ROLLBACK di supabase/migrations/20261027180000_garmin_ingestione.sql
--
-- NON e' una migration attiva. Si esegue a mano, DOPO aver spento il backend
-- (GARMIN_DIRECT_ENABLED diverso da "true", poi Redeploy) e DOPO aver tolto i
-- cron Garmin da vercel.json:
--
--   psql "$DB_URL" --single-transaction -v ON_ERROR_STOP=1 \
--     -f supabase/rollback/20261027180000_garmin_ingestione_rollback.sql
--
-- COSA RIMUOVE
--   le funzioni public.garmin_ing_ricevi/prendi/fallisci/applica/pulisci e
--   public.garmin_dati_leggi; il trigger connessioni_revoca_dati_alla_chiusura
--   e la sua funzione; le tabelle garmin_privato.versioni_alternative,
--   riepiloghi, voci, ricevute; la colonna connessioni.dati_revocati_fino_al.
--
-- COSA NON TOCCA
--   lo schema garmin_privato, le tabelle transazioni e connessioni (con i
--   token): appartengono a 20261027100000, che ha il suo rollback.
--
-- QUELLO CHE SI PERDE
--   i riepiloghi Garmin gia' ingeriti (dati salute) e le voci in coda. Il
--   guard RIFIUTA se esiste anche una sola voce non ancora elaborata (dati
--   ricevuti con ACK a Garmin, che Garmin non rispedira'): forzare con
--   -v garmin_rollback_force=1 solo dopo averlo accettato per iscritto.
-- ============================================================================

\set ON_ERROR_STOP on

\if :{?garmin_rollback_force}
\else
\set garmin_rollback_force 0
\endif

select set_config('garmin.rollback_force', :'garmin_rollback_force', false);

do $$
declare
  v_in_coda bigint := 0;
  v_force boolean := (coalesce(current_setting('garmin.rollback_force', true), '') = '1');
begin
  if to_regclass('garmin_privato.voci') is not null then
    execute 'select count(*) from garmin_privato.voci where stato in (''in_coda'', ''in_elaborazione'')' into v_in_coda;
  end if;
  if v_in_coda > 0 and not v_force then
    raise exception
      'rollback rifiutato: % voci Garmin ricevute e non ancora elaborate. Far girare il worker o rieseguire con -v garmin_rollback_force=1.',
      v_in_coda;
  end if;
end;
$$;

drop function if exists public.garmin_dati_leggi(uuid, date, date);
do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
      from pg_catalog.pg_proc p
      join pg_catalog.pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and (p.proname like 'garmin\_ing\_%' or p.proname = 'garmin_dati_leggi')
  loop
    execute pg_catalog.format('drop function %s', f);
  end loop;
end
$$;

drop trigger if exists connessioni_revoca_dati_alla_chiusura on garmin_privato.connessioni;
drop function if exists garmin_privato.revoca_dati_alla_chiusura();

drop table if exists garmin_privato.versioni_alternative;
drop table if exists garmin_privato.riepiloghi;
drop table if exists garmin_privato.voci;
drop table if exists garmin_privato.ricevute;

alter table garmin_privato.connessioni drop column if exists dati_revocati_fino_al;
