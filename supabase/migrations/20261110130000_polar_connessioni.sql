-- ============================================================================
-- Polar AccessLink: custodia dei token e transazioni di collegamento.
--
-- Nasce dalla proposta 20261103180000_polar_connessioni_PROPOSTA_non_applicata.sql
-- (3/11/2026, solo sui rami claude/polar-backend-3nov e
-- claude/provider-integrazione-sito-7nov, mai su main), con tre correzioni:
--   1. niente `begin;`/`commit;` nudi (guardrail integrazione-190/21: una
--      migration deve essere corretta sia in autocommit sia dentro una
--      transazione esterna);
--   2. privilegi revocati anche a PUBLIC e concessi a service_role in modo
--      esplicito e minimo (select, insert, update, delete): i default
--      privileges di produzione su `public` danno arwdDxtm ad anon e
--      authenticated (letti in sola lettura il 10/11/2026 da pg_default_acl);
--   3. versione successiva all'ultima registrata in produzione
--      (20261028172933, letta il 10/11/2026) e all'ultima del ramo.
--
-- PRINCIPI (contratto POLAR-RICHIESTA-CONTRATTO-BACKEND-27OTT, sez. 2, 5, 6.4, 6.5, 8)
--  - RLS attiva e NESSUNA policy: i client dell'app non leggono ne' scrivono
--    queste tabelle, nemmeno le proprie righe. Solo il backend, con la
--    service role (che in Supabase ha BYPASSRLS).
--  - token e identificativo Polar stanno CIFRATI dal backend (AES-256-GCM, AAD
--    proprietario+scopo, chiave POLAR_TOKEN_ENC_KEY solo in ambiente): qui ci
--    sono testi cifrati, mai chiari.
--  - `state` e `ritorno` esistono solo come hash SHA-256.
--  - un account Polar attivo appartiene a un solo proprietario (indice parziale).
--
-- Nessuna estensione: gen_random_uuid() e' in pg_catalog da PG13 (produzione:
-- 17.6). Le operazioni atomiche del contratto sono UPDATE condizionati singoli,
-- eseguiti da lib/polar/store-supabase.ts. Una sola funzione, trigger, in
-- fondo al file (11/11/2026).
--
-- Cancellazione dell'account: `on delete cascade` da auth.users toglie le
-- righe (delete_current_user e gdpr_process_deletions cancellano auth.users).
-- La revoca presso Polar non si perde: il trigger in fondo al file la accoda
-- in polar_revoche_pendenti prima che la riga sparisca.
--
-- Rollback: supabase/rollback/20261110130000_polar_connessioni_rollback.sql
-- ============================================================================

create table public.polar_connessioni (
  user_id uuid primary key references auth.users (id) on delete cascade,
  stato text not null check (stato in (
    'non_collegato', 'collegato', 'permessi_parziali', 'scaduto',
    'scollegamento_in_corso', 'scollegamento_incerto', 'revocato'
  )),
  -- +1 a ogni collegamento riuscito e a ogni scollegamento: non si azzera mai.
  generazione integer not null default 0 check (generazione >= 0),
  -- impronta opaca (HMAC) dell'account Polar: NON x_user_id, NON member-id.
  account_ref text,
  token_cifrato text,
  polar_user_id_cifrato text,
  -- identificativo opaco generato dal backend e registrato su AccessLink.
  member_id text,
  collegato_il timestamptz,
  scadenza_collegamento_il timestamptz,
  scollegamento_iniziato_il timestamptz,
  primo_dato_ricevuto_il timestamptz,
  ultimo_dato_valido_il timestamptz,
  ultima_lettura_riuscita_il timestamptz,
  ultimo_tentativo_il timestamptz,
  -- codice stabile, mai testo di Polar.
  ultimo_errore text,
  aggiornato_il timestamptz not null default now()
);

-- RLS e privilegi SUBITO dopo la creazione (revisione R9): se il file girasse
-- in autocommit e si fermasse piu' avanti, la tabella non resterebbe mai con i
-- default privileges di `public` (arwdDxtm ad anon e authenticated) ne' senza
-- RLS. Nessuna policy; a service_role solo cio' che lo store usa.
alter table public.polar_connessioni enable row level security;
revoke all on table public.polar_connessioni from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.polar_connessioni to service_role;

-- Un account Polar attivo per un solo proprietario (contratto, sezione 8).
create unique index polar_connessioni_account_attivo
  on public.polar_connessioni (account_ref)
  where account_ref is not null
    and stato in ('collegato', 'permessi_parziali', 'scaduto',
                  'scollegamento_in_corso', 'scollegamento_incerto');

