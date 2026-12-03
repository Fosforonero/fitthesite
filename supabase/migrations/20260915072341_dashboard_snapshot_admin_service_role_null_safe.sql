-- REVIEW ONLY — DO NOT APPLY.
-- Preparata il 15/09/2026, in attesa di approvazione esplicita di Matteo.
-- Non eseguita su fitmesh (xcdyhkuyxukaifhhtadr). Vedi LEGGIMI.md.
--
-- Contesto: refresh_dashboard.py (service-role key, nessuna sessione
-- utente) chiama oggi public.get_dashboard_snapshot direttamente e
-- fallisce con 403/42501 "permission denied for table users", perché
-- quella funzione è SECURITY INVOKER e service_role non ha SELECT su
-- auth.users (solo postgres ce l'ha, verificato via
-- information_schema.role_table_grants — nessuna riga letta da
-- auth.users in questa indagine). Per decisione esplicita di Matteo
-- (direzione B): get_dashboard_snapshot RESTA SECURITY INVOKER, nessun
-- GRANT nuovo su auth.users. Si estende invece questo wrapper, già
-- SECURITY DEFINER e già usato dal tasto "Aggiorna dati" del browser.
--
-- Due correzioni rispetto alla versione attuale:
--
-- 1. Aggiunge auth.role() = 'service_role' come secondo modo di essere
--    autorizzati, accanto a is_admin() — stesso identico pattern già
--    in produzione da ieri su get_billing_reconciliation_admin.
--
-- 2. CORREGGE un difetto di logica a tre valori booleani, riprodotto e
--    verificato in ambiente locale isolato (non questo progetto) prima
--    di scrivere questa riga: `if not (is_admin() or auth.role() =
--    'service_role') then` — se auth.role() e' NULL (nessun contesto
--    request.jwt.claims impostato affatto, non solo un ruolo anonimo)
--    l'espressione OR vale NULL, `not NULL` vale NULL, e in PL/pgSQL
--    `if NULL then` non esegue il ramo — la funzione NON solleva
--    l'eccezione e restituisce comunque lo snapshot. Verificato che
--    questo stesso pattern, già in produzione su
--    get_billing_reconciliation_admin (migration 20260914205212), ha
--    ESATTAMENTE questo difetto oggi: si veda la migration gemella
--    20260915090100 per la stessa correzione su quella funzione.
--    Fix: calcolare il booleano in una variabile e confrontarlo con
--    `IS NOT TRUE`, che tratta sia FALSE sia NULL come "non
--    autorizzato" — mai current_user (dentro SECURITY DEFINER
--    identifica il proprietario della funzione, non il chiamante):
--    auth.role()/auth.uid() restano il solo metodo supportato per
--    leggere il ruolo autenticato, letti da request.jwt.claims via
--    current_setting, non toccati da chi possiede la funzione.
--
-- Contratto e campi restituiti INVARIATI: stesso oggetto di
-- get_dashboard_snapshot(launch_date) con 'reconciliation' unito sopra
-- — nessun campo perso, nessuna chiave rinominata. Verificato rileggendo
-- la definizione attuale via pg_get_functiondef() prima di scrivere
-- questo diff, non ricostruita a memoria.
--
-- search_path: 'public','auth', invariato — verificato inoltre che ogni
-- riferimento nel corpo (public.is_admin(), public.get_dashboard_snapshot(),
-- private._billing_reconciliation_summary()) è già schema-qualificato,
-- quindi il search_path non è mai risolto per nome nudo: la sola
-- dicitura "search_path già fissato" non era una prova sufficiente da
-- sola, verificata a parte anche per is_admin() (SET search_path TO '',
-- riferimenti già qualificati) e _billing_reconciliation_summary()
-- (idem). auth.role()/auth.uid() non hanno search_path proprio ma non
-- referenziano alcun oggetto di schema, solo funzioni built-in
-- (current_setting, coalesce, nullif): nessun rischio di dirottamento.
--
-- EXECUTE: un CREATE OR REPLACE su una funzione ESISTENTE non tocca i
-- grant (legati all'OID della funzione, che non cambia) — verificato
-- l'ACL attuale prima di scrivere questo file:
--   {postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}
-- nessun anon, nessun PUBLIC nudo (la migration 20260901121244 lo aveva
-- già revocato da anon). Questa migration non lo cambia: verificare
-- comunque l'ACL effettivo DOPO l'applicazione, non assumerlo (vedi
-- prove-locali nello stesso file di test).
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
    'reconciliation', private._billing_reconciliation_summary()
  );
end;
$function$;
