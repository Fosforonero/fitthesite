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
-- Nessuna funzione, nessun trigger, nessuna estensione: gen_random_uuid() e'
-- in pg_catalog da PG13 (produzione: 17.6). Le operazioni atomiche del
-- contratto sono UPDATE condizionati singoli, eseguiti da lib/polar/store-supabase.ts.
--
-- Cancellazione dell'account: `on delete cascade` da auth.users toglie le
-- righe (delete_current_user e gdpr_process_deletions cancellano auth.users).
-- NON deregistra l'utente presso Polar: va fatto prima, con DELETE
-- /api/v1/polar/connection (motivo `cancellazione_account`).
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

-- Indice della chiave esterna (colonna iniziale) e delle letture per stato.
create index polar_transazioni_utente_stato
  on public.polar_transazioni (user_id, stato);

alter table public.polar_connessioni enable row level security;
alter table public.polar_transazioni enable row level security;

-- Nessuna policy. I default privileges di `public` concederebbero tutto ad
-- anon e authenticated: si revoca esplicitamente, e a service_role si concede
-- solo cio' che lo store usa.
revoke all on table public.polar_connessioni from public, anon, authenticated, service_role;
revoke all on table public.polar_transazioni from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.polar_connessioni to service_role;
grant select, insert, update, delete on table public.polar_transazioni to service_role;

comment on table public.polar_connessioni is
  'Polar AccessLink: connessione per proprietario. Solo service role. Token cifrati.';
comment on table public.polar_transazioni is
  'Polar AccessLink: transazioni di collegamento (state e ritorno solo come hash).';
