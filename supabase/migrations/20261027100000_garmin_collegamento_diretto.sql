-- GARMIN-01, Incremento A: depositi del collegamento diretto Garmin.
--
-- COSA C'E' QUI
-- Due tabelle in uno schema NON esposto (`garmin_privato`) e le funzioni che
-- le usano, in `public` ma eseguibili SOLO da `service_role`:
--   * garmin_privato.transazioni  transazioni OAuth2 PKCE (state come hash,
--                                 verifier e codice cifrati dal backend)
--   * garmin_privato.connessioni  una riga per utente: token cifrati, scadenze,
--                                 lease di rinnovo, permessi, stato
--
-- PERCHE' COSI'
-- I token Garmin non devono essere leggibili da nessun client, nemmeno dal
-- proprietario: l'app conosce solo lo stato, attraverso le route del backend.
-- Quindi: nessuna policy RLS (RLS attiva = tutto negato a chi non bypassa),
-- privilegi revocati esplicitamente a public/anon/authenticated (i default
-- privileges di Supabase su `public` li concederebbero), schema fuori dalla
-- Data API. Le funzioni sono SECURITY INVOKER: girano con i diritti di chi le
-- chiama, e l'unico che puo' chiamarle e' service_role.
--
-- Il tempo arriva dal backend (`p_ora`), cosi' scadenze e lease si provano con
-- un orologio sintetico. Ogni passaggio di stato e' un singolo UPDATE
-- condizionato o avviene sotto lock: niente controlla-poi-scrivi.
--
-- NON applicata al database live. Provata solo su container isolato
-- (vedi stato-lavoro/192/garmin-01).

create schema if not exists garmin_privato;
revoke all on schema garmin_privato from public, anon, authenticated;
grant usage on schema garmin_privato to service_role;

create table garmin_privato.transazioni (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users (id) on delete cascade,
  state_hash text not null unique check (state_hash ~ '^[0-9a-f]{64}$'),
  verifier_cifrato text,
  codice_cifrato text,
  ritorno_hash text unique check (ritorno_hash ~ '^[0-9a-f]{64}$'),
  stato text not null default 'in_attesa' check (
    stato in ('in_attesa', 'autorizzata', 'rifiutata', 'superata',
              'annullata', 'consumata', 'fallita')
  ),
  esito_chiusura text,
  creata_il timestamptz not null,
  scade_il timestamptz not null,
  callback_il timestamptz,
  ritorno_scade_il timestamptz,
  chiusa_il timestamptz,
  -- I segreti esistono solo finche' la transazione e' aperta.
  constraint transazioni_segreti_solo_se_aperta check (
    (stato in ('in_attesa', 'autorizzata')) = (verifier_cifrato is not null)
  ),
  constraint transazioni_codice_solo_se_autorizzata check (
    (stato = 'autorizzata') = (codice_cifrato is not null)
  ),
  constraint transazioni_autorizzata_ha_ritorno check (
    stato <> 'autorizzata' or (ritorno_hash is not null and ritorno_scade_il is not null)
  )
);

create index transazioni_aperte_per_owner
  on garmin_privato.transazioni (owner_user_id)
  where stato in ('in_attesa', 'autorizzata');

create table garmin_privato.connessioni (
  user_id uuid primary key references auth.users (id) on delete cascade,
  stato text not null check (
    stato in ('attiva', 'scollegamento_in_corso', 'scollegamento_incerto',
              'revocata', 'chiusa')
  ),
  generazione integer not null default 0 check (generazione >= 0),
  -- ID Garmin grezzo: serve solo al backend (abbinare i push). Mai all'app.
  garmin_user_id text,
  -- Impronta opaca (HMAC calcolato dal backend) mostrabile all'app.
  account_ref text check (account_ref ~ '^[0-9a-f]{16}$'),
  access_cifrato text,
  refresh_cifrato text,
  chiave_id text,
  access_scade_il timestamptz,
  access_durata_s integer check (access_durata_s > 0),
  refresh_scade_il timestamptz,
  versione_token integer not null default 0,
  lease_id uuid,
  lease_scade_il timestamptz,
  permessi text[] not null default '{}',
  permessi_verificati_il timestamptz,
  collegata_il timestamptz,
  chiusa_il timestamptz,
  scollegamento_iniziato_il timestamptz,
  tentativi_scollegamento integer not null default 0,
  primo_dato_il timestamptz,
  ultimo_dato_il timestamptz,
  ultimo_errore text,
  aggiornata_il timestamptz not null,
  -- Chi usa i token (attiva, scollegamento) li deve avere tutti; chi e'
  -- chiusa o revocata non ne conserva nessuno.
  constraint connessioni_token_coerenti check (
    case
      when stato in ('attiva', 'scollegamento_in_corso', 'scollegamento_incerto') then
        garmin_user_id is not null and access_cifrato is not null
        and refresh_cifrato is not null and chiave_id is not null
        and access_scade_il is not null and access_durata_s is not null
        and refresh_scade_il is not null
      else
        access_cifrato is null and refresh_cifrato is null
    end
  )
);

