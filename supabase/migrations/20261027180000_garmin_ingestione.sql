-- GARMIN-02, Incremento B (SOLO LOCALE): ricezione ed elaborazione dei push
-- Garmin (dailies, sleeps, activities) ed eventi d'account (deregistrations,
-- userPermissionsChange).
--
-- COSA C'E' QUI
--   * garmin_privato.ricevute              intestazione di ogni consegna: tipo,
--                                          impronta del corpo, dimensione,
--                                          conteggi. NESSUN dato salute.
--   * garmin_privato.voci                  una voce per utente collegato: il
--                                          frammento grezzo esiste SOLO finche'
--                                          serve a elaborarlo (poi `corpo` = null)
--   * garmin_privato.riepiloghi            riepiloghi normalizzati (campi scelti,
--                                          unita' e ruoli espliciti), una riga per
--                                          identita' di riepilogo
--   * garmin_privato.versioni_alternative  versioni concorrenti di un riepilogo
--                                          quando manca un ordinamento affidabile
--                                          (conflitto conservato, a scadenza)
--
-- REGOLE
--   * Ricevuta durevole PRIMA dell'ACK: `garmin_ing_ricevi` e' un'unica
--     transazione; il backend risponde 200 solo dopo il suo commit.
--   * L'utente si ricava SOLO dall'identita' Garmin di una connessione gia'
--     verificata (Incremento A). Il payload non crea connessioni. Una voce di
--     un utente non collegato non viene salvata; il permesso del tipo si
--     decide all'elaborazione (un cambio permessi in coda va applicato prima).
--   * Ogni voce porta la `generazione` della connessione al momento della
--     ricezione: se all'elaborazione la generazione e' cambiata, la voce si
--     scarta con motivo. Nessuna riattribuzione alla connessione nuova.
--   * Alla chiusura della connessione (scollegamento confermato o non
--     confermabile) e alla deregistrazione Garmin (anche su una connessione
--     gia' revocata per rinnovo rifiutato) i riepiloghi dell'utente si
--     cancellano e `dati_revocati_fino_al` impedisce che una consegna tardiva
--     li ripristini (vedi `garmin_ing_applica`). Al ricollegamento da
--     `revocata` con un account Garmin diverso i riepiloghi del vecchio
--     account si cancellano (trigger revoca_dati_alla_chiusura).
--   * Elaborazione asincrona con lease nel database: una voce presa da un
--     worker morto torna disponibile alla scadenza della lease.
--
-- Accessi: come l'Incremento A. RLS attiva senza policy, privilegi revocati a
-- public/anon/authenticated, funzioni SECURITY INVOKER con search_path vuoto,
-- EXECUTE solo a service_role, postcondizione che fallisce se resta una falla.
--
-- NON applicata al database live. Provata solo su container isolato.

alter table garmin_privato.connessioni
  add column dati_revocati_fino_al timestamptz;

comment on column garmin_privato.connessioni.dati_revocati_fino_al is
  'Istante dell''ultima revoca dei dati (chiusura o deregistrazione): un riepilogo che inizia prima non viene piu'' accettato.';

create table garmin_privato.ricevute (
  id bigint generated always as identity primary key,
  tipo text not null check (
    tipo in ('dailies', 'sleeps', 'activities', 'deregistrations', 'userPermissionsChange')
  ),
  hash_corpo text not null check (hash_corpo ~ '^[0-9a-f]{64}$'),
  dimensione integer not null check (dimensione >= 0),
  ricevuta_il timestamptz not null,
  consegne integer not null default 1 check (consegne >= 1),
  ultima_consegna_il timestamptz not null,
  voci_totali integer not null check (voci_totali >= 0),
  voci_accodate integer not null check (voci_accodate >= 0),
  -- motivo -> conteggio (solo codici, mai valori)
  voci_scartate jsonb not null default '{}'::jsonb
);

-- Deduplica per impronta del corpo, ma NON per le deregistrazioni: il loro
-- corpo contiene solo l'ID Garmin, quindi due revoche distinte dello stesso
-- account (per esempio la conferma della nostra DELETE e, dopo un
-- ricollegamento, la revoca da Garmin Connect) hanno gli stessi byte. La
-- seconda non deve sparire come «duplicata»: una deregistrazione ripetuta
-- e' gia' idempotente nella macchina a stati di garmin_ing_applica.
create unique index ricevute_impronta_unica
  on garmin_privato.ricevute (tipo, hash_corpo)
  where tipo <> 'deregistrations';

create table garmin_privato.voci (
  id bigint generated always as identity primary key,
  ricevuta_id bigint not null references garmin_privato.ricevute (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  generazione integer not null check (generazione >= 1),
  tipo text not null check (
    tipo in ('dailies', 'sleeps', 'activities', 'deregistrations', 'userPermissionsChange')
  ),
  corpo jsonb,
  stato text not null default 'in_coda' check (
    stato in ('in_coda', 'in_elaborazione', 'elaborata', 'scartata', 'errore_definitivo')
  ),
  tentativi integer not null default 0 check (tentativi >= 0),
  prossimo_tentativo_il timestamptz not null,
  lease_id uuid,
  lease_scade_il timestamptz,
  esito text check (esito is null or esito ~ '^[a-z_]{1,64}$'),
  ultimo_errore text check (ultimo_errore is null or ultimo_errore ~ '^[a-z_]{1,64}$'),
  creata_il timestamptz not null,
  chiusa_il timestamptz,
  -- Il frammento grezzo vive solo finche' la voce e' aperta (o in errore
  -- definitivo, per un tempo limitato: vedi garmin_ing_pulisci).
  constraint voci_corpo_solo_se_aperta check (
    stato in ('in_coda', 'in_elaborazione', 'errore_definitivo') or corpo is null
  ),
  constraint voci_lease_coerente check (
    (stato = 'in_elaborazione') = (lease_id is not null and lease_scade_il is not null)
  ),
  constraint voci_chiusa_ha_data check (
    stato in ('in_coda', 'in_elaborazione') or chiusa_il is not null
  )
);

create index voci_da_elaborare on garmin_privato.voci (id)
  where stato in ('in_coda', 'in_elaborazione');
create index voci_per_utente on garmin_privato.voci (user_id)
  where stato in ('in_coda', 'in_elaborazione', 'errore_definitivo');
create index voci_per_ricevuta on garmin_privato.voci (ricevuta_id);

create table garmin_privato.riepiloghi (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  generazione integer not null check (generazione >= 1),
  tipo text not null check (tipo in ('dailies', 'sleeps', 'activities')),
  -- Identita' del riepilogo: calendarDate per i dailies, summaryId per sonno e
  -- allenamenti. Resta nel backend: all'app arriva solo `id`.
  chiave text not null check (length(chiave) between 1 and 128),
  inizio_s bigint not null,
  fine_s bigint not null,
  offset_s integer,
  data_fonte date,
  data_riferimento date not null,
  -- Evidenza d'ordine del produttore (solo sonno: finale > provvisorio);
  -- null = nessuna evidenza.
  rango smallint check (rango is null or rango between 1 and 2),
  impronta text not null check (impronta ~ '^[0-9a-f]{64}$'),
  dati jsonb not null,
  voce_id bigint not null,
  in_conflitto boolean not null default false,
  creato_il timestamptz not null,
  aggiornato_il timestamptz not null,
  constraint riepiloghi_finestra check (fine_s >= inizio_s),
  unique (user_id, tipo, chiave)
);

create index riepiloghi_per_data on garmin_privato.riepiloghi (user_id, data_riferimento);
create index riepiloghi_per_inizio on garmin_privato.riepiloghi (user_id, tipo, inizio_s);

create table garmin_privato.versioni_alternative (
  id bigint generated always as identity primary key,
  riepilogo_id uuid not null references garmin_privato.riepiloghi (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  voce_id bigint not null,
  inizio_s bigint not null,
  fine_s bigint not null,
  rango smallint,
  impronta text not null check (impronta ~ '^[0-9a-f]{64}$'),
  dati jsonb not null,
  registrata_il timestamptz not null,
  unique (riepilogo_id, impronta)
);

create index versioni_alternative_per_riepilogo
  on garmin_privato.versioni_alternative (riepilogo_id);

alter table garmin_privato.ricevute enable row level security;
alter table garmin_privato.voci enable row level security;
alter table garmin_privato.riepiloghi enable row level security;
alter table garmin_privato.versioni_alternative enable row level security;

revoke all on garmin_privato.ricevute from public, anon, authenticated;
revoke all on garmin_privato.voci from public, anon, authenticated;
revoke all on garmin_privato.riepiloghi from public, anon, authenticated;
revoke all on garmin_privato.versioni_alternative from public, anon, authenticated;
grant select, insert, update, delete on garmin_privato.ricevute to service_role;
grant select, insert, update, delete on garmin_privato.voci to service_role;
grant select, insert, update, delete on garmin_privato.riepiloghi to service_role;
grant select, insert, update, delete on garmin_privato.versioni_alternative to service_role;

-- ── Revoca dei dati alla chiusura della connessione ─────────────────────────
-- Scatta su OGNI passaggio a `chiusa` (scollegamento confermato, non
-- confermabile, chiusura di una revocata), qualunque funzione lo faccia: le
-- funzioni dell'Incremento A non vanno toccate per ottenerlo.
--
-- Ricollegamento da `revocata` (R7, rinnovo rifiutato: i dati erano rimasti),
-- che garmin_conn_attiva fa senza passare da `chiusa`:
--   * con un account Garmin DIVERSO: i riepiloghi del vecchio account si
--     cancellano e le sue voci aperte si scartano, come alla chiusura. Non
--     si attribuiscono alla connessione nuova e non si confrontano con i suoi
--     riepiloghi (stessa chiave = stesso giorno). `dati_revocati_fino_al` NON
--     avanza: le consegne del vecchio account non si abbinano piu' a questo
--     utente (R1), quindi la barriera R4 toglierebbe solo dati legittimi del
--     nuovo account;
--   * con lo STESSO account: i dati restano (R7), e primo/ultimo dato restano
--     quelli dei riepiloghi presenti invece di tornare a null.
create or replace function garmin_privato.revoca_dati_alla_chiusura()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_quando timestamptz := coalesce(new.chiusa_il, new.aggiornata_il);
  v_primo timestamptz;
  v_ultimo timestamptz;
begin
  if new.stato = 'chiusa' and old.stato is distinct from 'chiusa' then
    delete from garmin_privato.riepiloghi r where r.user_id = new.user_id;
    update garmin_privato.voci v
       set stato = 'scartata', esito = 'connessione_chiusa', corpo = null,
           lease_id = null, lease_scade_il = null, chiusa_il = v_quando
     where v.user_id = new.user_id
       and v.stato in ('in_coda', 'in_elaborazione', 'errore_definitivo');
    new.dati_revocati_fino_al := greatest(
      coalesce(old.dati_revocati_fino_al, '-infinity'::timestamptz), v_quando);
  elsif old.stato = 'revocata' and new.stato = 'attiva' then
    if old.garmin_user_id is distinct from new.garmin_user_id then
      delete from garmin_privato.riepiloghi r where r.user_id = new.user_id;
      update garmin_privato.voci v
         set stato = 'scartata', esito = 'account_garmin_cambiato', corpo = null,
             lease_id = null, lease_scade_il = null, chiusa_il = v_quando
       where v.user_id = new.user_id
         and v.stato in ('in_coda', 'in_elaborazione', 'errore_definitivo');
      new.primo_dato_il := null;
      new.ultimo_dato_il := null;
    else
      select min(r.creato_il), max(r.aggiornato_il) into v_primo, v_ultimo
        from garmin_privato.riepiloghi r where r.user_id = new.user_id;
      if v_primo is not null then
        new.primo_dato_il := coalesce(old.primo_dato_il, v_primo);
        new.ultimo_dato_il := coalesce(old.ultimo_dato_il, v_ultimo);
      end if;
    end if;
  end if;
  return new;
end;
$$;

revoke all on function garmin_privato.revoca_dati_alla_chiusura() from public, anon, authenticated;

create trigger connessioni_revoca_dati_alla_chiusura
  before update of stato, garmin_user_id on garmin_privato.connessioni
  for each row execute function garmin_privato.revoca_dati_alla_chiusura();

-- ── Ricezione (prima dell'ACK) ──────────────────────────────────────────────
-- Un'unica transazione: intestazione + voci. `p_voci` arriva gia' diviso per
-- utente dal backend: [{ "garmin_user_id": "...", "corpo": {...} }]. Una voce
-- di un utente senza connessione attiva NON viene salvata (solo il
-- conteggio). Lo stesso corpo consegnato di nuovo (stessa impronta) conta
-- come consegna ripetuta e non genera voci, salvo le deregistrazioni (vedi
-- ricevute_impronta_unica).
--
-- Il permesso del tipo NON si decide qui: un userPermissionsChange che
-- concede il permesso puo' essere ancora in coda quando arriva il push che
-- lo usa, e Garmin non ritenta dopo il 200. Si decide in garmin_ing_applica,
-- dove l'ordine per id applica prima il cambio arrivato prima; senza
-- permesso la voce si scarta li' e il frammento si cancella.
--
-- Deregistrazioni: valgono anche gli stati di scollegamento (una conferma
-- puo' chiudere uno scollegamento incerto) e `revocata` (rinnovo rifiutato
-- prima che il worker veda la revoca del consenso: i dati vanno cancellati
-- comunque, R5). Lo stesso ID Garmin puo' avere piu' connessioni non attive
-- (utenti diversi, in tempi diversi): ognuna riceve la sua voce.
create or replace function public.garmin_ing_ricevi(
  p_tipo text,
  p_hash text,
  p_dimensione integer,
  p_voci jsonb,
  p_scartate jsonb,
  p_ora timestamptz
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id bigint;
  v_voce jsonb;
  v_user uuid;
  v_gen integer;
  v_stati text[] := case when p_tipo = 'deregistrations'
                         then array['attiva', 'scollegamento_in_corso', 'scollegamento_incerto', 'revocata']
                         else array['attiva'] end;
  v_accodate integer := 0;
  v_scartate jsonb := coalesce(p_scartate, '{}'::jsonb);
  v_n integer;
  v_totali integer;
begin
  if p_tipo not in ('dailies', 'sleeps', 'activities', 'deregistrations', 'userPermissionsChange') then
    raise exception 'garmin_ing_ricevi: tipo non ammesso';
  end if;
  if jsonb_typeof(p_voci) is distinct from 'array' or jsonb_typeof(v_scartate) <> 'object' then
    raise exception 'garmin_ing_ricevi: forma non ammessa';
  end if;

  select jsonb_array_length(p_voci) + coalesce(sum((e.value)::integer), 0)
    into v_totali from jsonb_each_text(v_scartate) e;

  insert into garmin_privato.ricevute
    (tipo, hash_corpo, dimensione, ricevuta_il, ultima_consegna_il, voci_totali, voci_accodate)
  values (p_tipo, p_hash, p_dimensione, p_ora, p_ora, v_totali, 0)
  on conflict (tipo, hash_corpo) where tipo <> 'deregistrations' do nothing
  returning id into v_id;

  if v_id is null then
    update garmin_privato.ricevute r
       set consegne = r.consegne + 1,
           ultima_consegna_il = greatest(r.ultima_consegna_il, p_ora)
     where r.tipo = p_tipo and r.hash_corpo = p_hash
    returning r.id into v_id;
    return jsonb_build_object('esito', 'duplicata', 'ricevuta_id', v_id, 'accodate', 0,
                              'scartate', '{}'::jsonb);
  end if;

  for v_voce in select x.value from jsonb_array_elements(p_voci) x loop
    v_n := 0;
    -- Per i tipi di dati c'e' al massimo una connessione attiva per ID Garmin
    -- (connessioni_garmin_user_unico); per le deregistrazioni possono essere
    -- piu' d'una (stati non attivi), in ordine deterministico.
    for v_user, v_gen in
      select c.user_id, c.generazione
        from garmin_privato.connessioni c
       where c.garmin_user_id = (v_voce ->> 'garmin_user_id')
         and c.stato = any (v_stati)
       order by c.user_id
    loop
      insert into garmin_privato.voci
        (ricevuta_id, user_id, generazione, tipo, corpo, stato, prossimo_tentativo_il, creata_il)
      values (v_id, v_user, v_gen, p_tipo, v_voce -> 'corpo', 'in_coda', p_ora, p_ora);
      v_n := v_n + 1;
    end loop;

    if v_n = 0 then
      v_scartate := jsonb_set(v_scartate, array['utente_non_collegato'],
        to_jsonb(coalesce((v_scartate ->> 'utente_non_collegato')::integer, 0) + 1));
    end if;
    v_accodate := v_accodate + v_n;
  end loop;

  update garmin_privato.ricevute r
     set voci_accodate = v_accodate, voci_scartate = v_scartate
   where r.id = v_id;

  return jsonb_build_object('esito', 'accodata', 'ricevuta_id', v_id,
                            'accodate', v_accodate, 'scartate', v_scartate);
end;
$$;

-- ── Presa in carico con lease ───────────────────────────────────────────────
-- SKIP LOCKED: due worker non prendono la stessa voce. Una voce con lease
-- scaduta (worker morto o riavviato) torna disponibile; se ha gia' esaurito i
-- tentativi passa a errore definitivo invece di girare per sempre.
create or replace function public.garmin_ing_prendi(
  p_lease uuid,
  p_ora timestamptz,
  p_lease_s integer,
  p_limite integer,
  p_max_tentativi integer
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_voci jsonb;
  v_esaurite integer;
begin
  if p_lease_s < 1 or p_limite < 1 or p_limite > 500 or p_max_tentativi < 1 then
    raise exception 'garmin_ing_prendi: parametri non ammessi';
  end if;

  with esaurite as (
    select v.id from garmin_privato.voci v
     where v.stato = 'in_elaborazione' and v.lease_scade_il <= p_ora
       and v.tentativi >= p_max_tentativi
     for update skip locked
  )
  update garmin_privato.voci v
     set stato = 'errore_definitivo', lease_id = null, lease_scade_il = null,
         ultimo_errore = 'lease_scaduta', chiusa_il = p_ora
    from esaurite e
   where v.id = e.id;
  get diagnostics v_esaurite = row_count;

  with scelte as (
    select v.id from garmin_privato.voci v
     where (v.stato = 'in_coda' and v.prossimo_tentativo_il <= p_ora)
        or (v.stato = 'in_elaborazione' and v.lease_scade_il <= p_ora)
     order by v.id
     limit p_limite
     for update skip locked
  ), prese as (
    update garmin_privato.voci v
       set stato = 'in_elaborazione', lease_id = p_lease,
           lease_scade_il = p_ora + make_interval(secs => p_lease_s),
           tentativi = v.tentativi + 1
      from scelte s
     where v.id = s.id
    returning v.id, v.tipo, v.corpo, v.tentativi
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', p.id, 'tipo', p.tipo, 'corpo', p.corpo, 'tentativi', p.tentativi)
           order by p.id), '[]'::jsonb)
    into v_voci from prese p;

  return jsonb_build_object('esito', 'ok', 'voci', v_voci, 'esaurite', v_esaurite);
end;
$$;

-- ── Errore di elaborazione: nuovo tentativo o errore definitivo ─────────────
create or replace function public.garmin_ing_fallisci(
  p_voce_id bigint,
  p_lease uuid,
  p_ora timestamptz,
  p_errore text,
  p_ritardo_s integer,
  p_max_tentativi integer
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_stato text;
begin
  update garmin_privato.voci v
     set stato = case when v.tentativi >= p_max_tentativi then 'errore_definitivo' else 'in_coda' end,
         lease_id = null, lease_scade_il = null, ultimo_errore = p_errore,
         prossimo_tentativo_il = p_ora + make_interval(secs => greatest(p_ritardo_s, 0)),
         chiusa_il = case when v.tentativi >= p_max_tentativi then p_ora end
   where v.id = p_voce_id and v.lease_id = p_lease and v.stato = 'in_elaborazione'
  returning v.stato into v_stato;

  if v_stato is null then
    return jsonb_build_object('esito', 'lease_persa');
  end if;
  return jsonb_build_object('esito', 'ok', 'stato', v_stato);
end;
$$;

-- ── Applicazione di una voce (una transazione per voce) ─────────────────────
-- `p_norm` e' prodotto dal normalizzatore del backend:
--   { "esito": "rifiutata", "motivo": "<codice>" }
--   { "esito": "ok", "genere": "riepilogo", "tipo", "chiave", "inizio_s",
--     "fine_s", "offset_s", "data_fonte", "data_riferimento", "rango",
--     "impronta", "dati" }
--   { "esito": "ok", "genere": "deregistrazione" }
--   { "esito": "ok", "genere": "permessi", "permessi": [...], "cambio_s": n }
--
-- Decisione su un riepilogo gia' presente (nessun contatore di revisione
-- inventato: si usa solo cio' che la fonte rende confrontabile):
--   1. stessa impronta                          -> duplicato (nessun cambio)
--   2. uguale a una versione alternativa        -> duplicato (nessun cambio)
--   3. ranghi entrambi noti e diversi (sonno)   -> vince il rango maggiore
--   4. finestra che contiene strettamente       -> sostituisce
--   5. finestra contenuta strettamente          -> superata (non salvata)
--   6. altrimenti (stessa finestra, dati diversi; finestre incrociate)
--      -> CONFLITTO: si applica la consegna arrivata dopo (ordine della voce,
--         non dell'elaborazione) e l'altra resta come alternativa, con
--         `in_conflitto = true`. Nessun dato valido perso in silenzio; le
--         alternative hanno scadenza (garmin_ing_pulisci).
-- Primo/ultimo dato della connessione cambiano SOLO quando la versione
-- applicata cambia davvero (nuovo, sostituisce, conflitto applicato).
create or replace function public.garmin_ing_applica(
  p_voce_id bigint,
  p_lease uuid,
  p_ora timestamptz,
  p_norm jsonb
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid;
  v garmin_privato.voci%rowtype;
  c garmin_privato.connessioni%rowtype;
  r garmin_privato.riepiloghi%rowtype;
  v_genere text := p_norm ->> 'genere';
  v_finale text := 'elaborata';
  v_dec text;
  v_applicata boolean := false;
  v_permesso text;
  v_stati_ok text[];
  n_tipo text;
  n_chiave text;
  n_inizio bigint;
  n_fine bigint;
  n_rango smallint;
  n_impronta text;
  n_cambio timestamptz;
begin
  select vv.user_id into v_user from garmin_privato.voci vv where vv.id = p_voce_id;
  if v_user is null then
    return jsonb_build_object('esito', 'lease_persa');
  end if;

  -- Ordine dei lock: connessione, poi voce. La chiusura (trigger) tocca la
  -- connessione e poi le voci: stesso ordine, nessuno stallo.
  select * into c from garmin_privato.connessioni cc where cc.user_id = v_user for update;
  select * into v from garmin_privato.voci vv where vv.id = p_voce_id for update;
  if v.stato is distinct from 'in_elaborazione' or v.lease_id is distinct from p_lease then
    return jsonb_build_object('esito', 'lease_persa');
  end if;

  v_stati_ok := case when v.tipo = 'deregistrations'
                     then array['attiva', 'scollegamento_in_corso', 'scollegamento_incerto', 'revocata']
                     else array['attiva'] end;

  <<decidi>>
  begin
    if p_norm ->> 'esito' = 'rifiutata' then
      v_finale := 'scartata';
      v_dec := case when (p_norm ->> 'motivo') ~ '^[a-z_]{1,64}$' then p_norm ->> 'motivo'
                    else 'voce_non_valida' end;
      exit decidi;
    end if;

    if c.user_id is null or c.generazione <> v.generazione or not (c.stato = any (v_stati_ok)) then
      v_finale := 'scartata';
      v_dec := 'generazione_non_attiva';
      exit decidi;
    end if;

    -- ── Eventi d'account ──
    if v_genere = 'deregistrazione' and v.tipo = 'deregistrations' then
      if c.stato = 'attiva' then
        delete from garmin_privato.riepiloghi rr where rr.user_id = v_user;
        update garmin_privato.voci vv
           set stato = 'scartata', esito = 'connessione_revocata', corpo = null,
               lease_id = null, lease_scade_il = null, chiusa_il = p_ora
         where vv.user_id = v_user and vv.id <> p_voce_id
           and vv.stato in ('in_coda', 'in_elaborazione', 'errore_definitivo');
        update garmin_privato.connessioni cc
           set stato = 'revocata', access_cifrato = null, refresh_cifrato = null,
               lease_id = null, lease_scade_il = null, chiusa_il = p_ora,
               ultimo_errore = 'riautorizzazione_necessaria', aggiornata_il = p_ora,
               dati_revocati_fino_al = greatest(
                 coalesce(cc.dati_revocati_fino_al, '-infinity'::timestamptz), p_ora)
         where cc.user_id = v_user;
        v_dec := 'connessione_revocata';
      elsif c.stato = 'revocata' then
        -- Gia' revocata per un rinnovo rifiutato (R7, dati rimasti): la
        -- revoca del consenso cancella i dati come su una connessione attiva,
        -- qualunque sia l'ordine dei due eventi. Lo stato resta `revocata`.
        delete from garmin_privato.riepiloghi rr where rr.user_id = v_user;
        update garmin_privato.voci vv
           set stato = 'scartata', esito = 'connessione_revocata', corpo = null,
               lease_id = null, lease_scade_il = null, chiusa_il = p_ora
         where vv.user_id = v_user and vv.id <> p_voce_id
           and vv.stato in ('in_coda', 'in_elaborazione', 'errore_definitivo');
        update garmin_privato.connessioni cc
           set ultimo_errore = 'riautorizzazione_necessaria', aggiornata_il = p_ora,
               dati_revocati_fino_al = greatest(
                 coalesce(cc.dati_revocati_fino_al, '-infinity'::timestamptz), p_ora)
         where cc.user_id = v_user;
        v_dec := 'connessione_revocata';
      elsif c.stato = 'scollegamento_incerto' then
        -- Garmin conferma la deregistrazione che la nostra revoca non aveva
        -- potuto confermare: si chiude (il trigger cancella i dati).
        update garmin_privato.connessioni cc
           set stato = 'chiusa', generazione = cc.generazione + 1, chiusa_il = p_ora,
               access_cifrato = null, refresh_cifrato = null,
               lease_id = null, lease_scade_il = null, ultimo_errore = null,
               aggiornata_il = p_ora
         where cc.user_id = v_user;
        v_dec := 'scollegamento_confermato_da_garmin';
      else
        -- Revoca in volo: si riprova dopo, quando il suo esito e' scritto.
        v_finale := 'in_coda';
        v_dec := 'rinviata_scollegamento_in_volo';
      end if;
      exit decidi;
    end if;

    if v_genere = 'permessi' and v.tipo = 'userPermissionsChange' then
      n_cambio := to_timestamp((p_norm ->> 'cambio_s')::double precision);
      if n_cambio > p_ora + interval '1 day' then
        v_finale := 'scartata';
        v_dec := 'istante_non_plausibile';
      elsif c.permessi_verificati_il is null or n_cambio > c.permessi_verificati_il then
        update garmin_privato.connessioni cc
           set permessi = array(select jsonb_array_elements_text(p_norm -> 'permessi')),
               permessi_verificati_il = n_cambio, aggiornata_il = p_ora
         where cc.user_id = v_user;
        v_dec := 'permessi_aggiornati';
      else
        v_dec := 'permessi_superati';
      end if;
      exit decidi;
    end if;

    if v_genere is distinct from 'riepilogo' then
      v_finale := 'scartata';
      v_dec := 'genere_incoerente';
      exit decidi;
    end if;

    -- ── Riepiloghi ──
    n_tipo := p_norm ->> 'tipo';
    if n_tipo is distinct from v.tipo then
      v_finale := 'scartata';
      v_dec := 'tipo_incoerente';
      exit decidi;
    end if;
    v_permesso := case when n_tipo = 'activities' then 'ACTIVITY_EXPORT' else 'HEALTH_EXPORT' end;
    if not (v_permesso = any (c.permessi)) then
      v_finale := 'scartata';
      v_dec := 'permesso_assente';
      exit decidi;
    end if;

    n_chiave := p_norm ->> 'chiave';
    n_inizio := (p_norm ->> 'inizio_s')::bigint;
    n_fine := (p_norm ->> 'fine_s')::bigint;
    n_rango := (p_norm ->> 'rango')::smallint;
    n_impronta := p_norm ->> 'impronta';

    if c.dati_revocati_fino_al is not null and to_timestamp(n_inizio) < c.dati_revocati_fino_al then
      v_finale := 'scartata';
      v_dec := 'precede_revoca';
      exit decidi;
    end if;

    select * into r from garmin_privato.riepiloghi rr
     where rr.user_id = v_user and rr.tipo = n_tipo and rr.chiave = n_chiave
     for update;
    if r.id is null and n_tipo = 'sleeps' then
      -- Per la fonte un aggiornamento ha stesso tipo e stesso inizio.
      select * into r from garmin_privato.riepiloghi rr
       where rr.user_id = v_user and rr.tipo = 'sleeps' and rr.inizio_s = n_inizio
       order by rr.creato_il, rr.id limit 1
       for update;
    end if;

    if r.id is null then
      insert into garmin_privato.riepiloghi
        (user_id, generazione, tipo, chiave, inizio_s, fine_s, offset_s, data_fonte,
         data_riferimento, rango, impronta, dati, voce_id, in_conflitto, creato_il, aggiornato_il)
      values
        (v_user, v.generazione, n_tipo, n_chiave, n_inizio, n_fine,
         (p_norm ->> 'offset_s')::integer, (p_norm ->> 'data_fonte')::date,
         (p_norm ->> 'data_riferimento')::date, n_rango, n_impronta, p_norm -> 'dati',
         p_voce_id, false, p_ora, p_ora);
      v_dec := 'nuovo';
      v_applicata := true;
      exit decidi;
    end if;

    if r.impronta = n_impronta then
      v_dec := 'duplicato';
      exit decidi;
    end if;
    if exists (select 1 from garmin_privato.versioni_alternative a
                where a.riepilogo_id = r.id and a.impronta = n_impronta) then
      v_dec := 'duplicato_alternativa';
      exit decidi;
    end if;

    if r.rango is not null and n_rango is not null and r.rango <> n_rango then
      v_dec := case when n_rango > r.rango then 'sostituisce' else 'superata' end;
    elsif n_inizio <= r.inizio_s and n_fine >= r.fine_s
          and (n_inizio < r.inizio_s or n_fine > r.fine_s) then
      v_dec := 'sostituisce';
    elsif n_inizio >= r.inizio_s and n_fine <= r.fine_s
          and (n_inizio > r.inizio_s or n_fine < r.fine_s) then
      v_dec := 'superata';
    elsif p_voce_id > r.voce_id then
      v_dec := 'conflitto_applicata';
    else
      v_dec := 'conflitto_conservata';
    end if;

    if v_dec = 'superata' then
      exit decidi;
    end if;

    if v_dec = 'conflitto_conservata' then
      insert into garmin_privato.versioni_alternative
        (riepilogo_id, user_id, voce_id, inizio_s, fine_s, rango, impronta, dati, registrata_il)
      values (r.id, v_user, p_voce_id, n_inizio, n_fine, n_rango, n_impronta, p_norm -> 'dati', p_ora)
      on conflict (riepilogo_id, impronta) do nothing;
      update garmin_privato.riepiloghi rr set in_conflitto = true where rr.id = r.id;
    else
      if v_dec = 'conflitto_applicata' then
        insert into garmin_privato.versioni_alternative
          (riepilogo_id, user_id, voce_id, inizio_s, fine_s, rango, impronta, dati, registrata_il)
        values (r.id, v_user, r.voce_id, r.inizio_s, r.fine_s, r.rango, r.impronta, r.dati, p_ora)
        on conflict (riepilogo_id, impronta) do nothing;
      else
        -- Sostituzione: cadono le alternative che la nuova versione supera
        -- con le stesse regole (rango minore o finestra contenuta).
        delete from garmin_privato.versioni_alternative a
         where a.riepilogo_id = r.id
           and ((a.rango is not null and n_rango is not null and a.rango < n_rango)
             or (a.inizio_s >= n_inizio and a.fine_s <= n_fine));
      end if;

      update garmin_privato.riepiloghi rr
         set generazione = v.generazione, chiave = n_chiave, inizio_s = n_inizio, fine_s = n_fine,
             offset_s = (p_norm ->> 'offset_s')::integer,
             data_fonte = (p_norm ->> 'data_fonte')::date,
             data_riferimento = (p_norm ->> 'data_riferimento')::date,
             rango = n_rango, impronta = n_impronta, dati = p_norm -> 'dati',
             voce_id = p_voce_id, aggiornato_il = p_ora
       where rr.id = r.id;
      update garmin_privato.riepiloghi rr
         set in_conflitto = exists (select 1 from garmin_privato.versioni_alternative a
                                     where a.riepilogo_id = r.id)
       where rr.id = r.id;
      v_applicata := true;
    end if;

    -- Al massimo tre alternative per riepilogo: le piu' recenti per arrivo.
    delete from garmin_privato.versioni_alternative a
     where a.riepilogo_id = r.id
       and a.id not in (select b.id from garmin_privato.versioni_alternative b
                         where b.riepilogo_id = r.id order by b.voce_id desc limit 3);
  end decidi;

  update garmin_privato.voci vv
     set stato = v_finale, esito = v_dec,
         corpo = case when v_finale = 'in_coda' then vv.corpo end,
         lease_id = null, lease_scade_il = null,
         chiusa_il = case when v_finale = 'in_coda' then null else p_ora end,
         prossimo_tentativo_il = case when v_finale = 'in_coda'
                                      then p_ora + interval '60 seconds'
                                      else vv.prossimo_tentativo_il end
   where vv.id = p_voce_id;

  if v_applicata then
    update garmin_privato.connessioni cc
       set primo_dato_il = coalesce(cc.primo_dato_il, p_ora),
           ultimo_dato_il = p_ora, aggiornata_il = p_ora
     where cc.user_id = v_user;
  end if;

  return jsonb_build_object('esito', 'ok', 'stato', v_finale, 'decisione', v_dec,
                            'applicata', v_applicata);
end;
$$;

-- ── Conservazione minima ────────────────────────────────────────────────────
-- Politica (proposta, i valori arrivano dal backend e vanno approvati):
--   * frammento grezzo di una voce elaborata o scartata: cancellato SUBITO
--     (garmin_ing_applica);
--   * frammento grezzo in errore definitivo: al massimo p_errori_s;
--   * metadati di voci chiuse e intestazioni delle ricevute: p_metadati_s;
--   * versioni alternative dei conflitti: p_alternative_s.
create or replace function public.garmin_ing_pulisci(
  p_ora timestamptz,
  p_metadati_s integer,
  p_errori_s integer,
  p_alternative_s integer
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  n_corpi integer;
  n_voci integer;
  n_ricevute integer;
  n_alternative integer;
begin
  if p_metadati_s < 3600 or p_errori_s < 3600 or p_alternative_s < 3600 then
    raise exception 'garmin_ing_pulisci: conservazione troppo breve';
  end if;

  update garmin_privato.voci v set corpo = null
   where v.stato = 'errore_definitivo' and v.corpo is not null
     and v.chiusa_il <= p_ora - make_interval(secs => p_errori_s);
  get diagnostics n_corpi = row_count;

  delete from garmin_privato.voci v
   where v.stato in ('elaborata', 'scartata', 'errore_definitivo')
     and v.corpo is null
     and v.chiusa_il <= p_ora - make_interval(secs => p_metadati_s);
  get diagnostics n_voci = row_count;

  delete from garmin_privato.ricevute r
   where r.ultima_consegna_il <= p_ora - make_interval(secs => p_metadati_s)
     and not exists (select 1 from garmin_privato.voci v where v.ricevuta_id = r.id);
  get diagnostics n_ricevute = row_count;

  delete from garmin_privato.versioni_alternative a
   where a.registrata_il <= p_ora - make_interval(secs => p_alternative_s);
  get diagnostics n_alternative = row_count;

  return jsonb_build_object('esito', 'ok', 'corpi_cancellati', n_corpi, 'voci_cancellate', n_voci,
                            'ricevute_cancellate', n_ricevute, 'alternative_cancellate', n_alternative);
end;
$$;

-- ── Lettura per l'app (route autenticata, proprietario = JWT) ──────────────
-- Restituisce i riepiloghi dell'utente nell'intervallo di date di
-- riferimento (massimo 31 giorni). La `chiave` (identificativo Garmin del
-- riepilogo) serve solo al backend per risolvere i genitori: la route non la
-- inoltra all'app.
create or replace function public.garmin_dati_leggi(
  p_owner uuid,
  p_dal date,
  p_al date
) returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v jsonb;
begin
  if p_al < p_dal or p_al - p_dal > 30 then
    raise exception 'garmin_dati_leggi: intervallo non ammesso';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', r.id, 'tipo', r.tipo, 'generazione', r.generazione,
           'inizio_s', r.inizio_s, 'fine_s', r.fine_s, 'offset_s', r.offset_s,
           'data_fonte', r.data_fonte, 'data_riferimento', r.data_riferimento,
           'dati', r.dati, 'in_conflitto', r.in_conflitto,
           'alternative', (select count(*) from garmin_privato.versioni_alternative a
                            where a.riepilogo_id = r.id),
           'genitore_id', case when r.tipo = 'activities' and r.dati ? 'genitoreChiave' then
                            (select p.id from garmin_privato.riepiloghi p
                              where p.user_id = r.user_id and p.tipo = 'activities'
                                and p.chiave = r.dati ->> 'genitoreChiave') end,
           'creato_il', r.creato_il, 'aggiornato_il', r.aggiornato_il)
           order by r.data_riferimento, r.inizio_s, r.id), '[]'::jsonb)
    into v
    from garmin_privato.riepiloghi r
   where r.user_id = p_owner and r.data_riferimento between p_dal and p_al;

  return jsonb_build_object('esito', 'ok', 'riepiloghi', v);
end;
$$;

-- ── Privilegi delle funzioni ────────────────────────────────────────────────
do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
      from pg_catalog.pg_proc p
      join pg_catalog.pg_namespace n on n.oid = p.pronamespace
     where (n.nspname = 'public' and p.proname like 'garmin\_%')
        or n.nspname = 'garmin_privato'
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
      where n.nspname = 'garmin_privato' and c.relkind in ('r', 'S')
        and (pg_catalog.has_table_privilege(ruolo.nome, c.oid,
              'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
          or (c.relkind = 'S' and pg_catalog.has_sequence_privilege(ruolo.nome, c.oid, 'USAGE, SELECT, UPDATE')))
     union all
     select 1 from pg_catalog.pg_proc p
       join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where ((n.nspname = 'public' and p.proname like 'garmin\_%') or n.nspname = 'garmin_privato')
        and pg_catalog.has_function_privilege(ruolo.nome, p.oid, 'EXECUTE')
   ) falla;

  if v_falle <> 0 then
    raise exception 'GARMIN-02: % privilegi residui per anon/authenticated', v_falle;
  end if;
end
$$;
