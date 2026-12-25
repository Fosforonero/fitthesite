-- ============================================================================
-- ROLLBACK di 20261224200000_billing_abbonamento_apple.sql
--
-- PRIMA il codice, POI questo file: con la rotta nuova e senza la RPC ogni
-- abbonamento Apple riceve un errore da ritentare.
--
-- COSA SI PERDE
-- -------------
-- * L'abbonamento Apple scaduto torna a valere finche' qualcuno non lo riscrive:
--   e' il comportamento di prima, dichiarato.
-- * I fatti in `private.billing_apple_abbonamenti` si cancellano solo se la
--   tabella e' vuota. Se ha righe il rollback si FERMA: alcune possono essere
--   l'unica copia di un rimborso che nessun account ha ancora rivendicato.
--   Esportarle, svuotare la tabella a mano, rieseguire.
-- Proprieta' e stati gia' iscritti nel registro restano dove sono.
-- ============================================================================
do $fatti$
declare v_righe bigint;
begin
  if to_regclass('private.billing_apple_abbonamenti') is not null then
    execute 'select count(*) from private.billing_apple_abbonamenti' into v_righe;
    if v_righe > 0 then
      raise exception 'ROLLBACK FERMATO: private.billing_apple_abbonamenti contiene % righe. Esportarle e svuotarla a mano, poi rieseguire.', v_righe
        using errcode = '55006';
    end if;
  end if;
end
$fatti$;

drop function if exists public.record_apple_subscription_evidence(text, text, text, timestamptz, timestamptz, timestamptz, timestamptz, boolean, timestamptz, timestamptz, uuid, uuid);
drop function if exists public.apple_purchase_owner(text);
drop table if exists private.billing_apple_abbonamenti;

do $core$
declare
  v_def text;
  v_impronta text;
begin
  select pg_catalog.pg_get_functiondef('private.entitlement_core(uuid)'::regprocedure) into v_def;
  v_def := replace(v_def, '
       and (b.billing_source <> ''apple_iap'' or b.active_until > v_now)', '');
  execute v_def;
  select md5(regexp_replace(regexp_replace(lower(pg_catalog.pg_get_functiondef('private.entitlement_core(uuid)'::regprocedure)), '--[^\n]*', '', 'g'), '\s+', '', 'g'))
    into v_impronta;
  if v_impronta <> 'ffa65db9c73f902b37f52ba19b353ef8' then
    raise exception 'ROLLBACK NON RIUSCITO: entitlement_core ha impronta %, attesa quella precedente.', v_impronta;
  end if;
end
$core$;