create table public.polar_transazioni (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  state_hash text not null unique,
  stato text not null check (stato in (
    'in_attesa', 'autorizzata', 'rifiutata', 'consumata',
    'superata', 'scaduta', 'fallita'
  )),
  scade_il timestamptz not null,
  -- codice di autorizzazione cifrato, custodito e NON scambiato fino a `complete`.
  codice_cifrato text,
  ritorno_hash text unique,
  -- fine della finestra di completamento (al piu' scade_il).
  valido_fino_a timestamptz,
  creato_il timestamptz not null default now()
);

-- RLS e privilegi subito (R9), come sopra.
alter table public.polar_transazioni enable row level security;
revoke all on table public.polar_transazioni from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.polar_transazioni to service_role;

-- Indice della chiave esterna (colonna iniziale) e delle letture per stato.
create index polar_transazioni_utente_stato
  on public.polar_transazioni (user_id, stato);

-- Al piu' UNA transazione aperta per proprietario (revisione R4, 11/11/2026):
-- due `start` concorrenti non lasciano due autorizzazioni valide; il secondo
-- INSERT fallisce con 23505 e il backend risponde 409 collegamento_in_corso.
create unique index polar_transazioni_una_aperta
  on public.polar_transazioni (user_id)
  where stato in ('in_attesa', 'autorizzata');

comment on table public.polar_connessioni is
  'Polar AccessLink: connessione per proprietario. Solo service role. Token cifrati.';
comment on table public.polar_transazioni is
  'Polar AccessLink: transazioni di collegamento (state e ritorno solo come hash).';

-- ============================================================================
-- Revoca presso Polar quando la riga sparisce (11/11/2026, revisione R3).
--
-- La cancellazione dell'account (public.delete_current_user dall'app,
-- public.gdpr_process_deletions dal cron del sito dopo 24 ore) cancella
-- auth.users: la cascata toglie la riga di polar_connessioni e con essa
-- l'unica copia del token. Senza questa sezione l'utente resterebbe registrato
-- presso Polar per il client FitMesh senza che nessuno possa piu' revocarlo
-- (licenza AccessLink 3.3).
--
-- Il trigger BEFORE DELETE scatta per OGNI cancellazione della riga, cascata
-- compresa, e copia i testi cifrati in una coda SENZA chiave esterna verso
-- auth.users. La coda la svuota il backend (app/api/cron/polar-revoche):
-- DELETE /v3/users/{id} presso Polar e poi cancellazione della voce.
-- gdpr_process_deletions e delete_current_user NON sono modificate.
--
-- Cosa resta nella coda finche' la revoca non e' fatta: user_id in chiaro
-- (serve come AAD per aprire i testi cifrati; l'account non esiste piu') e i
-- due testi cifrati. Nessun dato di salute.
-- ============================================================================

create table public.polar_revoche_pendenti (
  id uuid primary key default gen_random_uuid(),
  -- NESSUNA chiave esterna: la voce deve sopravvivere alla cancellazione
  -- dell'account. Si cancella appena la revoca e' fatta o non e' piu' possibile.
  user_id uuid not null,
  token_cifrato text not null,
  polar_user_id_cifrato text not null,
  tentativi integer not null default 0 check (tentativi >= 0),
  -- codice stabile, mai testo di Polar.
  ultimo_errore text,
  creata_il timestamptz not null default now(),
  ultimo_tentativo_il timestamptz
);

create index polar_revoche_pendenti_creata
  on public.polar_revoche_pendenti (creata_il);

alter table public.polar_revoche_pendenti enable row level security;
revoke all on table public.polar_revoche_pendenti from public, anon, authenticated, service_role;
-- Il backend legge, aggiorna i tentativi e cancella. Le voci le scrive SOLO il trigger.
grant select, update, delete on table public.polar_revoche_pendenti to service_role;

comment on table public.polar_revoche_pendenti is
  'Polar AccessLink: revoche da fare presso Polar dopo la cancellazione di una connessione con token (anche in cascata da auth.users). Solo service role. Token cifrati.';

create schema if not exists private;

-- SECURITY DEFINER: la cascata da auth.users e la DELETE del backend devono
-- poter accodare senza che chi cancella abbia INSERT sulla coda. Funzione
-- trigger: non e' invocabile direttamente. search_path vuoto, nomi qualificati.
create or replace function private.polar_accoda_revoca()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.token_cifrato is not null and old.polar_user_id_cifrato is not null then
    insert into public.polar_revoche_pendenti (user_id, token_cifrato, polar_user_id_cifrato)
    values (old.user_id, old.token_cifrato, old.polar_user_id_cifrato);
  end if;
  return old;
end;
$$;

revoke all on function private.polar_accoda_revoca() from public, anon, authenticated, service_role;

create trigger polar_connessioni_accoda_revoca
  before delete on public.polar_connessioni
  for each row execute function private.polar_accoda_revoca();