-- Un account Garmin e' legato a un solo utente FitMesh alla volta.
create unique index connessioni_garmin_user_unico
  on garmin_privato.connessioni (garmin_user_id)
  where stato in ('attiva', 'scollegamento_in_corso', 'scollegamento_incerto');

alter table garmin_privato.transazioni enable row level security;
alter table garmin_privato.connessioni enable row level security;

revoke all on garmin_privato.transazioni from public, anon, authenticated;
revoke all on garmin_privato.connessioni from public, anon, authenticated;
grant select, insert, update, delete on garmin_privato.transazioni to service_role;
grant select, insert, update, delete on garmin_privato.connessioni to service_role;

-- ── Transazioni ─────────────────────────────────────────────────────────────

-- Avvio: una sola transazione aperta per proprietario. Le precedenti diventano
-- `superata` (segreti distrutti). Rifiuta se esiste gia' una connessione da
-- chiudere prima. Il lock consultivo per proprietario serializza due avvii
-- concorrenti dello stesso utente.
create or replace function public.garmin_tx_avvia(
  p_owner uuid,
  p_state_hash text,
  p_verifier_cifrato text,
  p_ora timestamptz,
  p_ttl_s integer
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_stato text;
  v_scade timestamptz := p_ora + make_interval(secs => p_ttl_s);
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('garmin:' || p_owner::text, 0));

  select c.stato into v_stato from garmin_privato.connessioni c where c.user_id = p_owner;
  if v_stato = 'attiva' then
    return jsonb_build_object('esito', 'gia_collegato');
  elsif v_stato in ('scollegamento_in_corso', 'scollegamento_incerto') then
    return jsonb_build_object('esito', 'scollegamento_in_sospeso');
  end if;

  update garmin_privato.transazioni t
     set stato = 'superata', esito_chiusura = 'nuovo_avvio', chiusa_il = p_ora,
         verifier_cifrato = null, codice_cifrato = null
   where t.owner_user_id = p_owner and t.stato in ('in_attesa', 'autorizzata');

  insert into garmin_privato.transazioni
    (owner_user_id, state_hash, verifier_cifrato, stato, creata_il, scade_il)
  values (p_owner, p_state_hash, p_verifier_cifrato, 'in_attesa', p_ora, v_scade);

  return jsonb_build_object('esito', 'ok', 'scade_il', v_scade);
end;
$$;

create or replace function public.garmin_tx_annulla(p_owner uuid, p_ora timestamptz)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_n integer;
begin
  update garmin_privato.transazioni t
     set stato = 'annullata', esito_chiusura = 'annullata_dal_proprietario',
         chiusa_il = p_ora, verifier_cifrato = null, codice_cifrato = null
   where t.owner_user_id = p_owner and t.stato in ('in_attesa', 'autorizzata');
  get diagnostics v_n = row_count;
  return jsonb_build_object('esito', 'ok', 'annullate', v_n);
end;
$$;

