-- Estrae il conteggio "verificate non collegate" in una funzione condivisa,
-- cosi' get_dashboard_snapshot_admin() (sessione admin via browser) e il
-- nuovo get_billing_reconciliation_admin() (service-role, per
-- refresh_dashboard.py) leggono la STESSA query, mai due copie che
-- potrebbero disallinearsi.
create or replace function private._billing_reconciliation_summary()
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select jsonb_build_object(
    'unlinked_verified_sales_count', (
      select count(*) from private.billing_riacquisizioni where riacquisito_at is null
    ),
    'checked_at', now()
  );
$function$;

create or replace function public.get_dashboard_snapshot_admin(launch_date date default '2026-05-13'::date)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'auth'
as $function$
declare
  v_snapshot jsonb;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  v_snapshot := public.get_dashboard_snapshot(launch_date);

  return v_snapshot || jsonb_build_object(
    'reconciliation', private._billing_reconciliation_summary()
  );
end;
$function$;

-- Bug trovato 14/09/2026: refresh_dashboard.py chiama get_dashboard_snapshot
-- (la base, non _admin) perche' con la sola service-role key non esiste una
-- sessione utente e is_admin() (che legge auth.uid()) rifiuterebbe la
-- chiamata a get_dashboard_snapshot_admin(). Il fallback dello script quando
-- 'reconciliation' manca scriveva silenziosamente unlinkedVerifiedSales:[]
-- (zero), anche se il vero conteggio non fosse zero -- lo zero scritto al
-- posto del "non letto". Fix: una funzione pubblica dedicata, accessibile
-- SOLO da un admin loggato O dalla service-role key (mai da anon/authenticated
-- generico) -- non si allarga is_admin() stesso, che e' condiviso con altri
-- path e un audit completo del suo uso altrove non e' stato fatto in
-- questo giro.
create or replace function public.get_billing_reconciliation_admin()
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'auth'
as $function$
begin
  if not (public.is_admin() or auth.role() = 'service_role') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return private._billing_reconciliation_summary();
end;
$function$;
