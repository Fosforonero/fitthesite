-- =============================================================================
-- PROPOSTA 5a, wrapper MINIMO. SOLO PER REVISIONE: NON APPLICATA, NON APPLICARE
-- SENZA UN GO ESPLICITO DI MATTEO (HUMAN_ONLY). Preparata il 23/09/2026.
--
-- Alternativa a 06_wrapper_admin.sql quando si approva SOLO la serie mensile
-- (01): aggiunge UNA chiave, `entitlements_by_creation_month`, e nient'altro.
--   - niente funnel_state, retention_signal, cohort_weekly_activity;
--   - niente `set timezone` sul wrapper (05/06 restano una decisione separata:
--     la funzione 01 calcola il mese in UTC in modo esplicito e non dipende
--     dal fuso della sessione, provato in 10_prove_5a.sql);
--   - proconfig, ACL e autorizzazione del wrapper identici a oggi.
--
-- Base: la definizione VIVA di public.get_dashboard_snapshot_admin(date)
-- (md5 del corpo 6a9e8f9c60d08e987d591fe5f88ee1c6, migration 20260916054346).
-- Va applicata DOPO 01. 06 e 06a sono ALTERNATIVE: mai entrambe.
--
-- PRECONTROLLO: se il corpo vivo del wrapper non e' quello atteso (per esempio
-- perche' nel frattempo e' stata applicata la proposta
-- 20260917192000_apple_billing_summary_review_only.sql, che ridefinisce lo
-- stesso wrapper) o se la funzione 01 non esiste, il file si ferma prima di
-- scrivere.
-- =============================================================================

do $$
declare
  v_md5 text;
begin
  select md5(p.prosrc) into v_md5
  from pg_proc p where p.oid = 'public.get_dashboard_snapshot_admin(date)'::regprocedure;
  if v_md5 is distinct from '6a9e8f9c60d08e987d591fe5f88ee1c6' then
    raise exception 'wrapper: il corpo vivo di get_dashboard_snapshot_admin non e'' quello atteso (md5 %). Stop: unire a mano con la definizione viva.', v_md5;
  end if;
  if to_regprocedure('private._entitlements_by_creation_month(date, jsonb, timestamptz)') is null then
    raise exception 'wrapper: manca private._entitlements_by_creation_month. Applicare prima 01.';
  end if;
end;
$$;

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
    'hourly_signups', private._hourly_signups_summary(),
    'entitlements_by_creation_month', private._entitlements_by_creation_month(launch_date, v_snapshot #> '{totals,revenue}')
  );
end;
$function$;

-- POSTCONDIZIONE: ACL e proconfig identici a prima (CREATE OR REPLACE non
-- tocca l'ACL, e qui non c'e' nessun SET nuovo): si verifica, non si assume.
do $$
declare
  v_acl text;
  v_cfg text[];
begin
  select p.proacl::text, p.proconfig into v_acl, v_cfg
  from pg_proc p where p.oid = 'public.get_dashboard_snapshot_admin(date)'::regprocedure;
  if v_acl is distinct from '{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}' then
    raise exception 'wrapper: ACL cambiata: %', v_acl;
  end if;
  if v_cfg is distinct from array['search_path=public, auth'] then
    raise exception 'wrapper: proconfig atteso {search_path=public, auth}, trovato %', v_cfg;
  end if;
end;
$$;
