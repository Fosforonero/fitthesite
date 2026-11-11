-- ============================================================================
-- ROLLBACK di supabase/migrations/20261110130000_polar_connessioni.sql
--
-- NON e' una migration attiva. Va eseguita a mano, consapevolmente, contro il
-- database che si vuole riportare indietro:
--
--   psql "$DB_URL" -f supabase/rollback/20261110130000_polar_connessioni_rollback.sql
--
-- COSA RIMUOVE
--   trigger polar_connessioni_accoda_revoca e funzione private.polar_accoda_revoca()
--   public.polar_revoche_pendenti (tabella, indice, commento)
--   public.polar_transazioni   (tabella, indici, vincoli, commento)
--   public.polar_connessioni   (tabella, indici, vincoli, commento)
--   Lo schema `private` RESTA: esisteva prima (founder) e altri oggetti lo usano.
--
-- COSA NON TOCCA
--   auth.users e ogni altra tabella: la migration diretta non le ha alterate.
--   Le variabili d'ambiente e il deploy: il rollback del database va fatto
--   DOPO aver spento il backend (POLAR_DIRECT_ENABLED diverso da "true", poi
--   Redeploy), altrimenti le route accese troverebbero le tabelle sparite e
--   risponderebbero 500 `errore_interno` (chiuso, ma rumoroso).
--
-- QUELLO CHE SI PERDE E NON TORNA
--   I token cifrati sono l'UNICA copia con cui il backend puo' deregistrare
--   un utente presso Polar (DELETE /v3/users/{id}, che revoca il token). La
--   licenza AccessLink (sez. 3.3, letta il 10/11/2026) chiede di revocare il
--   token e cancellarlo quando il rapporto finisce. Eliminare le tabelle con
--   connessioni ancora aperte lascia quegli utenti registrati presso Polar
--   senza piu' modo di revocarli da qui. Lo stesso vale per le voci di
--   public.polar_revoche_pendenti (account gia' cancellati, revoca presso
--   Polar non ancora fatta). Per questo il guard sotto RIFIUTA di procedere se
--   esiste anche una sola riga con un token cifrato o una revoca pendente.
--
-- SE IL GUARD BLOCCA E SI VUOLE PROCEDERE COMUNQUE
--   1. far scollegare quelle connessioni (DELETE /api/v1/polar/connection a
--      flag acceso) oppure accettare per iscritto che restino registrate;
--   2. solo dopo, rieseguire questo file con:
--        psql "$DB_URL" -v polar_rollback_force=1 -f <questo file>
--      (senza la variabile il guard resta attivo: e' voluto)
-- ============================================================================

\set ON_ERROR_STOP on

\if :{?polar_rollback_force}
\else
\set polar_rollback_force 0
\endif

-- L'interpolazione avviene fuori da qualunque blocco $$ (dove psql non
-- sostituisce nulla): il valore viaggia come GUC di sessione.
select set_config('polar.rollback_force', :'polar_rollback_force', false);

do $$
declare
  v_aperte bigint := 0;
  v_pendenti bigint := 0;
  -- Senza la GUC (blocco eseguito fuori da psql) il valore e' NULL: coalesce,
  -- altrimenti `not NULL` e' NULL e il guard si aprirebbe (revisione R8).
  v_force boolean := (coalesce(current_setting('polar.rollback_force', true), '') = '1');
begin
  if to_regclass('public.polar_connessioni') is not null then
    execute 'select count(*) from public.polar_connessioni where token_cifrato is not null'
      into v_aperte;
  end if;
  if to_regclass('public.polar_revoche_pendenti') is not null then
    execute 'select count(*) from public.polar_revoche_pendenti' into v_pendenti;
  end if;
  v_aperte := v_aperte + v_pendenti;

  if v_aperte > 0 and not v_force then
    raise exception
      'rollback rifiutato: % token Polar cifrati sono ancora custoditi (connessioni aperte o revoche pendenti). Eliminarli impedisce di deregistrare quegli utenti presso Polar. Scollegare prima (vedi testata), poi rieseguire con -v polar_rollback_force=1.',
      v_aperte;
  end if;

  if v_aperte > 0 then
    raise warning 'rollback forzato: % token Polar cifrati stanno per essere eliminati.', v_aperte;
  end if;
end;
$$;

-- polar_transazioni prima: nessuna delle due referenzia l'altra, ma l'ordine
-- inverso rispetto alla creazione e' quello che si rilegge senza pensarci.
drop trigger if exists polar_connessioni_accoda_revoca on public.polar_connessioni;
drop function if exists private.polar_accoda_revoca();
drop table if exists public.polar_revoche_pendenti;
drop table if exists public.polar_transazioni;
drop table if exists public.polar_connessioni;

-- Postcondizione: nessun oggetto con quei nomi resta nel catalogo.
do $$
begin
  if to_regclass('public.polar_transazioni') is not null
     or to_regclass('public.polar_connessioni') is not null
     or to_regclass('public.polar_connessioni_account_attivo') is not null
     or to_regclass('public.polar_transazioni_utente_stato') is not null
     or to_regclass('public.polar_transazioni_una_aperta') is not null
     or to_regclass('public.polar_revoche_pendenti') is not null
     or to_regprocedure('private.polar_accoda_revoca()') is not null then
    raise exception 'rollback incompleto: oggetti polar_* ancora presenti in public.';
  end if;
end;
$$;
