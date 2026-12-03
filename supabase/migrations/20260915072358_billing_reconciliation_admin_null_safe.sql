-- REVIEW ONLY — DO NOT APPLY.
-- Preparata il 15/09/2026, in attesa di approvazione esplicita di Matteo.
-- Non eseguita su fitmesh (xcdyhkuyxukaifhhtadr). Vedi LEGGIMI.md.
--
-- Trovata durante la verifica per il punto 3 della direzione B (wrapper
-- get_dashboard_snapshot_admin): questa funzione, creata IERI (migration
-- 20260914205212) e GIA' IN PRODUZIONE, usa lo stesso pattern
-- `if not (is_admin() or auth.role() = 'service_role') then` senza
-- IS NOT TRUE. Riprodotto e verificato in ambiente locale isolato: con
-- request.jwt.claims del tutto assente (non un ruolo anonimo, nessun
-- contesto proprio), la versione attuale NON solleva l'eccezione e
-- restituisce comunque il conteggio di riconciliazione — stesso difetto
-- di logica a tre valori della migration gemella 20260915090000, qui
-- già attivo e non solo teorico. Stesso fix: v_authorized IS NOT TRUE.
--
-- Trovato inoltre in questa stessa verifica (punto 4, EXECUTE effettivo):
-- l'ACL di questa funzione oggi è
--   {=X/postgres,postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres}
-- — nota il grantee vuoto prima del primo "=": PUBLIC ha EXECUTE, e anon
-- lo ha esplicitamente. Confronto con la funzione gemella
-- get_dashboard_snapshot_admin, la cui migration 20260901121244 revoca
-- esplicitamente da anon dopo la creazione (il progetto ha un default
-- privilege che concede EXECUTE ad anon su ogni nuova funzione in
-- public, per commento in quella stessa migration): la mia migration di
-- ieri non ha replicato quel passaggio. Il controllo interno
-- (is_admin() / service_role) resta la barriera reale — anon non ha
-- comunque una sessione autenticata — ma per coerenza con l'unico altro
-- precedente in questo file di migrazioni, questa migration chiude anche
-- il grant, non solo il codice.
create or replace function public.get_billing_reconciliation_admin()
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'auth'
as $function$
declare
  v_authorized boolean;
begin
  v_authorized := public.is_admin() or (auth.role() = 'service_role');
  if v_authorized is not true then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return private._billing_reconciliation_summary();
end;
$function$;

revoke execute on function public.get_billing_reconciliation_admin() from public, anon;
