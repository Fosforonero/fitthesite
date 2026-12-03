-- 193 (27/11/2026, mandato di Matteo): revoca Garmin alla RICHIESTA di
-- cancellazione dell'account, con una coda di revoche pendenti.
--
-- PERCHE'
-- Garmin OAuth2 PKCE 2.0 §6 «Delete User Registration»: «This endpoint must be
-- called if the 3rd party website or application provides a "Delete My
-- Account" or "Disconnect" mechanism». La cascata da auth.users
-- (delete_current_user dall'app, subito; gdpr_process_deletions dal sito,
-- dopo 24 ore) cancella garmin_privato.connessioni coi token: se Garmin non
-- risponde in quel momento, la revoca non si potrebbe piu' fare.
--
-- COSA C'E' QUI
--   * garmin_privato.revoche_pendenti  i SOLI dati per completare la revoca:
--       ID Garmin (per riconoscere una deregistrazione), token cifrati dal
--       backend e legati all'ID della RIGA (non all'account), scadenze,
--       contatore, prossimo tentativo, esito. NESSUNA colonna e nessuna
--       chiave verso auth.users o profiles: la cascata dei dati FitMesh non la
--       tocca e non e' trattenuta da lei. Si cancella appena la revoca si
--       conclude (riuscita, registrazione gia' assente, refresh morto,
--       deregistrazione ricevuta, scadenza).
--   * garmin_privato.revoche_esiti  conteggi per giorno ed esito, senza dati
--       personali: la riga di stato per l'amministratore.
--   * trigger su public.privacy_consents: alla richiesta di cancellazione dal
--       sito la connessione esce SUBITO da `attiva` (ingestione e rinnovi
--       ordinari la scartano). Non blocca mai la richiesta.
--   * trigger su garmin_privato.connessioni: conta (solo il numero) le
--       connessioni coi token cancellate in cascata senza passare dalla coda.
--   * funzioni public.garmin_revoca_* / garmin_revoche_*: solo service_role.
--
-- Il tempo arriva dal backend (`p_ora`). Le funzioni sono SECURITY INVOKER
-- con search_path vuoto, tranne le due funzioni trigger (SECURITY DEFINER:
-- chi scrive privacy_consents o cancella un utente non ha diritti sullo
-- schema privato). RLS attiva senza policy, privilegi revocati a
-- public/anon/authenticated, postcondizione in fondo.
--
-- Rollback: supabase/rollback/20261127200000_garmin_revoche_pendenti_rollback.sql
-- NON applicata al database live.

create table garmin_privato.revoche_pendenti (
  -- Generato dal backend: e' anche il contesto della cifratura dei token.
  id uuid primary key,
  garmin_user_id text not null check (garmin_user_id ~ '^[A-Za-z0-9-]{1,128}$'),
  access_cifrato text not null,
  refresh_cifrato text not null,
  chiave_id text not null,
  access_scade_il timestamptz not null,
  access_durata_s integer not null check (access_durata_s > 0),
  refresh_scade_il timestamptz not null,
  versione_token integer not null default 0 check (versione_token >= 0),
  scade_il timestamptz not null,
  tentativi integer not null default 0 check (tentativi >= 0),
  prossimo_tentativo_il timestamptz not null,
  -- Codice stabile, mai testo di Garmin.
  ultimo_esito text check (ultimo_esito ~ '^[a-z_]{1,64}$'),
  lease_id uuid,
  lease_scade_il timestamptz
);

create index revoche_pendenti_prossimo on garmin_privato.revoche_pendenti (prossimo_tentativo_il);
create index revoche_pendenti_garmin on garmin_privato.revoche_pendenti (garmin_user_id);

create table garmin_privato.revoche_esiti (
  giorno date not null,
  esito text not null check (esito in (
    'confermata', 'gia_deregistrata', 'refresh_morto', 'refresh_scaduto',
    'superata_nuovo_collegamento', 'deregistrazione_ricevuta', 'esaurita', 'persa_in_cascata',
    -- 28/11: quante perse in cascata il cron ha gia' segnalato con un avviso (contatore interno).
    'persa_segnalata')),
  conteggio integer not null check (conteggio >= 0),
  primary key (giorno, esito)
);

