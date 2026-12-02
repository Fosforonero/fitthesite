-- APPLICATA il 28/10/2026 17:29 UTC sul progetto fitmesh come versione 20261028172933 (copia di proposte-non-applicate/20261028170000_account_flow_admin.sql).
-- REVIEW ONLY, non applicata. Preparata il 28/10/2026.
-- Sta qui e non in migrations/ apposta (vedi LEGGIMI.md): in migrations/
-- verrebbe eseguita da un `db reset` / `db push`.
--
-- ============================================================================
-- COSA FA
-- ============================================================================
-- Aggiunge due funzioni di SOLA LETTURA per la dashboard (registrazioni lorde,
-- cancellazioni completate, saldo netto, con la qualita' della copertura):
--
--   public.get_account_flow_admin(p_from date default '2026-05-13') -> jsonb
--     Serie giornaliera (giorno di Roma, tutti i giorni da p_from a oggi) e
--     mensile. Per ogni giorno:
--       survivors      auth.users creati quel giorno e ancora presenti
--       deleted_known  righe del registro con user_created_at in quel giorno
--       gross_min      survivors + deleted_known (mai meno delle lorde vere)
--       gross          = gross_min SOLO se l'intero giorno e' coperto dal
--                      registro, altrimenti null (mai zero)
--       deletions      cancellazioni con deleted_at in quel giorno, esatte
--                      SOLO se l'intero giorno e' coperto, altrimenti null
--       deletions_min  righe del registro con deleted_at in quel giorno
--       quality        completo | parziale | non_disponibile
--     Il lordo e' DUREVOLE e idempotente: nessun contatore incrementale, e'
--     sempre ricalcolato da auth.users + registro. Quando un account viene
--     cancellato, il trigger lo sposta dai sopravvissuti al registro con la
--     stessa data di creazione: la registrazione non sparisce dal giorno storico.
--
--   public.get_account_flow_between_admin(p_from timestamptz, p_to timestamptz)
--     Controllo incrociato fra due osservazioni del totale account:
--       totale(p_from) + created - deleted = totale(p_to)
--     Vale solo se p_from non precede la copertura del registro; altrimenti
--     ritorna valid=false. Un eventuale scostamento NON va mai forzato: si mostra
--     come scostamento da spiegare. Chiave extra (non nel contratto base):
--     deleted_without_creation = righe del registro nella finestra senza
--     user_created_at, che non si possono contare fra i creati.
--
-- ============================================================================
-- COSA NON FA
-- ============================================================================
--   - nessuna tabella nuova, nessun trigger nuovo, nessuna scrittura
--   - non legge ne' restituisce UID, email, IP: solo conteggi aggregati
--   - non recupera le cancellazioni avvenute prima del registro (assenza di
--     copertura = null / non_disponibile, mai zero)
--   - non conta le installazioni: sono un dato degli store, distinto. Una
--     registrazione non prova un'installazione e una cancellazione non prova
--     una disinstallazione
--   - non tocca get_dashboard_snapshot_admin() ne' get_dashboard_snapshot()
--
-- ============================================================================
-- DIPENDENZE
-- ============================================================================
--   - 20261028150000_registro_cancellazioni_account.sql (GIA' APPLICATA in
--     produzione): private.account_deletions_log(deleted_at, user_created_at)
--     e trigger BEFORE DELETE su auth.users. Copertura dal 2026-10-28 15:00:38 UTC.
--   - public.is_admin() e auth.role() (gia' presenti: stessa guardia di
--     get_dashboard_snapshot_admin()).
--
-- Definizione di copertura: registry_started_at = min(deleted_at) del registro.
-- E' una stima prudente dell'inizio reale (il trigger e' attivo da prima della
-- prima cancellazione registrata): i giorni fra l'installazione del trigger e
-- la prima cancellazione risultano parziali/non_disponibili anche se in realta'
-- non c'erano cancellazioni. Meglio un dato in meno che uno zero non provato.
--
-- LIMITI NOTI DEL CONTROLLO INCROCIATO (da riportare nella dashboard)
--   - deleted_at del registro (default now()) e created_at sono l'istante di INIZIO
--     della transazione, non quello del commit. Una DELETE (o un signup) di lunga
--     durata a cavallo di p_from o di p_to puo' produrre uno scostamento di +-1 che
--     NON e' una perdita: la funzione lo mostra come scostamento da spiegare, mai
--     lo forza. Lo stesso vale per un account creato/cancellato mentre la funzione
--     legge (generated_at e' l'inizio della transazione, i conteggi sono dopo).
--   - finestra (p_from, p_to]: con p_from == registry_started_at la risposta e'
--     valid=true ma la riga con deleted_at == p_from (quella che definisce l'inizio)
--     e' ESCLUSA. Se il totale iniziale e' stato osservato prima di quella
--     cancellazione, lo scostamento sara' +1. p_from deve essere strettamente
--     successivo al primo evento del registro (comportamento bloccato dal test f2).
--   - righe del registro con user_created_at nullo contano nelle cancellazioni ma
--     non nelle lorde di nessun giorno: se esistono dopo l'avvio della copertura,
--     il 'gross' di quel giorno e' sottostimato pur dichiarato esatto. Il trigger
--     copia old.created_at, quindi in pratica succede solo se auth.users.created_at
--     e' nullo. La funzione between le espone come deleted_without_creation.
--   - il registro non ha UID: nessuna deduplica possibile, ogni riga e' una DELETE
--     (due righe identiche valgono 2: test j).
--
-- ============================================================================
-- PRIVILEGI
-- ============================================================================
-- Come get_dashboard_snapshot_admin(): SECURITY DEFINER con guardia interna
-- (public.is_admin() or auth.role() = 'service_role', altrimenti 42501
-- 'forbidden'). EXECUTE solo a service_role (decisione di Matteo, 28/10/2026:
-- la dashboard locale usa la chiave di servizio per il refresh); revocato a
-- PUBLIC, anon e authenticated (il default privilege del progetto concede
-- EXECUTE ad anon/authenticated sulle nuove funzioni di public: i REVOKE
-- nominali sono indispensabili).
-- Il registro resta illeggibile a anon/authenticated (nessun grant).
--
-- ============================================================================
-- PIANO DI APPLICAZIONE (solo con GO esplicito di Matteo)
-- ============================================================================
--   1. Verificare che private.account_deletions_log esista in produzione.
--   2. Salvare la definizione attuale: nessuna funzione omonima esiste, quindi
--      non c'e' nulla da conservare.
--   3. Applicare questo file come migration (nome 20261028170000_account_flow_admin).
--   4. Verifica post-applicazione, in sola lettura:
--        select p.proacl::text, p.proconfig
--        from pg_proc p
--        where p.oid in ('public.get_account_flow_admin(date)'::regprocedure,
--                        'public.get_account_flow_between_admin(timestamptz,timestamptz)'::regprocedure);
--      atteso proacl = {postgres=X/postgres,service_role=X/postgres}
--      e proconfig = {"search_path=\"\""}.
--
-- ROLLBACK (nessun dato da ripristinare, le funzioni non scrivono nulla):
--   drop function if exists public.get_account_flow_admin(date);
--   drop function if exists public.get_account_flow_between_admin(timestamptz, timestamptz);
-- ============================================================================

create or replace function public.get_account_flow_admin(p_from date default '2026-05-13'::date)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  v_tz        constant text := 'Europe/Rome';
  v_now       timestamptz := pg_catalog.now();
  v_today     date;
  v_start     timestamptz;
  v_present   bigint;
  v_days      jsonb;
  v_months    jsonb;
begin
  if (public.is_admin() or (auth.role() = 'service_role')) is not true then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_from is null or p_from < date '2020-01-01' then
    raise exception 'p_from non valido (null o precedente al 2020-01-01)' using errcode = '22023';
  end if;

  v_today := (v_now at time zone v_tz)::date;
  select min(l.deleted_at) into v_start from private.account_deletions_log l;
  select count(*) into v_present from auth.users;

  with giorni as (
    -- un record per giorno di Roma; t0/t1 sono gli istanti reali di inizio e
    -- fine giorno (23 o 25 ore nei giorni DST), mai offset costanti
    select g::date as day,
           (g at time zone v_tz) as t0,
           ((g + interval '1 day') at time zone v_tz) as t1
    from pg_catalog.generate_series(p_from::timestamp, v_today::timestamp, interval '1 day') as s(g)
  ),
  sopravvissuti as (
    select (u.created_at at time zone v_tz)::date as day, count(*) as n
    from auth.users u
    where u.created_at is not null
    group by 1
  ),
  reg_creati as (
    select (l.user_created_at at time zone v_tz)::date as day, count(*) as n
    from private.account_deletions_log l
    where l.user_created_at is not null
    group by 1
  ),
  reg_cancellati as (
    select (l.deleted_at at time zone v_tz)::date as day, count(*) as n
    from private.account_deletions_log l
    group by 1
  ),
  calcolo as (
    select
      g.day,
      g.t0,
      coalesce(s.n, 0) as survivors,
      coalesce(rc.n, 0) as deleted_known,
      coalesce(rd.n, 0) as deletions_min,
      -- copertura: giorno intero a o dopo l'inizio del registro
      (v_start is not null and g.t0 >= v_start) as coperto,
      case
        when v_start is null then 'non_disponibile'
        when g.t1 <= v_start then 'non_disponibile'
        when g.t0 < v_start then 'parziale'
        when g.t1 > v_now then 'parziale'
        else 'completo'
      end as quality
    from giorni g
    left join sopravvissuti s on s.day = g.day
    left join reg_creati rc on rc.day = g.day
    left join reg_cancellati rd on rd.day = g.day
  ),
  giorni_out as (
    select
      c.day,
      c.survivors,
      c.deleted_known,
      (c.survivors + c.deleted_known) as gross_min,
      case when c.coperto then (c.survivors + c.deleted_known) end as gross,
      case when c.coperto then c.deletions_min end as deletions,
      c.deletions_min,
      c.quality
    from calcolo c
  ),
  mesi_out as (
    select
      to_char(d.day, 'YYYY-MM') as month,
      sum(d.gross_min) as gross_min,
      sum(d.deletions_min) as deletions_min,
      -- un mese e' completo solo se TUTTI i suoi giorni sono completi e la
      -- serie lo contiene per intero (p_from non a meta' mese)
      case
        when bool_and(d.quality = 'non_disponibile') then 'non_disponibile'
        when bool_and(d.quality = 'completo')
             and min(d.day) = date_trunc('month', min(d.day))::date then 'completo'
        else 'parziale'
      end as quality,
      sum(d.gross) as gross_sum,
      sum(d.deletions) as deletions_sum
    from giorni_out d
    group by 1
  )
  select
    (select jsonb_agg(jsonb_build_object(
        'day', to_char(d.day, 'YYYY-MM-DD'),
        'survivors', d.survivors,
        'deleted_known', d.deleted_known,
        'gross_min', d.gross_min,
        'gross', d.gross,
        'deletions', d.deletions,
        'deletions_min', d.deletions_min,
        'quality', d.quality) order by d.day) from giorni_out d),
    (select jsonb_agg(jsonb_build_object(
        'month', m.month,
        'gross_min', m.gross_min,
        'gross', case when m.quality = 'completo' then m.gross_sum end,
        'deletions', case when m.quality = 'completo' then m.deletions_sum end,
        'deletions_min', m.deletions_min,
        'quality', m.quality) order by m.month) from mesi_out m)
  into v_days, v_months;

  return jsonb_build_object(
    'timezone', v_tz,
    'generated_at', to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    'registry_started_at', case when v_start is null then null
                                else to_char(v_start at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') end,
    'present_total', v_present,
    'days', coalesce(v_days, '[]'::jsonb),
    'months', coalesce(v_months, '[]'::jsonb),
    'reconciliation_anchor', null
  );
end;
$function$;

create or replace function public.get_account_flow_between_admin(p_from timestamptz, p_to timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  v_start    timestamptz;
  v_created  bigint;
  v_deleted  bigint;
  v_unassigned bigint;
  v_start_iso text;
begin
  if (public.is_admin() or (auth.role() = 'service_role')) is not true then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_from > p_to then
    raise exception 'finestra non valida (null o p_from > p_to)' using errcode = '22023';
  end if;

  select min(l.deleted_at) into v_start from private.account_deletions_log l;
  v_start_iso := case when v_start is null then null
                      else to_char(v_start at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') end;

  if v_start is null or p_from < v_start then
    return jsonb_build_object(
      'valid', false,
      'reason', 'copertura_registro_insufficiente',
      'registry_started_at', v_start_iso);
  end if;

  -- creati nella finestra: ancora presenti + gia' cancellati (registro)
  select
    (select count(*) from auth.users u where u.created_at > p_from and u.created_at <= p_to)
    + (select count(*) from private.account_deletions_log l
       where l.user_created_at > p_from and l.user_created_at <= p_to)
  into v_created;

  select count(*) into v_deleted
  from private.account_deletions_log l
  where l.deleted_at > p_from and l.deleted_at <= p_to;

  select count(*) into v_unassigned
  from private.account_deletions_log l
  where l.user_created_at is null and l.deleted_at > p_from and l.deleted_at <= p_to;

  return jsonb_build_object(
    'valid', true,
    'created', v_created,
    'deleted', v_deleted,
    'deleted_without_creation', v_unassigned,
    'registry_started_at', v_start_iso);
end;
$function$;

revoke all on function public.get_account_flow_admin(date) from public;
revoke all on function public.get_account_flow_admin(date) from anon;
revoke all on function public.get_account_flow_admin(date) from authenticated;
grant execute on function public.get_account_flow_admin(date) to service_role;

revoke all on function public.get_account_flow_between_admin(timestamptz, timestamptz) from public;
revoke all on function public.get_account_flow_between_admin(timestamptz, timestamptz) from anon;
revoke all on function public.get_account_flow_between_admin(timestamptz, timestamptz) from authenticated;
grant execute on function public.get_account_flow_between_admin(timestamptz, timestamptz) to service_role;
