-- ============================================================================
-- ROLLBACK di supabase/migrations/20261127200000_garmin_revoche_pendenti.sql
--
-- NON e' una migration attiva. Si esegue a mano, DOPO aver riportato il
-- backend a una versione senza la coda delle revoche (e tolto il cron
-- /api/cron/garmin-revoche da vercel.json, poi Redeploy):
--
--   psql "$DB_URL" --single-transaction -v ON_ERROR_STOP=1 \
--     -f supabase/rollback/20261127200000_garmin_revoche_pendenti_rollback.sql
--
-- COSA RIMUOVE: i due trigger (privacy_consents, connessioni), le due funzioni
-- trigger, le 9 funzioni public.garmin_revoca_* / garmin_revoche_* e le
-- tabelle garmin_privato.revoche_pendenti e revoche_esiti.
-- ATTENZIONE: le righe ancora in revoche_pendenti sono revoche presso Garmin
-- non ancora fatte. Prima di eseguirlo: `select count(*) from
-- garmin_privato.revoche_pendenti` deve essere 0, oppure si accetta (e si
-- scrive) che quelle revoche non verranno piu' tentate.
-- Va eseguito PRIMA dei rollback di 20261127120000 e 20261027100000.
-- ============================================================================

\set ON_ERROR_STOP on

drop trigger if exists garmin_ferma_alla_richiesta_di_cancellazione on public.privacy_consents;
drop trigger if exists connessioni_conta_revoca_persa on garmin_privato.connessioni;
drop function if exists garmin_privato.ferma_alla_richiesta_di_cancellazione();
drop function if exists garmin_privato.conta_revoca_persa();
drop function if exists public.garmin_revoca_apri(uuid, uuid, integer, uuid, text, text, text, timestamptz, integer, timestamptz, timestamptz, timestamptz);
drop function if exists public.garmin_revoca_prendi(uuid, uuid, timestamptz, integer);
drop function if exists public.garmin_revoca_rinnovata(uuid, uuid, integer, text, text, text, timestamptz, integer, timestamptz, timestamptz);
drop function if exists public.garmin_revoca_chiudi(uuid, uuid, text, timestamptz);
drop function if exists public.garmin_revoca_rinvia(uuid, uuid, text, timestamptz, boolean, timestamptz);
drop function if exists public.garmin_revoche_scadute(timestamptz);
drop function if exists public.garmin_revoche_deregistrate(text[], timestamptz);
drop function if exists public.garmin_revoche_stato(timestamptz);
drop function if exists public.garmin_revoche_perse_da_segnalare(timestamptz);
drop table if exists garmin_privato.revoche_pendenti;
drop table if exists garmin_privato.revoche_esiti;
