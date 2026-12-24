-- ============================================================================
-- L'ABBONAMENTO APPLE DI SEI MESI (`fitmesh_pro_sub`)
-- ============================================================================
-- Tre cose, e servono tutte e tre.
--
-- 1. LA SCADENZA TOGLIE IL PRO DA SOLA, PER APPLE.
--    Provato eseguendo il 24/12/2026: con `state = 'active'` e `active_until`
--    passato, `private.entitlement_core` rispondeva ancora hasFullAccess=true.
--    Se una notifica di Apple non arrivasse, il Pro resterebbe per sempre.
--
--    SOLO per Apple, ed e' una scelta: i rinnovi di Google Play non arrivano al
--    server (niente RTDN), quindi li' la stessa regola toglierebbe il Pro a chi
--    ha pagato il rinnovo e non ha ancora riaperto l'app. E' il motivo per cui
--    la regola generale fu esclusa ad agosto (F6). Per Apple i rinnovi arrivano
--    con le notifiche V2 e l'app ripresenta la transazione.
--
-- 2. DOVE STANNO I FATTI DI APPLE: `private.billing_apple_abbonamenti`.
--    Il registro ordina le evidenze per data di firma. Per un abbonamento non
--    basta: un periodo vecchio rifirmato oggi accorcerebbe la scadenza, e il
--    rimborso di un periodo passato toglierebbe quello in corso. Qui si tiene
--    l'ultima evidenza valida per catena, con la transazione a cui si
--    riferisce. Ci sta anche cio' che riguarda un acquisto che nessun account
--    ha ancora rivendicato: non si inventa un proprietario e non si perde il
--    fatto. Nessun JWS, nessun token, nessun riferimento a persone.
--
-- 3. UNA PORTA SOLA: `public.record_apple_subscription_evidence`.
--    Fonde l'evidenza, ne deriva lo stato e DELEGA alle due funzioni esistenti
--    (`claim_store_purchase`, `record_store_purchase_revocation`), che non
--    cambiano: proprieta', cancello Sandbox e proiezione restano le loro.
--
-- Rollback: supabase/rollback/20261224200000_billing_abbonamento_apple_rollback.sql
-- ============================================================================

-- ── 1. La scadenza vincola l'abbonamento Apple ──────────────────────────────
do $core$
declare
  v_def text;
  v_ancora constant text := 'and b.state in (''active'', ''grace'')';
  v_nuovo  constant text := 'and b.state in (''active'', ''grace'')
       and (b.billing_source <> ''apple_iap'' or b.active_until > v_now)';
  v_impronta text;
begin
  select pg_catalog.pg_get_functiondef('private.entitlement_core(uuid)'::regprocedure) into v_def;
  v_impronta := md5(regexp_replace(regexp_replace(lower(v_def), '--[^\n]*', '', 'g'), '\s+', '', 'g'));
  if v_impronta <> 'ffa65db9c73f902b37f52ba19b353ef8' then
    raise exception 'entitlement_core: impronta % inattesa. Il corpo vivo non e'' quello su cui questa modifica e'' stata provata: fermarsi e confrontare.', v_impronta;
  end if;
  if (length(v_def) - length(replace(v_def, v_ancora, ''))) / length(v_ancora) <> 2 then
    raise exception 'entitlement_core: l''ancora non compare esattamente due volte';
  end if;
  execute replace(v_def, v_ancora, v_nuovo);
end
$core$;

-- ── 2. I fatti ──────────────────────────────────────────────────────────────
create table private.billing_apple_abbonamenti (
  ownership_key     text primary key
    check (length(ownership_key) between 1 and 64 and ownership_key !~ '\s'),
  -- La transazione che da' il periodo in corso.
  transaction_id    text not null,
  purchase_at       timestamptz not null,
  expires_at        timestamptz not null,
  revoked_at        timestamptz,
  tx_signed_at      timestamptz not null,
  -- signedRenewalInfo: ha una firma e una data sue. Tutto null = mai ricevuto.
  auto_renewing     boolean,
  grace_until       timestamptz,
  renewal_signed_at timestamptz,
  updated_at        timestamptz not null default now(),
  check ((auto_renewing is null) = (renewal_signed_at is null))
);
comment on table private.billing_apple_abbonamenti is
  'Ultima evidenza firmata da Apple per ogni catena di abbonamento (originalTransactionId), anche se nessun account l''ha ancora rivendicata. Non dice di chi e'': quello sta in billing_purchase_claims. Non contiene JWS, token o riferimenti a persone.';
