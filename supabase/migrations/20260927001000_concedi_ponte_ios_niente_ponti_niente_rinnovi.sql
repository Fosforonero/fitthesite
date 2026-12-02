-- ============================================================================
-- B1 — IL PONTE iOS NON CONCEDE PIU' E NON SI RINNOVA PIU'
--
-- VERSIONE PROVVISORIA. 20260927001000 e' un segnaposto: la versione vera
-- sara' quella registrata se e quando Matteo autorizzera' l'applicazione.
-- NON applicata in produzione.
--
-- Decisione di Matteo, 29/09/2026 (D2, proposta A del dossier): chiudere B1
-- PRIMA di aprire dashboard web o Mesh. Niente nuovi ponti iOS, niente
-- rinnovi automatici; gli otto grant esistenti restano validi fino alla
-- propria scadenza (05-09/03/2027).
--
-- ── IL DIFETTO ─────────────────────────────────────────────────────────────
--
-- public.concedi_ponte_ios(uuid) (20260817204554) concede 6 mesi di Pro a ogni
-- utente iOS senza diritto che abbia almeno una riga fitness_metrics con
-- source = 'healthkit', e RINNOVA il ponte a ogni scadenza, senza limite:
-- l'unica uscita e' per utente (chi paga supera la prima guardia). Non c'e'
-- un'uscita globale.
--
-- La premessa che lo giustificava, «si toglie quando esiste un percorso che
-- scrive apple_iap», e' caduta: il percorso Apple scrive apple_iap dal
-- 31/08/2026. Gli otto ponti esistenti sono tutti successivi (05-09/09) e
-- nessuno coincide con una riga apple_iap (intersezione misurata: 0).
-- Misurato in produzione il 26/09 (sola lettura): 64 utenti iOS con prova
-- scaduta e nessun diritto sono esposti a un nuovo ponte oggi; 0 hanno
-- inviato dopo la prova. Dossier:
-- .claude/stato-lavoro/192/billing-due-difetti-26set.md, sezione B1.
--
-- ── LA CORREZIONE ──────────────────────────────────────────────────────────
--
-- La funzione ritorna false e NON scrive niente. Nessuna guardia, nessuna
-- lettura, nessuna eccezione possibile. Invariati: firma (uuid) -> boolean,
-- linguaggio plpgsql, SECURITY DEFINER, search_path vuoto, proprietario,
-- volatilita' e privilegi (nessun EXECUTE a PUBLIC, anon, authenticated).
--
-- La rotta di sync NON cambia e NON va toccata da questa migration:
-- app/api/v1/sync/route.ts fase `cessione_ios` chiama la funzione, riceve
-- false e prosegue col 403 `entitlement_required`, come per ogni utente senza
-- diritto. Togliere la chiamata dalla rotta e' un deploy e un GO separato.
--
-- ── COSA NON FA ────────────────────────────────────────────────────────────
--
-- Non tocca nessuna riga: ne' user_roles ne' b2c_subscriptions. Le otto
-- righe con nota cessione-ios% restano com'erano (expires_at, granted_at,
-- note) e continuano a dare hasFullAccess (timed_pro_role) fino a
-- expires_at. Un ponte esistente GIA' SCADUTO non viene rinnovato: dopo la
-- migration nessuno dei percorsi che oggi lo rinnovano esiste piu'. Nessuna
-- revoca: la scadenza naturale non si chiama revoca (decisione D1).
--
-- ── ORDINE DI RILASCIO CON B2 ──────────────────────────────────────────────
--
-- B2 (20260927000000, entitlement_core: una riga di abbonamento scaduta non
-- concede) usa questa funzione come prima guardia del ponte: senza B1, chi ha
-- una riga di abbonamento scaduta e dati healthkit passa da «accesso true,
-- ponte false» a «accesso false, ponte true». Quindi B1 PRIMA di B2, o
-- insieme. Questa migration non dipende da B2.
--
-- ── FORMA ──────────────────────────────────────────────────────────────────
--
-- Un solo blocco DO: precondizione esatta, modifica, postcondizione. Nessun
-- begin/commit nudo (tests/integrazione-190/21-nessuna-transazione-nelle-
-- migration.sh). Precondizione: l'impronta md5(pg_get_functiondef) del corpo
-- deve essere quella del corpo vivo (20260817204554) o quella gia' corretta;
-- qualunque altra impronta e' un rifiuto. La postcondizione confronta
-- impronta, attributi e concessioni, e pretende che nessun ruolo diverso da
-- service_role e dal proprietario possa eseguire la funzione.
--
-- L'impronta viva NON e' stata letta in produzione (i numeri del dossier
-- bastavano e le letture di produzione sono fuori mandato): e' quella del
-- corpo che la catena delle migration ricostruisce sul banco usa-e-getta
-- (PostgreSQL 17). Se il corpo di produzione differisce, la precondizione
-- rifiuta senza toccare niente: e' il suo compito. Prima di applicare, va
-- confrontata con md5(pg_get_functiondef('public.concedi_ponte_ios(uuid)'::regprocedure)).
--
-- Idempotente: con l'impronta nuova non cambia niente e ripete la
-- postcondizione.
--
-- Rollback: supabase/rollback/20260927001000_concedi_ponte_ios_niente_ponti_niente_rinnovi_rollback.sql
--           (ripristina il corpo esatto, verificato per impronta; non modifica
--           la rotta e non ricrea i ponti: riapre la concessione).
-- Prova:    supabase/tests/reset-pg17/18-test-concedi-ponte-ios-chiuso.sql
--           supabase/tests/reset-pg17/b1-ponte-ios/esegui-banco.sh
--
-- Nota di catena: la migration 20260926162955 (muro workouts UPDATE, applicata
-- il 26/09 sul ramo p0/accesso-sync-14gg) non e' in origin/main. Non tocca
-- questa funzione e non e' rilevante per questo difetto.
-- ============================================================================
do $b1$
declare
  -- md5(pg_get_functiondef) del corpo di 20260817204554, come ricostruito
  -- dalla catena sul banco.
  c_impronta_viva  constant text := 'b6fea48875013572f42c0d2df5a282ba';
  -- md5(pg_get_functiondef) del corpo corretto.
  c_impronta_nuova constant text := '9d867bf760ed2f0ddc1e26342667570a';

  c_nuovo constant text := $def$