-- Callback (senza JWT): consumo singolo dello state. Un solo UPDATE
-- condizionato decide; la diagnosi dopo serve solo a scegliere l'esito.
create or replace function public.garmin_tx_callback(
  p_state_hash text,
  p_esito text,
  p_codice_cifrato text,
  p_ritorno_hash text,
  p_ora timestamptz,
  p_ritorno_ttl_s integer
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_stato text;
  v_scade timestamptz;
begin
  if p_esito not in ('autorizzata', 'rifiutata') then
    raise exception 'garmin_tx_callback: esito non ammesso';
  end if;

  update garmin_privato.transazioni t
     set stato = p_esito,
         callback_il = p_ora,
         codice_cifrato = case when p_esito = 'autorizzata' then p_codice_cifrato end,
         ritorno_hash = case when p_esito = 'autorizzata' then p_ritorno_hash end,
         ritorno_scade_il = case when p_esito = 'autorizzata'
                                 then p_ora + make_interval(secs => p_ritorno_ttl_s) end,
         verifier_cifrato = case when p_esito = 'autorizzata' then t.verifier_cifrato end,
         esito_chiusura = case when p_esito = 'rifiutata' then 'rifiutata_su_garmin' end,
         chiusa_il = case when p_esito = 'rifiutata' then p_ora end
   where t.state_hash = p_state_hash and t.stato = 'in_attesa' and t.scade_il > p_ora
  returning t.id into v_id;

  if v_id is not null then
    return jsonb_build_object('esito', p_esito);
  end if;

  select t.stato, t.scade_il into v_stato, v_scade
    from garmin_privato.transazioni t where t.state_hash = p_state_hash;
  if v_stato is null then
    return jsonb_build_object('esito', 'sconosciuta');
  elsif v_stato = 'in_attesa' then
    update garmin_privato.transazioni t
       set stato = 'fallita', esito_chiusura = 'scaduta', chiusa_il = p_ora,
           verifier_cifrato = null
     where t.state_hash = p_state_hash and t.stato = 'in_attesa';
    return jsonb_build_object('esito', 'scaduta');
  end if;
  return jsonb_build_object('esito', 'gia_usata');
end;
$$;

-- Completamento: il proprietario del JWT presenta l'handle `ritorno`. La riga
-- e' presa FOR UPDATE: due completamenti concorrenti non consumano due volte.
-- Proprietario diverso = transazione bruciata (difesa dal collegamento
-- incrociato). Restituisce i segreti UNA volta e li cancella nello stesso passo.
create or replace function public.garmin_tx_reclama(
  p_owner uuid,
  p_ritorno_hash text,
  p_ora timestamptz
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r garmin_privato.transazioni%rowtype;
begin
  select * into r from garmin_privato.transazioni t
   where t.ritorno_hash = p_ritorno_hash
   for update;

  if not found then
    return jsonb_build_object('esito', 'sconosciuta');
  end if;

  if r.stato in ('superata', 'annullata') then
    return jsonb_build_object('esito', 'superata');
  elsif r.stato <> 'autorizzata' then
    return jsonb_build_object('esito', 'gia_usata');
  end if;

  if r.owner_user_id <> p_owner then
    update garmin_privato.transazioni t
       set stato = 'fallita', esito_chiusura = 'altro_utente', chiusa_il = p_ora,
           verifier_cifrato = null, codice_cifrato = null
     where t.id = r.id;
    return jsonb_build_object('esito', 'altro_utente');
  end if;

  if r.ritorno_scade_il <= p_ora or r.scade_il + interval '5 minutes' <= p_ora then
    update garmin_privato.transazioni t
       set stato = 'fallita', esito_chiusura = 'scaduta', chiusa_il = p_ora,
           verifier_cifrato = null, codice_cifrato = null
     where t.id = r.id;
    return jsonb_build_object('esito', 'scaduta');
  end if;

  update garmin_privato.transazioni t
     set stato = 'consumata', esito_chiusura = 'reclamata', chiusa_il = p_ora,
         verifier_cifrato = null, codice_cifrato = null
   where t.id = r.id;

  return jsonb_build_object(
    'esito', 'ok',
    'transazione_id', r.id,
    'verifier_cifrato', r.verifier_cifrato,
    'codice_cifrato', r.codice_cifrato
  );
end;
$$;

-- ── Connessioni ─────────────────────────────────────────────────────────────

create or replace function public.garmin_conn_attiva(
  p_owner uuid,
  p_garmin_user_id text,
  p_account_ref text,
  p_access_cifrato text,
  p_refresh_cifrato text,
  p_chiave_id text,
  p_access_scade_il timestamptz,
  p_access_durata_s integer,
  p_refresh_scade_il timestamptz,
  p_permessi text[],
  p_ora timestamptz
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_stato text;
  v_gen integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('garmin:' || p_owner::text, 0));
  -- Secondo lock sull'identita' Garmin: due utenti che completano insieme
  -- con lo stesso account non passano entrambi il controllo.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('garmin-id:' || p_garmin_user_id, 0));

  if exists (
    select 1 from garmin_privato.connessioni c
     where c.garmin_user_id = p_garmin_user_id and c.user_id <> p_owner
       and c.stato in ('attiva', 'scollegamento_in_corso', 'scollegamento_incerto')
  ) then
    return jsonb_build_object('esito', 'account_garmin_gia_collegato');
  end if;

  select c.stato, c.generazione into v_stato, v_gen
    from garmin_privato.connessioni c where c.user_id = p_owner for update;

  if v_stato in ('attiva', 'scollegamento_in_corso', 'scollegamento_incerto') then
    return jsonb_build_object('esito', 'gia_collegato');
  end if;

  insert into garmin_privato.connessioni as c (
    user_id, stato, generazione, garmin_user_id, account_ref,
    access_cifrato, refresh_cifrato, chiave_id, access_scade_il, access_durata_s,
    refresh_scade_il, versione_token, permessi, permessi_verificati_il,
    collegata_il, chiusa_il, scollegamento_iniziato_il, tentativi_scollegamento,
    ultimo_errore, aggiornata_il
  ) values (
    p_owner, 'attiva', coalesce(v_gen, 0) + 1, p_garmin_user_id, p_account_ref,
    p_access_cifrato, p_refresh_cifrato, p_chiave_id, p_access_scade_il,
    p_access_durata_s, p_refresh_scade_il, 1, p_permessi, p_ora,
    p_ora, null, null, 0, null, p_ora
  )
  on conflict (user_id) do update set
    stato = 'attiva',
    generazione = c.generazione + 1,
    garmin_user_id = excluded.garmin_user_id,
    account_ref = excluded.account_ref,
    access_cifrato = excluded.access_cifrato,
    refresh_cifrato = excluded.refresh_cifrato,
    chiave_id = excluded.chiave_id,
    access_scade_il = excluded.access_scade_il,
    access_durata_s = excluded.access_durata_s,
    refresh_scade_il = excluded.refresh_scade_il,
    versione_token = c.versione_token + 1,
    lease_id = null, lease_scade_il = null,
    permessi = excluded.permessi,
    permessi_verificati_il = excluded.permessi_verificati_il,
    collegata_il = excluded.collegata_il,
    chiusa_il = null, scollegamento_iniziato_il = null,
    tentativi_scollegamento = 0,
    primo_dato_il = null, ultimo_dato_il = null,
    ultimo_errore = null,
    aggiornata_il = excluded.aggiornata_il
  returning c.generazione into v_gen;

  return jsonb_build_object('esito', 'ok', 'generazione', v_gen);
end;
$$;

-- Stato per l'app: MAI token, ID Garmin grezzo o segreti in questo JSON.
create or replace function public.garmin_conn_leggi(p_owner uuid, p_ora timestamptz)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_conn jsonb;
  v_tx timestamptz;
begin
  select jsonb_build_object(
           'stato', c.stato,
           'generazione', c.generazione,
           'account_ref', case when c.stato in ('attiva', 'scollegamento_in_corso',
                                  'scollegamento_incerto') then c.account_ref end,
           'permessi', to_jsonb(c.permessi),
           'permessi_verificati_il', c.permessi_verificati_il,
           'collegata_il', c.collegata_il,
           'scollegamento_iniziato_il', c.scollegamento_iniziato_il,
           'primo_dato_il', c.primo_dato_il,
           'ultimo_dato_il', c.ultimo_dato_il,
           'ultimo_errore', c.ultimo_errore)
    into v_conn
    from garmin_privato.connessioni c where c.user_id = p_owner;

  select max(t.scade_il) into v_tx
    from garmin_privato.transazioni t
   where t.owner_user_id = p_owner
     and ((t.stato = 'in_attesa' and t.scade_il > p_ora)
       or (t.stato = 'autorizzata' and t.ritorno_scade_il > p_ora));

  return jsonb_build_object('connessione', v_conn, 'transazione_scade_il', v_tx);
end;
$$;

-- Token cifrati per le chiamate del backend (mai esposti alle route dell'app).
create or replace function public.garmin_token_leggi(p_owner uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
           'stato', c.stato, 'generazione', c.generazione,
           'access_cifrato', c.access_cifrato, 'chiave_id', c.chiave_id,
           'access_scade_il', c.access_scade_il, 'access_durata_s', c.access_durata_s,
           'refresh_scade_il', c.refresh_scade_il, 'versione_token', c.versione_token)
    from garmin_privato.connessioni c where c.user_id = p_owner;
$$;

-- ── Rinnovo serializzato ────────────────────────────────────────────────────
-- Lease nel database: chi la ottiene (UPDATE condizionato) e' l'unico che
-- chiama il token endpoint. La lease dura piu' del timeout HTTP, quindi due
-- rinnovi non si sovrappongono mai con lo stesso refresh token.
create or replace function public.garmin_rinnovo_acquisisci(
  p_owner uuid, p_lease uuid, p_ora timestamptz, p_lease_s integer
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r record;
begin
  update garmin_privato.connessioni c
     set lease_id = p_lease,
         lease_scade_il = p_ora + make_interval(secs => p_lease_s),
         aggiornata_il = p_ora
   where c.user_id = p_owner
     and c.stato in ('attiva', 'scollegamento_in_corso', 'scollegamento_incerto')
     and (c.lease_id is null or c.lease_scade_il <= p_ora)
  returning c.refresh_cifrato, c.chiave_id, c.versione_token, c.refresh_scade_il,
            c.access_cifrato, c.access_scade_il, c.access_durata_s
    into r;

  if found then
    return jsonb_build_object(
      'esito', 'ok', 'refresh_cifrato', r.refresh_cifrato, 'chiave_id', r.chiave_id,
      'versione_token', r.versione_token, 'refresh_scade_il', r.refresh_scade_il,
      'access_cifrato', r.access_cifrato, 'access_scade_il', r.access_scade_il,
      'access_durata_s', r.access_durata_s);
  end if;

  if exists (select 1 from garmin_privato.connessioni c where c.user_id = p_owner
              and c.stato in ('attiva', 'scollegamento_in_corso', 'scollegamento_incerto')) then
    return jsonb_build_object('esito', 'occupato');
  end if;
  return jsonb_build_object('esito', 'non_attiva');
end;
$$;

-- Conferma atomica: access + refresh + scadenze insieme, solo se la lease e la
-- versione sono ancora quelle lette all'acquisizione.
create or replace function public.garmin_rinnovo_conferma(
  p_owner uuid, p_lease uuid, p_versione integer,
  p_access_cifrato text, p_refresh_cifrato text, p_chiave_id text,
  p_access_scade_il timestamptz, p_access_durata_s integer,
  p_refresh_scade_il timestamptz, p_ora timestamptz
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_ver integer;
begin
  update garmin_privato.connessioni c
     set access_cifrato = p_access_cifrato, refresh_cifrato = p_refresh_cifrato,
         chiave_id = p_chiave_id, access_scade_il = p_access_scade_il,
         access_durata_s = p_access_durata_s, refresh_scade_il = p_refresh_scade_il,
         versione_token = c.versione_token + 1,
         lease_id = null, lease_scade_il = null,
         ultimo_errore = null, aggiornata_il = p_ora
   where c.user_id = p_owner and c.lease_id = p_lease and c.versione_token = p_versione
     and c.stato in ('attiva', 'scollegamento_in_corso', 'scollegamento_incerto')
  returning c.versione_token into v_ver;

  if v_ver is null then
    return jsonb_build_object('esito', 'lease_persa');
  end if;
  return jsonb_build_object('esito', 'ok', 'versione_token', v_ver);
end;
$$;

-- Rilascio senza conferma. Con p_revoca (refresh rifiutato o scaduto) una
-- connessione attiva diventa `revocata` e perde i token; durante uno
-- scollegamento lo stato resta a chi sta scollegando.
create or replace function public.garmin_rinnovo_rilascia(
  p_owner uuid, p_lease uuid, p_revoca boolean, p_errore text, p_ora timestamptz
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_stato text;
begin
  update garmin_privato.connessioni c
     set lease_id = null, lease_scade_il = null, ultimo_errore = p_errore,
         stato = case when p_revoca and c.stato = 'attiva' then 'revocata' else c.stato end,
         access_cifrato = case when p_revoca and c.stato = 'attiva' then null else c.access_cifrato end,
         refresh_cifrato = case when p_revoca and c.stato = 'attiva' then null else c.refresh_cifrato end,
         chiusa_il = case when p_revoca and c.stato = 'attiva' then p_ora else c.chiusa_il end,
         aggiornata_il = p_ora
   where c.user_id = p_owner and c.lease_id = p_lease
  returning c.stato into v_stato;

  return jsonb_build_object('esito', case when v_stato is null then 'lease_persa' else 'ok' end,
                            'stato', v_stato);
end;
$$;

create or replace function public.garmin_permessi_aggiorna(
  p_owner uuid, p_generazione integer, p_permessi text[], p_ora timestamptz
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update garmin_privato.connessioni c
     set permessi = p_permessi, permessi_verificati_il = p_ora, aggiornata_il = p_ora
   where c.user_id = p_owner and c.stato = 'attiva' and c.generazione = p_generazione;
  if found then
    return jsonb_build_object('esito', 'ok');
  end if;
  return jsonb_build_object('esito', 'non_attiva');
end;
$$;

-- ── Scollegamento ───────────────────────────────────────────────────────────
-- Inizio: da qui la connessione non e' piu' `attiva` (l'ingestione futura la
-- scarta). Le transazioni aperte vengono annullate. Una revocata (senza
-- token) si chiude subito: non c'e' nulla da revocare con le nostre credenziali.
create or replace function public.garmin_scollega_inizia(
  p_owner uuid, p_ora timestamptz, p_stallo_s integer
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

  update garmin_privato.transazioni t
     set stato = 'annullata', esito_chiusura = 'scollegamento', chiusa_il = p_ora,
         verifier_cifrato = null, codice_cifrato = null
   where t.owner_user_id = p_owner and t.stato in ('in_attesa', 'autorizzata');

  select * into r from garmin_privato.connessioni c where c.user_id = p_owner for update;

  if not found or r.stato = 'chiusa' then
    return jsonb_build_object('esito', 'nessuna_connessione');
  end if;

  if r.stato = 'revocata' then
    update garmin_privato.connessioni c
       set stato = 'chiusa', generazione = c.generazione + 1, chiusa_il = p_ora,
           lease_id = null, lease_scade_il = null, aggiornata_il = p_ora
     where c.user_id = p_owner;
    return jsonb_build_object('esito', 'chiusa_senza_token');
  end if;

  if r.stato = 'scollegamento_in_corso'
     and r.scollegamento_iniziato_il > p_ora - make_interval(secs => p_stallo_s) then
    return jsonb_build_object('esito', 'gia_in_corso');
  end if;

  update garmin_privato.connessioni c
     set stato = 'scollegamento_in_corso', scollegamento_iniziato_il = p_ora,
         tentativi_scollegamento = c.tentativi_scollegamento + 1, aggiornata_il = p_ora
   where c.user_id = p_owner;

  return jsonb_build_object('esito', 'ok', 'generazione', r.generazione,
                            'tentativo', r.tentativi_scollegamento + 1);
end;
$$;

-- Esito della revoca remota. `confermata` e `non_confermabile` chiudono e
-- cancellano i token (l'ID Garmin resta per riconoscere eventi tardivi);
-- `incerta` lascia i token solo per riprovare.
create or replace function public.garmin_scollega_esito(
  p_owner uuid, p_generazione integer, p_esito text, p_errore text, p_ora timestamptz
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_esito not in ('confermata', 'non_confermabile', 'incerta') then
    raise exception 'garmin_scollega_esito: esito non ammesso';
  end if;

  if p_esito = 'incerta' then
    update garmin_privato.connessioni c
       set stato = 'scollegamento_incerto', ultimo_errore = p_errore,
           lease_id = null, lease_scade_il = null, aggiornata_il = p_ora
     where c.user_id = p_owner and c.generazione = p_generazione
       and c.stato in ('scollegamento_in_corso', 'scollegamento_incerto');
  else
    update garmin_privato.connessioni c
       set stato = 'chiusa', generazione = c.generazione + 1, chiusa_il = p_ora,
           access_cifrato = null, refresh_cifrato = null,
           lease_id = null, lease_scade_il = null,
           ultimo_errore = case when p_esito = 'non_confermabile' then p_errore end,
           aggiornata_il = p_ora
     where c.user_id = p_owner and c.generazione = p_generazione
       and c.stato in ('scollegamento_in_corso', 'scollegamento_incerto');
  end if;

  if found then
    return jsonb_build_object('esito', 'ok');
  end if;
  return jsonb_build_object('esito', 'superata');
end;
$$;

-- ── Cancellazione account ───────────────────────────────────────────────────
-- Utenti con cancellazione richiesta e connessione Garmin non chiusa: il
-- backend deve revocare PRIMA che gdpr_process_deletions cancelli auth.users
-- (la cascata cancellerebbe i token e la revoca non sarebbe piu' possibile).
-- 193 (27/11/2026 notte, revisione R2): ogni voce porta anche l'ora della
-- richiesta (`richiesta_il` = data_deletion_requested_at): la scadenza della
-- coda delle revoche parte da li', non dal passaggio alla coda.
create or replace function public.garmin_cancellazioni_da_revocare(p_limite integer)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('user_id', x.user_id, 'richiesta_il', x.richiesta)
                            order by x.richiesta), '[]'::jsonb) into v
    from (
      select c.user_id, pc.data_deletion_requested_at as richiesta
        from garmin_privato.connessioni c
        join public.privacy_consents pc on pc.user_id = c.user_id
       where pc.data_deletion_requested_at is not null
         and pc.data_deletion_completed_at is null
         and c.stato in ('attiva', 'scollegamento_in_corso', 'scollegamento_incerto', 'revocata')
       order by pc.data_deletion_requested_at
       limit p_limite
    ) x;
  return jsonb_build_object('esito', 'ok', 'utenti', v);
end;
$$;

-- ── Privilegi delle funzioni ────────────────────────────────────────────────
-- Postgres concede EXECUTE a PUBLIC su ogni funzione nuova e i default
-- privileges di Supabase lo concedono anche ad anon e authenticated: si
-- revoca tutto e si concede solo a service_role.
do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
      from pg_catalog.pg_proc p
      join pg_catalog.pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname like 'garmin\_%'
  loop
    execute pg_catalog.format('revoke all on function %s from public, anon, authenticated', f);
    execute pg_catalog.format('grant execute on function %s to service_role', f);
  end loop;
end
$$;

-- ── Postcondizione: nessun accesso per anon/authenticated ──────────────────
do $$
declare
  v_falle integer;
begin
  select count(*) into v_falle
    from (values ('anon'), ('authenticated')) as ruolo(nome)
   cross join lateral (
     select 1 where pg_catalog.has_schema_privilege(ruolo.nome, 'garmin_privato', 'USAGE')
     union all
     select 1 from pg_catalog.pg_class c
       join pg_catalog.pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'garmin_privato' and c.relkind = 'r'
        and pg_catalog.has_table_privilege(ruolo.nome, c.oid,
              'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
     union all
     select 1 from pg_catalog.pg_proc p
       join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname like 'garmin\_%'
        and pg_catalog.has_function_privilege(ruolo.nome, p.oid, 'EXECUTE')
   ) falla;

  if v_falle <> 0 then
    raise exception 'GARMIN-01: % privilegi residui per anon/authenticated', v_falle;
  end if;
end
$$;