alter table private.billing_apple_abbonamenti enable row level security;
revoke all on table private.billing_apple_abbonamenti from public, anon, authenticated, service_role;

-- ── 3. La porta ─────────────────────────────────────────────────────────────
create function public.record_apple_subscription_evidence(
  p_ownership_key     text,
  p_environment       text,
  p_transaction_id    text,
  p_purchase_at       timestamptz,
  p_expires_at        timestamptz,
  p_tx_signed_at      timestamptz,
  p_revoked_at        timestamptz default null,
  p_auto_renewing     boolean     default null,
  p_grace_until       timestamptz default null,
  p_renewal_signed_at timestamptz default null,
  -- Chi rivendica. Null = notifica o revoca: si agisce solo sul proprietario
  -- gia' iscritto, e se non c'e' non se ne inventa uno.
  p_owner_user_id     uuid        default null,
  p_app_account_token uuid        default null
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_now      timestamptz := pg_catalog.clock_timestamp();
  v_owner    uuid := p_owner_user_id;
  v_claim    record;
  v_reg      record;
  v_f        private.billing_apple_abbonamenti;
  v_auto     boolean;
  v_state    text;
  v_until    timestamptz;
  v_firma    timestamptz;
  v_evento   timestamptz;
  v_esito    jsonb;
  v_revoca   jsonb;
begin
  if p_environment is null or p_environment not in ('production', 'sandbox')
     or p_ownership_key is null
     or (p_environment = 'sandbox') <> (p_ownership_key like 'sandbox:%') then
    raise exception 'record_apple_subscription_evidence: chiave e ambiente non combaciano' using errcode = '22023';
  end if;
  if p_transaction_id is null or p_purchase_at is null or p_expires_at is null or p_tx_signed_at is null
     or (p_auto_renewing is null) <> (p_renewal_signed_at is null) then
    raise exception 'record_apple_subscription_evidence: evidenza incompleta' using errcode = '22004';
  end if;
  if greatest(p_tx_signed_at, p_renewal_signed_at) > v_now + interval '24 hours' then
    raise exception 'record_apple_subscription_evidence: firma nel futuro' using errcode = '22023';
  end if;

  if v_owner is null then
    select c.owner_user_id into v_owner from private.billing_purchase_claims c
     where c.billing_source = 'apple_iap' and c.ownership_key = p_ownership_key;
  end if;

  -- ORDINE UNICO DEI LOCK, lo stesso di claim_store_purchase: utente,
  -- proiezione, advisory utente, advisory chiave.
  if v_owner is not null then
    perform 1 from auth.users u where u.id = v_owner for key share;
    perform 1 from public.b2c_subscriptions t where t.user_id = v_owner for update;
    perform pg_catalog.pg_advisory_xact_lock(1, pg_catalog.hashtext(v_owner::text));
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('billing-purchase-claim:apple_iap:' || p_ownership_key));

  select c.owner_user_id, c.anonymized_at into v_claim from private.billing_purchase_claims c
   where c.billing_source = 'apple_iap' and c.ownership_key = p_ownership_key;

  if p_owner_user_id is null then
    -- Il proprietario e' comparso o cambiato mentre si aspettava il lock: i
    -- lock presi non sono i suoi. Niente e' stato scritto, chi chiama riprova.
    if v_claim.owner_user_id is not null and v_claim.owner_user_id is distinct from v_owner then
      return pg_catalog.jsonb_build_object('outcome', 'claim_in_flight');
    end if;
    v_owner := v_claim.owner_user_id;
    -- Sandbox gratuita per chiunque: senza un revisore che l'abbia rivendicata
    -- non lascia traccia.
    if p_environment = 'sandbox' and v_claim.owner_user_id is null then
      return pg_catalog.jsonb_build_object('outcome', 'sandbox_ignorata');
    end if;
  elsif v_claim.owner_user_id is not null and v_claim.owner_user_id <> p_owner_user_id then
    return pg_catalog.jsonb_build_object('outcome', 'owned_by_other_user', 'ownerDeleted', false);
  end if;

  -- ── Fusione ───────────────────────────────────────────────────────────────
  select * into v_f from private.billing_apple_abbonamenti f where f.ownership_key = p_ownership_key;
  if v_f.ownership_key is null
     or (v_f.transaction_id = p_transaction_id
         -- Stesso periodo: vince la fotografia piu' recente. A pari istante
         -- vince la revoca, come nel resto del registro.
         and (p_tx_signed_at > v_f.tx_signed_at
              or (p_tx_signed_at = v_f.tx_signed_at and p_revoked_at is not null and v_f.revoked_at is null)))
     or (v_f.transaction_id <> p_transaction_id
         -- Periodo diverso: conta quale viene dopo, non quale e' stato firmato
         -- dopo. Dopo una revoca serve un acquisto successivo.
         and case when v_f.revoked_at is not null then p_purchase_at > v_f.purchase_at
                  else p_expires_at > v_f.expires_at end)
  then
    v_f.transaction_id := p_transaction_id;
    v_f.purchase_at    := p_purchase_at;
    v_f.expires_at     := p_expires_at;
    v_f.revoked_at     := p_revoked_at;
    v_f.tx_signed_at   := p_tx_signed_at;
  end if;
  if p_renewal_signed_at is not null
     and (v_f.renewal_signed_at is null or p_renewal_signed_at > v_f.renewal_signed_at) then
    v_f.auto_renewing     := p_auto_renewing;
    v_f.grace_until       := p_grace_until;
    v_f.renewal_signed_at := p_renewal_signed_at;
  end if;

  insert into private.billing_apple_abbonamenti as f (
    ownership_key, transaction_id, purchase_at, expires_at, revoked_at, tx_signed_at,
    auto_renewing, grace_until, renewal_signed_at
  ) values (
    p_ownership_key, v_f.transaction_id, v_f.purchase_at, v_f.expires_at, v_f.revoked_at, v_f.tx_signed_at,
    v_f.auto_renewing, v_f.grace_until, v_f.renewal_signed_at
  )
  on conflict (ownership_key) do update set
    transaction_id = excluded.transaction_id, purchase_at = excluded.purchase_at,
    expires_at = excluded.expires_at, revoked_at = excluded.revoked_at,
    tx_signed_at = excluded.tx_signed_at, auto_renewing = excluded.auto_renewing,
    grace_until = excluded.grace_until, renewal_signed_at = excluded.renewal_signed_at,
    updated_at = pg_catalog.now();

  -- ── Stato derivato ────────────────────────────────────────────────────────
  -- Il rinnovo dichiarato PRIMA di questo acquisto (disdetta, poi nuovo
  -- abbonamento) non lo descrive: vale come «non lo sappiamo». Cinque minuti di
  -- tolleranza, perche' Apple firma i due pezzi della stessa notifica a istanti
  -- vicini ma non uguali.
  if v_f.renewal_signed_at >= least(v_f.purchase_at, v_f.tx_signed_at) - interval '5 minutes' then
    v_auto := v_f.auto_renewing;
  end if;
  v_until := v_f.expires_at;
  if v_f.revoked_at is not null then
    v_state := 'revoked';
  elsif v_f.expires_at > v_now then
    -- `cancelled` = disdetto ma pagato: la proiezione lo tiene attivo.
    v_state := case when v_auto is false then 'cancelled' else 'active' end;
  elsif v_f.grace_until > v_now then
    v_state := 'grace';
    v_until := v_f.grace_until;
  else
    v_state := 'expired';
  end if;

  if v_owner is null then
    return pg_catalog.jsonb_build_object(
      'outcome', case when v_claim.anonymized_at is null then 'non_rivendicato' else 'owner_deleted' end,
      'catena', pg_catalog.jsonb_build_object('state', v_state, 'activeUntil', v_until));
  end if;

  -- ── Iscrizione nel registro ───────────────────────────────────────────────
  -- Il registro accetta solo evidenze piu' recenti. Qui l'ordine e' gia' stato
  -- deciso, quindi se lo stato derivato e' diverso da quello iscritto deve
  -- entrare: gli si da' l'istante subito successivo. Se e' uguale non cambia
  -- niente, ed e' l'idempotenza.
  v_firma := greatest(v_f.tx_signed_at, v_f.renewal_signed_at);
  v_evento := v_firma;
  select s.state, s.active_until, s.auto_renewing, s.store_event_at into v_reg
  from private.billing_purchase_states s
  where s.billing_source = 'apple_iap' and s.ownership_key = p_ownership_key;
  if found and (v_reg.state <> v_state
                or (v_state <> 'revoked'
                    and (v_reg.active_until <> v_until or v_reg.auto_renewing <> coalesce(v_auto, false)))) then
    v_evento := greatest(v_firma, v_reg.store_event_at + interval '1 microsecond');
  end if;

  if p_owner_user_id is not null or v_state <> 'revoked' then
    -- Un acquisto gia' rimborsato si rivendica lo stesso, da scaduto: se il
    -- rimborso viene annullato si sa a chi ridarlo. La revoca segue subito.
    v_esito := public.claim_store_purchase(
      'apple_iap', p_ownership_key, v_owner, 'fitmesh_pro_sub', 'subscription', p_environment,
      case when v_state = 'revoked' then 'expired' else v_state end,
      v_until, coalesce(v_auto, false), v_evento, 'apple_signed_date',
      case when p_environment = 'sandbox' then 'sandbox:' else '' end || p_transaction_id,
      p_app_account_token);
    if v_esito->>'outcome' not in ('claimed', 'already_owned_by_same_user', 'reclaimed_after_owner_deletion') then
      return v_esito;
    end if;
  end if;

  if v_state = 'revoked' then
    v_revoca := public.record_store_purchase_revocation(
      'apple_iap', p_ownership_key, 'fitmesh_pro_sub', 'subscription',
      v_evento, 'apple_signed_date', v_f.revoked_at);
    if v_revoca->>'outcome' <> 'revoked' then
      return pg_catalog.jsonb_build_object('outcome', 'persistence_failed', 'reason', 'revoca_non_iscritta');
    end if;
    v_esito := coalesce(v_esito, pg_catalog.jsonb_build_object('outcome', 'already_owned_by_same_user'))
               || pg_catalog.jsonb_build_object('entitlement', v_revoca->'entitlement');
  end if;

  return v_esito || pg_catalog.jsonb_build_object(
    'catena', pg_catalog.jsonb_build_object('state', v_state, 'activeUntil', v_until));