create or replace function public.concedi_ponte_ios(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path to ''
as $fn$
begin
  -- B1 (29/09/2026): ponte iOS chiuso. Non concede, non rinnova, non scrive.
  -- Le righe user_roles con nota cessione-ios% gia' esistenti restano valide
  -- fino al proprio expires_at. Vedi la migration 20260927001000.
  return false;
end
$fn$;
$def$;

  c_commento constant text := $c$B1 (29/09/2026): ponte iOS chiuso. Ritorna sempre false e non scrive niente: niente nuovi ponti, niente rinnovi. Firma, SECURITY DEFINER, search_path e privilegi invariati, cosi la rotta di sync risponde 403 come per ogni utente senza diritto. Le righe user_roles con nota cessione-ios% gia esistenti restano valide fino a expires_at. Motivo: la premessa del ponte (nessun percorso scrive apple_iap) e caduta il 31/08/2026. Vedi .claude/stato-lavoro/192/billing-due-difetti-26set.md.$c$;

  v_oid oid;
  v_n int;
  v_impronta text;
  v_attr_prima text;
  v_attr_dopo text;
  v_esposti int;
begin
  -- ── 0. Precondizione esatta ──────────────────────────────────────────────
  select count(*) into v_n
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'concedi_ponte_ios';
  if v_n <> 1 then
    raise exception 'precondizione: public.concedi_ponte_ios compare % volte (overload), attesa 1', v_n;
  end if;

  v_oid := to_regprocedure('public.concedi_ponte_ios(uuid)');
  if v_oid is null then
    raise exception 'precondizione: public.concedi_ponte_ios(uuid) non esiste';
  end if;

  select p.proowner::regrole::text || '|' || p.prosecdef::text || '|' || p.provolatile::text || '|'
         || coalesce(p.proconfig::text, '') || '|' || coalesce(p.proacl::text, '')
    into v_attr_prima
    from pg_catalog.pg_proc p where p.oid = v_oid;

  -- Nessuna esposizione da correggere: se PUBLIC, anon o authenticated
  -- potessero eseguirla, la funzione non e' quella misurata.
  select count(*) into v_esposti
    from pg_catalog.pg_proc p,
         lateral pg_catalog.aclexplode(coalesce(p.proacl, pg_catalog.acldefault('f', p.proowner))) a
   where p.oid = v_oid
     and a.privilege_type = 'EXECUTE'
     and (a.grantee = 0 or a.grantee in (select r.oid from pg_catalog.pg_roles r where r.rolname in ('anon', 'authenticated')));
  if v_esposti <> 0 then
    raise exception 'precondizione: concedi_ponte_ios e'' eseguibile da PUBLIC, anon o authenticated (% concessioni): non e'' la funzione misurata, fermarsi', v_esposti;
  end if;

  v_impronta := md5(pg_catalog.pg_get_functiondef(v_oid));
  if v_impronta = c_impronta_nuova then
    raise notice 'concedi_ponte_ios: gia'' corretta (impronta %), niente da cambiare', v_impronta;
  elsif v_impronta <> c_impronta_viva then
    raise exception 'precondizione: concedi_ponte_ios ha impronta % invece di % (corpo di 20260817204554) o % (gia'' corretta). Il corpo non e'' quello misurato: fermarsi e rileggere.',
      v_impronta, c_impronta_viva, c_impronta_nuova;
  else
    -- ── 1. Modifica: il corpo diventa `return false` ─────────────────────
    execute c_nuovo;
    execute format('comment on function public.concedi_ponte_ios(uuid) is %L', c_commento);
    raise notice 'concedi_ponte_ios: ora ritorna false senza scrivere (niente ponti, niente rinnovi)';
  end if;

  -- ── 2. Postcondizione ────────────────────────────────────────────────────
  v_impronta := md5(pg_catalog.pg_get_functiondef(v_oid));
  if v_impronta <> c_impronta_nuova then
    raise exception 'postcondizione: impronta % invece di %', v_impronta, c_impronta_nuova;
  end if;

  -- (a) proprietario, SECURITY DEFINER, volatilita', search_path, concessioni
  select p.proowner::regrole::text || '|' || p.prosecdef::text || '|' || p.provolatile::text || '|'
         || coalesce(p.proconfig::text, '') || '|' || coalesce(p.proacl::text, '')
    into v_attr_dopo
    from pg_catalog.pg_proc p where p.oid = v_oid;
  if v_attr_dopo is distinct from v_attr_prima then
    raise exception 'postcondizione: attributi della funzione cambiati: % -> %', v_attr_prima, v_attr_dopo;
  end if;

  -- (b) nessuno fra PUBLIC, anon e authenticated puo' eseguirla
  select count(*) into v_esposti
    from pg_catalog.pg_proc p,
         lateral pg_catalog.aclexplode(coalesce(p.proacl, pg_catalog.acldefault('f', p.proowner))) a
   where p.oid = v_oid
     and a.privilege_type = 'EXECUTE'
     and (a.grantee = 0 or a.grantee in (select r.oid from pg_catalog.pg_roles r where r.rolname in ('anon', 'authenticated')));
  if v_esposti <> 0 then
    raise exception 'postcondizione: concedi_ponte_ios e'' eseguibile da PUBLIC, anon o authenticated (% concessioni)', v_esposti;
  end if;

  -- (c) il commento dice la verita'
  if coalesce(pg_catalog.obj_description(v_oid, 'pg_proc'), '') <> c_commento then
    raise exception 'postcondizione: il commento della funzione non e'' quello atteso';
  end if;

  raise notice 'concedi_ponte_ios: impronta % (viva %), attributi e concessioni invariati', v_impronta, c_impronta_viva;
end
$b1$;