alter table garmin_privato.revoche_pendenti enable row level security;
alter table garmin_privato.revoche_esiti enable row level security;
revoke all on garmin_privato.revoche_pendenti from public, anon, authenticated;
revoke all on garmin_privato.revoche_esiti from public, anon, authenticated;
grant select, insert, update, delete on garmin_privato.revoche_pendenti to service_role;
grant select, insert, update, delete on garmin_privato.revoche_esiti to service_role;

comment on table garmin_privato.revoche_pendenti is
  'Revoche Garmin (DELETE registration) da completare dopo una cancellazione dell''account. Nessun riferimento all''account FitMesh. Token cifrati sulla riga. Solo service_role.';
comment on table garmin_privato.revoche_esiti is
  'Conteggi per giorno degli esiti delle revoche Garmin. Nessun dato personale.';

-- ── Passaggio dalla connessione alla coda ───────────────────────────────────
-- Nella stessa transazione: la riga nasce con l'ID Garmin preso QUI dalla
-- connessione (il backend non lo maneggia) e la connessione si chiude, token
-- compresi (il trigger revoca_dati_alla_chiusura cancella i riepiloghi).
-- Solo se la connessione e' `scollegamento_in_corso` e la lease e la versione
-- dei token sono quelle lette dal backend: altrimenti `superata`.
create or replace function public.garmin_revoca_apri(
  p_owner uuid, p_lease uuid, p_versione integer, p_riga uuid,
  p_access_cifrato text, p_refresh_cifrato text, p_chiave_id text,
  p_access_scade_il timestamptz, p_access_durata_s integer, p_refresh_scade_il timestamptz,
  p_scade_il timestamptz, p_ora timestamptz
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r garmin_privato.connessioni%rowtype;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('garmin:' || p_owner::text, 0));
  select * into r from garmin_privato.connessioni c where c.user_id = p_owner for update;
  if not found or r.stato <> 'scollegamento_in_corso' or r.lease_id is distinct from p_lease
     or r.versione_token <> p_versione or r.garmin_user_id is null then
    return jsonb_build_object('esito', 'superata');
  end if;

  insert into garmin_privato.revoche_pendenti
    (id, garmin_user_id, access_cifrato, refresh_cifrato, chiave_id, access_scade_il, access_durata_s,
     refresh_scade_il, versione_token, scade_il, tentativi, prossimo_tentativo_il)
  values (p_riga, r.garmin_user_id, p_access_cifrato, p_refresh_cifrato, p_chiave_id, p_access_scade_il,
          p_access_durata_s, p_refresh_scade_il, 0, p_scade_il, 0, p_ora);

  update garmin_privato.connessioni c
     set stato = 'chiusa', generazione = c.generazione + 1, chiusa_il = p_ora,
         access_cifrato = null, refresh_cifrato = null, lease_id = null, lease_scade_il = null,
         ultimo_errore = 'revoca_in_coda', aggiornata_il = p_ora
   where c.user_id = p_owner;
  return jsonb_build_object('esito', 'ok');
end;
$$;