end;
$$;
comment on function public.record_apple_subscription_evidence(text, text, text, timestamptz, timestamptz, timestamptz, timestamptz, boolean, timestamptz, timestamptz, uuid, uuid) is
  'Unica porta per le evidenze firmate di fitmesh_pro_sub su Apple. Il chiamante deve averne gia'' verificato la firma. Con p_owner_user_id rivendica; senza, aggiorna il solo proprietario gia'' iscritto.';

-- Serve al rimborso ANNULLATO di un lifetime: la notifica non dice di chi e'.
create function public.apple_purchase_owner(p_ownership_key text)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $$
  select pg_catalog.to_jsonb(c.owner_user_id) from private.billing_purchase_claims c
   where c.billing_source = 'apple_iap' and c.ownership_key = p_ownership_key;
$$;

revoke all on function public.record_apple_subscription_evidence(text, text, text, timestamptz, timestamptz, timestamptz, timestamptz, boolean, timestamptz, timestamptz, uuid, uuid) from public, anon, authenticated;
grant execute on function public.record_apple_subscription_evidence(text, text, text, timestamptz, timestamptz, timestamptz, timestamptz, boolean, timestamptz, timestamptz, uuid, uuid) to service_role;
revoke all on function public.apple_purchase_owner(text) from public, anon, authenticated;
grant execute on function public.apple_purchase_owner(text) to service_role;
