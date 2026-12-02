-- =============================================================================
-- PROPOSTA 5a. SOLO PER REVISIONE: NON APPLICATA, NON APPLICARE SENZA UN GO
-- ESPLICITO DI MATTEO (HUMAN_ONLY). Preparata il 23/09/2026.
--
-- private._entitlements_by_creation_month(p_launch_date, p_card_revenue, p_as_of)
--
-- COSA CONTA
--   Righe di public.b2c_subscriptions (la proiezione degli entitlement, una
--   riga per utente) con billing_source <> 'founder_grant', per MESE UTC DI
--   CREATED_AT, cioe' il mese in cui e' nata la riga di proiezione. NON sono
--   vendite per mese d'acquisto: una riga nata come 'trial' e poi convertita
--   conserva il created_at della nascita (l'upsert del registro non lo
--   aggiorna), un Restore o una concessione manuale creano una riga senza una
--   vendita nuova. Per ogni mese e per ognuna delle 7 fasce della card
--   (le stesse chiavi di totals.revenue):
--     created    = righe nate nel mese, qualunque stato;
--     active_now = di quelle, le righe oggi con state = 'active' (lo stesso
--                  filtro della card: e' questa la serie che si riconcilia).
--   Fasce: lifetime_android / lifetime_ios / lifetime_other /
--          sub_android / sub_ios / sub_other / other_product.
--   android = google_play, ios = apple_iap, other = ogni altro billing_source
--   tranne founder_grant (oggi stripe e trial: la card li conta cosi', e
--   separarli sarebbe un cambio di definizione). other_product = prodotto
--   diverso da fitmesh_pro_lifetime e fitmesh_pro_sub, su qualunque
--   piattaforma: corrisponde a totals.revenue.other_active.
--
-- PERIODO, FUSO, COPERTURA
--   Un elemento per ogni mese da quello di p_launch_date a quello di p_as_of,
--   MESI VUOTI COMPRESI (zero legittimi: la tabella e' la fonte completa, un
--   mese senza righe ha davvero zero righe). Fuso UTC ESPLICITO: il mese si
--   calcola su `created_at at time zone 'UTC'` e la serie dei mesi su
--   timestamp senza fuso, quindi il risultato non dipende da `SET timezone`
--   (con un timestamptz, "+ 1 month" in una sessione Europe/Rome sposta il
--   confine di un'ora dopo il cambio d'ora: provato in 10_prove_5a.sql).
--   Il mese di p_as_of ha partial = true e covered_until = p_as_of.
--
-- COSA NON FA
--   - Non assegna MAI a un mese una riga fuori dal periodo (created_at prima
--     del mese di lancio o dopo p_as_of): la mette in outside_range e la
--     riconciliazione lo dichiara (matches = false), invece di nasconderla.
--   - Non ricava mesi da un totale cumulativo, non stima, non usa prezzi.
--   - Non e' un dato store: ne' stimato giornaliero, ne' report mensile
--     finale, ne' attivita' del conto, ne' bonifico.
--   - Non tocca public.get_dashboard_snapshot().
--
-- RICONCILIAZIONE (nel risultato)
--   p_card_revenue e' il blocco totals.revenue dello STESSO snapshot, passato
--   dal wrapper admin (stessa transazione, stesso now(), stesso snapshot
--   MVCC). Per ogni fascia: somma dei mesi di active_now contro la card.
--   matches = true solo se tutte e 7 coincidono; ogni fascia che non coincide
--   finisce in mismatched_keys. Card assente o incompleta: matches = false,
--   mai un "vero" per difetto.
--
-- SICUREZZA
--   Stessa forma di private._hourly_signups_summary(): LANGUAGE sql, un solo
--   SELECT, SECURITY DEFINER, search_path '', EXECUTE revocato a PUBLIC, anon,
--   authenticated e service_role. Nessuna colonna identificativa esce dalla
--   funzione: solo conteggi e timestamp aggregati.
--
-- COSTO
--   Legge una tabella di poche decine di righe. Uscita: ~400 byte per mese
--   (3065 byte a 5 mesi, 7913 a 17, 12761 a 29: sezione COSTO di
--   esiti/esito-sql-tutto.txt), una chiamata per refresh.
-- =============================================================================

create or replace function private._entitlements_by_creation_month(
  p_launch_date date,
  p_card_revenue jsonb,
  p_as_of timestamptz default now()
)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  with bounds as (
    select
      date_trunc('month', p_launch_date::timestamp) as first_month,
      date_trunc('month', p_as_of at time zone 'UTC') as current_month,
      p_as_of at time zone 'UTC' as as_of_utc
  ),
  months as (
    select gs::timestamp as month_start
    from bounds b,
         generate_series(b.first_month, b.current_month, interval '1 month') as gs
  ),
  fasce as (
    select k, ord from (values
      ('lifetime_android', 1), ('lifetime_ios', 2), ('lifetime_other', 3),
      ('sub_android', 4), ('sub_ios', 5), ('sub_other', 6),
      ('other_product', 7)
    ) as f(k, ord)
  ),
  src as (
    select
      date_trunc('month', s.created_at at time zone 'UTC') as month_start,
      case
        when s.external_product_id = 'fitmesh_pro_lifetime' then 'lifetime_'
          || case s.billing_source when 'google_play' then 'android' when 'apple_iap' then 'ios' else 'other' end
        when s.external_product_id = 'fitmesh_pro_sub' then 'sub_'
          || case s.billing_source when 'google_play' then 'android' when 'apple_iap' then 'ios' else 'other' end
        else 'other_product'
      end as k,
      (s.state = 'active') as active_now,
      s.created_at
    from public.b2c_subscriptions s
    where s.billing_source <> 'founder_grant'
  ),
  classified as (
    select src.*,
      (src.month_start >= b.first_month
        and src.month_start <= b.current_month
        and src.created_at <= p_as_of) as in_period
    from src, bounds b
  ),
  cell as (
    select m.month_start, f.k, f.ord,
      count(c.created_at) as created,
      count(c.created_at) filter (where c.active_now) as active_now
    from months m
    cross join fasce f
    left join classified c
      on c.in_period and c.month_start = m.month_start and c.k = f.k
    group by m.month_start, f.k, f.ord
  ),
  month_last as (
    select m.month_start, max(c.created_at) as last_created_at
    from months m
    left join classified c on c.in_period and c.month_start = m.month_start
    group by m.month_start
  ),
  month_json as (
    select c.month_start,
      jsonb_build_object(
        'month', to_char(c.month_start, 'YYYY-MM'),
        'partial', c.month_start = (select b.current_month from bounds b),
        'covered_until', to_char(least(c.month_start + interval '1 month', (select b.as_of_utc from bounds b)), 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        'last_created_at', (select to_char(ml.last_created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') from month_last ml where ml.month_start = c.month_start),
        'created', jsonb_object_agg(c.k, c.created),
        'active_now', jsonb_object_agg(c.k, c.active_now)
      ) as j
    from cell c
    group by c.month_start
  ),
  per_fascia as (
    select f.k, f.ord,
      (select count(*) from classified c where c.in_period and c.k = f.k and c.active_now) as months_active_now,
      (select count(*) from classified c where not c.in_period and c.k = f.k) as outside_created,
      (select count(*) from classified c where not c.in_period and c.k = f.k and c.active_now) as outside_active_now,
      p_card_revenue -> (case when f.k = 'other_product' then 'other_active' else f.k end) as card_value
    from fasce f
  ),
  recon as (
    select
      jsonb_object_agg(pf.k, pf.months_active_now) as months_active_now,
      jsonb_object_agg(pf.k, pf.card_value) as card,
      jsonb_object_agg(pf.k, pf.outside_created) as outside_created,
      jsonb_object_agg(pf.k, pf.outside_active_now) as outside_active_now,
      coalesce(
        jsonb_agg(pf.k order by pf.ord)
          filter (where pf.card_value is distinct from to_jsonb(pf.months_active_now)),
        '[]'::jsonb
      ) as mismatched_keys
    from per_fascia pf
  )
  select jsonb_build_object(
    'timezone', 'UTC',
    'month_basis', 'b2c_subscriptions.created_at',
    'as_of', to_char(p_as_of at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    'first_month', (select to_char(b.first_month, 'YYYY-MM') from bounds b),
    'last_month', (select to_char(b.current_month, 'YYYY-MM') from bounds b),
    'months', coalesce((select jsonb_agg(mj.j order by mj.month_start) from month_json mj), '[]'::jsonb),
    'last_created_at', (select to_char(max(c.created_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') from classified c where c.in_period),
    'outside_range', jsonb_build_object(
      'created', r.outside_created,
      'active_now', r.outside_active_now
    ),
    'reconciliation', jsonb_build_object(
      'card_source', 'totals.revenue',
      'card', r.card,
      'months_active_now', r.months_active_now,
      'mismatched_keys', r.mismatched_keys,
      'matches', jsonb_array_length(r.mismatched_keys) = 0
    )
  )
  from recon r;
$function$;

comment on function private._entitlements_by_creation_month(date, jsonb, timestamptz) is
  'PROPOSTA 5a (review only). Righe b2c_subscriptions non founder per mese UTC '
  'di created_at (nascita della riga, NON mese d''acquisto), 7 fasce come '
  'totals.revenue, mesi vuoti compresi, riconciliazione con la card dello '
  'stesso snapshot. Chiamata solo da public.get_dashboard_snapshot_admin().';

revoke execute on function private._entitlements_by_creation_month(date, jsonb, timestamptz)
  from public, anon, authenticated, service_role;

-- Postcondizione: una funzione nuova che non verifica la propria forma e'
-- una dichiarazione, non una migration.
do $$
declare
  v_sd boolean; v_lang text; v_cfg text[]; v_acl aclitem[]; v_item aclitem;
begin
  select p.prosecdef, l.lanname, p.proconfig, p.proacl
    into v_sd, v_lang, v_cfg, v_acl
  from pg_proc p join pg_language l on l.oid = p.prolang
  where p.oid = 'private._entitlements_by_creation_month(date, jsonb, timestamptz)'::regprocedure;
  if v_sd is not true then raise exception '5a: deve essere SECURITY DEFINER'; end if;
  if v_lang <> 'sql' then raise exception '5a: deve essere LANGUAGE sql, trovato %', v_lang; end if;
  if v_cfg is distinct from array['search_path=""'] then raise exception '5a: search_path atteso '''', trovato %', v_cfg; end if;
  if v_acl is not null then
    foreach v_item in array v_acl loop
      if v_item::text like 'anon=%' or v_item::text like 'authenticated=%'
         or v_item::text like 'service_role=%' or v_item::text like '=%' then
        raise exception '5a: EXECUTE residuo inatteso: %', v_item;
      end if;
    end loop;
  end if;
end;
$$;
