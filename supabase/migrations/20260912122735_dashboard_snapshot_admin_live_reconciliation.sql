create or replace function public.get_dashboard_snapshot_admin(launch_date date default '2026-05-13'::date)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'auth'
as $function$
declare
  v_snapshot jsonb;
  v_unlinked_count int;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  v_snapshot := public.get_dashboard_snapshot(launch_date);

  -- Vendite Apple lifetime verificate (JWS reale) ma non collegate a NESSUN
  -- account in questo momento: solo il pattern tombstone/riacquisizione
  -- (apple_iap legacy, senza appAccountToken) puo' produrre questo stato,
  -- per contratto della migration 20260902060000_billing_riacquisizione_tombstone.
  -- Fonte autoritativa: private.billing_riacquisizioni (tabella di audit
  -- dedicata), non un join inferito sulle claim grezze in
  -- private.billing_purchase_claims -- quella tabella puo' avere piu' righe
  -- per lo stesso entitlement Google Play gia' attivo, per riconferme
  -- periodiche del backend store (osservato 11/09/2026: nuova riga claim
  -- per un utente il cui acquisto lifetime era gia' attivo da agosto,
  -- nessuna vendita nuova reale). Un acquisto Apple CON appAccountToken di
  -- un account cancellato non entra qui: il contratto lo rifiuta prima
  -- della RPC, per decisione esplicita -- non e' un caso coperto da questo
  -- meccanismo. Aggiunto 12/09/2026 su richiesta di Matteo ("deve
  -- aggiornarsi tutto quando clicco aggiorna"): prima questo numero
  -- restava fermo a quanto scritto a mano nel file HTML anche dopo un
  -- refresh live.
  select count(*) into v_unlinked_count
  from private.billing_riacquisizioni
  where riacquisito_at is null;

  return v_snapshot || jsonb_build_object(
    'reconciliation', jsonb_build_object(
      'unlinked_verified_sales_count', v_unlinked_count,
      'checked_at', now()
    )
  );
end;
$function$;
