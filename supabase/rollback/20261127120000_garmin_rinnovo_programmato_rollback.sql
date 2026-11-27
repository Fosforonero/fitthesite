-- ============================================================================
-- ROLLBACK di supabase/migrations/20261127120000_garmin_rinnovo_programmato.sql
--
-- NON e' una migration attiva. Si esegue a mano, DOPO aver riportato il
-- backend a una versione che non chiama garmin_rinnovi_in_scadenza (o con
-- GARMIN_DIRECT_ENABLED diverso da "true", poi Redeploy: a flag spento il cron
-- garmin-cancellazioni non la chiama):
--
--   psql "$DB_URL" --single-transaction -v ON_ERROR_STOP=1 \
--     -f supabase/rollback/20261127120000_garmin_rinnovo_programmato_rollback.sql
--
-- COSA RIMUOVE: la funzione public.garmin_rinnovi_in_scadenza e l'indice
-- parziale garmin_privato.connessioni_attive_per_scadenza_refresh.
-- COSA NON TOCCA: tabelle, token, connessioni (nessun dato si perde).
-- Va eseguito PRIMA del rollback di 20261027100000 (ordine inverso).
-- ============================================================================

\set ON_ERROR_STOP on

drop function if exists public.garmin_rinnovi_in_scadenza(timestamptz, integer, integer);
drop index if exists garmin_privato.connessioni_attive_per_scadenza_refresh;