-- ── Presa in carico con lease ───────────────────────────────────────────────
-- Una riga per chiamata: quella indicata (primo tentativo alla richiesta) o
-- la piu' in ritardo fra quelle dovute. SKIP LOCKED + lease: due esecuzioni
-- non prendono la stessa riga. `superata` = l'account Garmin ha di nuovo una
-- connessione attiva (ricollegato, anche da un altro account FitMesh): la
-- DELETE con i token vecchi potrebbe togliere la registrazione nuova.
create or replace function public.garmin_revoca_prendi(
  p_riga uuid, p_lease uuid, p_ora timestamptz, p_lease_s integer
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r garmin_privato.revoche_pendenti%rowtype;
begin
  select * into r from garmin_privato.revoche_pendenti v
   where (p_riga is null or v.id = p_riga)
     and v.prossimo_tentativo_il <= p_ora and v.scade_il > p_ora
     and (v.lease_id is null or v.lease_scade_il <= p_ora)
   order by v.prossimo_tentativo_il, v.id
   limit 1
   for update skip locked;
  if not found then
    return jsonb_build_object('esito', 'nessuna');
  end if;
  update garmin_privato.revoche_pendenti v
     set lease_id = p_lease, lease_scade_il = p_ora + make_interval(secs => p_lease_s)
   where v.id = r.id;
  return jsonb_build_object(
    'esito', 'ok', 'riga', r.id,
    'access_cifrato', r.access_cifrato, 'refresh_cifrato', r.refresh_cifrato, 'chiave_id', r.chiave_id,
    'access_scade_il', r.access_scade_il, 'access_durata_s', r.access_durata_s,
    'refresh_scade_il', r.refresh_scade_il, 'versione_token', r.versione_token,
    'tentativi', r.tentativi, 'scade_il', r.scade_il,
    'superata', exists (select 1 from garmin_privato.connessioni c
                         where c.garmin_user_id = r.garmin_user_id and c.stato = 'attiva'));
end;
$$;

-- Token ruotati (OAuth2 PKCE 2.0 §3: un refresh nuovo a ogni rinnovo): si
-- salvano sulla riga, solo con la lease e la versione lette.
create or replace function public.garmin_revoca_rinnovata(
  p_riga uuid, p_lease uuid, p_versione integer,
  p_access_cifrato text, p_refresh_cifrato text, p_chiave_id text,
  p_access_scade_il timestamptz, p_access_durata_s integer, p_refresh_scade_il timestamptz,
  p_ora timestamptz
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update garmin_privato.revoche_pendenti v
     set access_cifrato = p_access_cifrato, refresh_cifrato = p_refresh_cifrato, chiave_id = p_chiave_id,
         access_scade_il = p_access_scade_il, access_durata_s = p_access_durata_s,
         refresh_scade_il = p_refresh_scade_il, versione_token = v.versione_token + 1
   where v.id = p_riga and v.lease_id = p_lease and v.versione_token = p_versione
     and v.lease_scade_il > p_ora;
  return jsonb_build_object('esito', case when found then 'ok' else 'lease_persa' end);
end;
$$;

-- Conclusione: la riga (token compresi) si cancella subito; resta solo il
-- conteggio del giorno.
create or replace function public.garmin_revoca_chiudi(
  p_riga uuid, p_lease uuid, p_esito text, p_ora timestamptz
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_esito not in ('confermata', 'gia_deregistrata', 'refresh_morto', 'refresh_scaduto',
                     'superata_nuovo_collegamento') then
    raise exception 'garmin_revoca_chiudi: esito non ammesso';
  end if;
  delete from garmin_privato.revoche_pendenti v where v.id = p_riga and v.lease_id = p_lease;
  if not found then
    return jsonb_build_object('esito', 'lease_persa');
  end if;
  insert into garmin_privato.revoche_esiti as e (giorno, esito, conteggio)
  values ((p_ora at time zone 'UTC')::date, p_esito, 1)
  on conflict (giorno, esito) do update set conteggio = e.conteggio + 1;
  return jsonb_build_object('esito', 'ok');
end;
$$;

-- Rinvio: con `p_conta` il tentativo e' stato fatto (+1), senza e' stato solo
-- rimandato (budget o interruttore del lotto).
create or replace function public.garmin_revoca_rinvia(
  p_riga uuid, p_lease uuid, p_errore text, p_prossimo timestamptz, p_conta boolean, p_ora timestamptz
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_errore !~ '^[a-z_]{1,64}$' then
    raise exception 'garmin_revoca_rinvia: codice non ammesso';
  end if;
  update garmin_privato.revoche_pendenti v
     set tentativi = v.tentativi + case when p_conta then 1 else 0 end,
         prossimo_tentativo_il = p_prossimo, ultimo_esito = p_errore,
         lease_id = null, lease_scade_il = null
   where v.id = p_riga and v.lease_id = p_lease;
  return jsonb_build_object('esito', case when found then 'ok' else 'lease_persa' end);
end;
$$;

-- Scadenza: le righe oltre `scade_il` si cancellano (token compresi) e si
-- contano come esaurite. Una riga con una lease viva aspetta la fine del
-- tentativo in corso. Qui si potano anche i conteggi oltre 90 giorni.
create or replace function public.garmin_revoche_scadute(p_ora timestamptz)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  n integer;
begin
  delete from garmin_privato.revoche_pendenti v
   where v.scade_il <= p_ora and (v.lease_id is null or v.lease_scade_il <= p_ora);
  get diagnostics n = row_count;
  if n > 0 then
    insert into garmin_privato.revoche_esiti as e (giorno, esito, conteggio)
    values ((p_ora at time zone 'UTC')::date, 'esaurita', n)
    on conflict (giorno, esito) do update set conteggio = e.conteggio + excluded.conteggio;
  end if;
  delete from garmin_privato.revoche_esiti e where e.giorno < (p_ora at time zone 'UTC')::date - 90;
  return jsonb_build_object('esito', 'ok', 'chiuse', n);
end;
$$;

-- Deregistrazione ricevuta da Garmin (OAuth2 PKCE 2.0 §7: arriva se l'utente
-- si scollega da Garmin Connect o dopo la nostra DELETE): la registrazione non
-- c'e' piu', la riga pendente e' conclusa.
create or replace function public.garmin_revoche_deregistrate(p_garmin_ids text[], p_ora timestamptz)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  n integer;
begin
  delete from garmin_privato.revoche_pendenti v where v.garmin_user_id = any (p_garmin_ids);
  get diagnostics n = row_count;
  if n > 0 then
    insert into garmin_privato.revoche_esiti as e (giorno, esito, conteggio)
    values ((p_ora at time zone 'UTC')::date, 'deregistrazione_ricevuta', n)
    on conflict (giorno, esito) do update set conteggio = e.conteggio + excluded.conteggio;
  end if;
  return jsonb_build_object('esito', 'ok', 'chiuse', n);
end;
$$;

-- Stato per l'amministratore: solo numeri.
create or replace function public.garmin_revoche_stato(p_ora timestamptz)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'esito', 'ok',
    'pendenti', (select count(*) from garmin_privato.revoche_pendenti),
    'scadono_entro_24h', (select count(*) from garmin_privato.revoche_pendenti v
                           where v.scade_il <= p_ora + interval '24 hours'),
    'esiti_30_giorni', coalesce((select jsonb_object_agg(x.esito, x.n) from (
        select e.esito, sum(e.conteggio)::integer as n from garmin_privato.revoche_esiti e
         where e.giorno >= (p_ora at time zone 'UTC')::date - 30 and e.esito <> 'persa_segnalata'
         group by e.esito) x), '{}'::jsonb));
$$;

-- 28/11/2026 (revisione R2, m4): revoche perse nella cascata NON ancora
-- segnalate. Il cron orario le chiede a ogni esecuzione e, se ce ne sono, da'
-- un avviso nei log; qui si segnano come segnalate, cosi' l'avviso esce una
-- volta per perdita. Si guardano oggi e ieri (UTC): una perdita delle 23:59
-- si segnala anche se il cron dopo gira alle 00:07. Solo numeri.
create or replace function public.garmin_revoche_perse_da_segnalare(p_ora timestamptz)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_oggi date := (p_ora at time zone 'UTC')::date;
  v_nuove integer := 0;
  r record;
begin
  -- Due esecuzioni concorrenti del cron: una sola conta le stesse perse.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('garmin:revoche_perse_da_segnalare', 0));
  for r in
    select g.giorno,
           coalesce((select e.conteggio from garmin_privato.revoche_esiti e
                      where e.giorno = g.giorno and e.esito = 'persa_in_cascata'), 0) as perse,
           coalesce((select e.conteggio from garmin_privato.revoche_esiti e
                      where e.giorno = g.giorno and e.esito = 'persa_segnalata'), 0) as segnalate
      from (values (v_oggi - 1), (v_oggi)) as g(giorno)
  loop
    if r.perse > r.segnalate then
      v_nuove := v_nuove + (r.perse - r.segnalate);
      insert into garmin_privato.revoche_esiti as e (giorno, esito, conteggio)
      values (r.giorno, 'persa_segnalata', r.perse)
      on conflict (giorno, esito) do update set conteggio = excluded.conteggio;
    end if;
  end loop;
  return jsonb_build_object('esito', 'ok', 'nuove', v_nuove);
end;
$$;

-- ── Stop alla richiesta di cancellazione dal sito ───────────────────────────
-- DeleteAccountSection.tsx scrive privacy_consents.data_deletion_requested_at
-- dal browser (ruolo authenticated). Da quel momento la connessione non e'
-- piu' `attiva`: garmin_ing_ricevi non accoda dati, garmin_ing_applica li
-- scarta, garmin_rinnovi_in_scadenza non la elenca, verify e start
-- rispondono «scollegamento in sospeso». `scollegamento_incerto` e non
-- `in_corso`: lo scollegamento del backend che arriva subito dopo deve poter
-- partire (garmin_scollega_inizia rifiuta un `in_corso` recente). I token
-- restano per la revoca. Un errore qui NON blocca mai la richiesta.
create or replace function garmin_privato.ferma_alla_richiesta_di_cancellazione()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.data_deletion_requested_at is null or new.data_deletion_completed_at is not null then
    return null;
  end if;
  begin
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended('garmin:' || new.user_id::text, 0));
    update garmin_privato.transazioni t
       set stato = 'annullata', esito_chiusura = 'cancellazione_account', chiusa_il = pg_catalog.now(),
           verifier_cifrato = null, codice_cifrato = null
     where t.owner_user_id = new.user_id and t.stato in ('in_attesa', 'autorizzata');
    update garmin_privato.connessioni c
       set stato = 'scollegamento_incerto', ultimo_errore = 'cancellazione_richiesta',
           aggiornata_il = pg_catalog.now()
     where c.user_id = new.user_id and c.stato = 'attiva';
  exception when others then
    raise warning 'garmin: stop alla richiesta di cancellazione non riuscito (%)', sqlstate;
  end;
  return null;
end;
$$;

revoke all on function garmin_privato.ferma_alla_richiesta_di_cancellazione() from public, anon, authenticated;

do $$
begin
  if pg_catalog.to_regclass('public.privacy_consents') is null then
    raise exception 'GARMIN 193: public.privacy_consents non esiste';
  end if;
end
$$;

create trigger garmin_ferma_alla_richiesta_di_cancellazione
  after insert or update of data_deletion_requested_at on public.privacy_consents
  for each row execute function garmin_privato.ferma_alla_richiesta_di_cancellazione();

-- ── Revoche perse nella cascata ─────────────────────────────────────────────
-- Una connessione che ha ancora i token e sparisce (cascata da auth.users
-- prima che il backend l'abbia passata alla coda) e' una revoca che non si
-- potra' piu' fare: si conta, senza nessun dato della riga.
create or replace function garmin_privato.conta_revoca_persa()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.refresh_cifrato is not null then
    insert into garmin_privato.revoche_esiti as e (giorno, esito, conteggio)
    values ((pg_catalog.now() at time zone 'UTC')::date, 'persa_in_cascata', 1)
    on conflict (giorno, esito) do update set conteggio = e.conteggio + 1;
  end if;
  return old;
end;
$$;

revoke all on function garmin_privato.conta_revoca_persa() from public, anon, authenticated;

create trigger connessioni_conta_revoca_persa
  before delete on garmin_privato.connessioni
  for each row execute function garmin_privato.conta_revoca_persa();

-- ── Privilegi delle funzioni nuove ──────────────────────────────────────────
do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
      from pg_catalog.pg_proc p
      join pg_catalog.pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and (p.proname like 'garmin\_revoca\_%' or p.proname like 'garmin\_revoche\_%')
  loop
    execute pg_catalog.format('revoke all on function %s from public, anon, authenticated', f);
    execute pg_catalog.format('grant execute on function %s to service_role', f);
  end loop;
end
$$;

-- ── Postcondizione ──────────────────────────────────────────────────────────
do $$
declare
  v_falle integer;
  v_funzioni integer;
begin
  select count(*) into v_funzioni
    from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and (p.proname like 'garmin\_revoca\_%' or p.proname like 'garmin\_revoche\_%');
  if v_funzioni <> 9 then
    raise exception 'GARMIN 193: attese 9 funzioni garmin_revoc*, trovate %', v_funzioni;
  end if;

  select count(*) into v_falle
    from (values ('anon'), ('authenticated')) as ruolo(nome)
   cross join lateral (
     select 1 from pg_catalog.pg_class c
       join pg_catalog.pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'garmin_privato' and c.relname in ('revoche_pendenti', 'revoche_esiti')
        and pg_catalog.has_table_privilege(ruolo.nome, c.oid,
              'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
     union all
     select 1 from pg_catalog.pg_proc p
       join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where ((n.nspname = 'public' and (p.proname like 'garmin\_revoca\_%' or p.proname like 'garmin\_revoche\_%'))
          or (n.nspname = 'garmin_privato' and p.proname in ('ferma_alla_richiesta_di_cancellazione', 'conta_revoca_persa')))
        and pg_catalog.has_function_privilege(ruolo.nome, p.oid, 'EXECUTE')
   ) falla;
  if v_falle <> 0 then
    raise exception 'GARMIN 193: % privilegi residui per anon/authenticated sulla coda delle revoche', v_falle;
  end if;

  if exists (select 1 from pg_catalog.pg_constraint
              where conrelid = 'garmin_privato.revoche_pendenti'::regclass and contype = 'f') then
    raise exception 'GARMIN 193: revoche_pendenti non deve avere chiavi esterne';
  end if;
end
$$;
