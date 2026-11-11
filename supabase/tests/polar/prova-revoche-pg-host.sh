#!/usr/bin/env bash
# ============================================================================
# Prova della coda di revoca Polar (20261110130000_polar_connessioni.sql,
# sezione dell'11/11/2026) su un PostgreSQL 17 USA-E-GETTA dell'host, senza
# Docker: initdb in una cartella temporanea, solo socket locale, nessuna porta
# TCP, cancellato all'uscita.
#
# NON sostituisce prova-migration-polar.sh (immagine Supabase, PostgREST,
# default privileges di produzione): qui auth.users e i ruoli sono uno stub
# minimo. Prova cio' che dipende solo da Postgres:
#   - cascata da auth.users (come delete_current_user e gdpr_process_deletions)
#     -> la riga sparisce e la voce di revoca nasce, con i testi cifrati;
#   - riga senza token -> nessuna voce;
#   - DELETE diretta come service_role -> voce, senza INSERT sulla coda;
#   - anon/authenticated respinti; service_role non inserisce a mano;
#   - funzione trigger non invocabile;
#   - migration in autocommit e in --single-transaction;
#   - rollback: rifiuta con revoche pendenti, anche fuori da psql senza la
#     GUC (R8); forzato pulisce tutto; postcondizione.
#
# Uso: bash supabase/tests/polar/prova-revoche-pg-host.sh [file-migration]
# Esce 0 solo se tutto e' VERDE.
# ============================================================================
set -uo pipefail
RADICE="$(cd "$(dirname "$0")/../../.." && pwd)"
MIG="${1:-$RADICE/supabase/migrations/20261110130000_polar_connessioni.sql}"
ROLL="$RADICE/supabase/rollback/20261110130000_polar_connessioni_rollback.sql"

for b in initdb pg_ctl psql; do
  command -v "$b" >/dev/null || { echo "SALTATO: $b non trovato nel PATH"; exit 2; }
done
case "$(psql --version)" in *" 17."*) ;; *) echo "SALTATO: serve psql 17 ($(psql --version))"; exit 2;; esac

TMP="$(mktemp -d "${TMPDIR:-/tmp}/polar-revoche.XXXXXX")"
PGDATA="$TMP/dati"
# Il percorso del socket Unix ha un limite di ~103 byte: cartella corta a parte.
SOCK="$(mktemp -d /tmp/polsock.XXXXXX)"
PORTA=$(( 54000 + RANDOM % 900 ))
fine() { pg_ctl -D "$PGDATA" -m immediate stop >/dev/null 2>&1; rm -rf "$TMP" "$SOCK"; }
trap fine EXIT

initdb -D "$PGDATA" -U postgres -A trust --no-sync >"$TMP/initdb.log" 2>&1 || { cat "$TMP/initdb.log"; exit 3; }
pg_ctl -D "$PGDATA" -l "$TMP/pg.log" -o "-k $SOCK -p $PORTA -c listen_addresses=''" -w start >/dev/null || { cat "$TMP/pg.log"; exit 3; }

ROSSI=0
q()  { psql -X -q -h "$SOCK" -p "$PORTA" -U postgres -d prova -v ON_ERROR_STOP=1 "$@"; }
val(){ q -tA -c "$1"; }
ok() { echo "  ok     $1"; }
ko() { echo "  ROSSO  $1"; ROSSI=$((ROSSI+1)); }
atteso() { # descrizione, valore, atteso
  if [ "$2" = "$3" ]; then ok "$1"; else ko "$1 (ottenuto '$2', atteso '$3')"; fi
}
rifiutato() { # descrizione, sql, ruolo
  local out; out="$(q -c "set role $3; $2" 2>&1)"
  if printf '%s' "$out" | grep -q "permission denied\|42501"; then ok "$1"; else ko "$1 -> $out"; fi
}

prepara() {
  psql -X -q -h "$SOCK" -p "$PORTA" -U postgres -d postgres -c "drop database if exists prova" -c "create database prova" >/dev/null
  q <<'SQL'
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if; -- come in Supabase
end $$;
create schema auth;
create table auth.users (id uuid primary key, email text);
grant usage on schema public to anon, authenticated, service_role;
SQL
}

U1=a1000000-0000-0000-0000-000000000001
U2=a2000000-0000-0000-0000-000000000002
U3=a3000000-0000-0000-0000-000000000003

# R9 (statico): in ogni tabella, RLS e revoke vengono PRIMA della creazione
# della tabella successiva (un'interruzione in autocommit non lascia una
# tabella esposta con i default privileges).
r9() {
  awk '
    /^create table public\./ { if (aperta != "" && !(rls && rev)) { print "ESPOSTA " aperta; bad=1 }
                               aperta=$3; rls=0; rev=0; next }
    /enable row level security/ { if (index($0, aperta)) rls=1 }
    /^revoke all on table/      { if (index($0, aperta)) rev=1 }
    END { if (aperta != "" && !(rls && rev)) { print "ESPOSTA " aperta; bad=1 } exit bad }
  ' "$MIG"
}
if out="$(r9)"; then ok "R9: RLS e revoke subito dopo ogni create table"; else ko "R9: $out"; fi

for modo in autocommit transazione; do
  echo "== migration in $modo =="
  prepara
  if [ "$modo" = transazione ]; then
    q --single-transaction -f "$MIG" >/dev/null 2>"$TMP/mig.err" || { ko "migration ($modo): $(cat "$TMP/mig.err")"; continue; }
  else
    q -f "$MIG" >/dev/null 2>"$TMP/mig.err" || { ko "migration ($modo): $(cat "$TMP/mig.err")"; continue; }
  fi
  ok "migration applicata"
  atteso "coda presente" "$(val "select to_regclass('public.polar_revoche_pendenti') is not null")" "t"
  atteso "RLS attiva sulla coda" "$(val "select relrowsecurity from pg_class where oid = 'public.polar_revoche_pendenti'::regclass")" "t"
  atteso "nessuna policy sulla coda" "$(val "select count(*) from pg_policy where polrelid = 'public.polar_revoche_pendenti'::regclass")" "0"
  atteso "nessuna FK dalla coda" "$(val "select count(*) from pg_constraint where conrelid = 'public.polar_revoche_pendenti'::regclass and contype = 'f'")" "0"

  # R9: RLS e privilegi revocati su ogni tabella
  for t in polar_connessioni polar_transazioni polar_revoche_pendenti; do
    atteso "RLS attiva su $t" "$(val "select relrowsecurity from pg_class where oid = 'public.$t'::regclass")" "t"
    rifiutato "anon non legge $t" "select * from public.$t" anon
    rifiutato "authenticated non scrive $t" "delete from public.$t" authenticated
  done

  # R4: al piu' una transazione aperta per proprietario
  q -c "insert into auth.users (id) values ('$U1'), ('$U2'), ('$U3');"
  q -c "insert into public.polar_transazioni (user_id, state_hash, stato, scade_il) values ('$U1', 'h1', 'in_attesa', now() + interval '10 minutes')"
  out="$(q -c "insert into public.polar_transazioni (user_id, state_hash, stato, scade_il) values ('$U1', 'h2', 'in_attesa', now() + interval '10 minutes')" 2>&1)"
  if printf '%s' "$out" | grep -q "polar_transazioni_una_aperta"; then ok "R4: seconda transazione aperta respinta (23505)"; else ko "R4: seconda transazione aperta accettata -> $out"; fi
  q -c "update public.polar_transazioni set stato = 'autorizzata' where state_hash = 'h1'"
  out="$(q -c "insert into public.polar_transazioni (user_id, state_hash, stato, scade_il) values ('$U1', 'h3', 'in_attesa', now() + interval '10 minutes')" 2>&1)"
  if printf '%s' "$out" | grep -q "polar_transazioni_una_aperta"; then ok "R4: anche con l'altra autorizzata, respinta"; else ko "R4: accettata accanto a un'autorizzata -> $out"; fi
  q -c "update public.polar_transazioni set stato = 'superata' where state_hash = 'h1';
        insert into public.polar_transazioni (user_id, state_hash, stato, scade_il) values ('$U1', 'h4', 'in_attesa', now() + interval '10 minutes'),
                                                                                         ('$U2', 'h5', 'in_attesa', now() + interval '10 minutes');" \
    && ok "R4: dopo 'superata' se ne apre una nuova; un altro utente non e' bloccato" || ko "R4: nuova transazione dopo 'superata' respinta"

  q -c "insert into public.polar_connessioni (user_id, stato, generazione, token_cifrato, polar_user_id_cifrato)
        values ('$U1', 'collegato', 1, 'v1.TOKCIFRATO1', 'v1.UIDCIFRATO1'),
               ('$U2', 'non_collegato', 2, null, null),
               ('$U3', 'scollegamento_incerto', 1, 'v1.TOKCIFRATO3', 'v1.UIDCIFRATO3');"

  # 1. cascata da auth.users, come la cancellazione dell'account
  q -c "delete from auth.users where id = '$U1'" || ko "cancellazione dell'account U1 fallita"
  atteso "cascata: riga di U1 sparita" "$(val "select count(*) from public.polar_connessioni where user_id = '$U1'")" "0"
  atteso "cascata: una voce di revoca per U1 con i testi cifrati" \
    "$(val "select count(*) from public.polar_revoche_pendenti where user_id = '$U1' and token_cifrato = 'v1.TOKCIFRATO1' and polar_user_id_cifrato = 'v1.UIDCIFRATO1'")" "1"

  # 2. senza token: niente da revocare
  q -c "delete from auth.users where id = '$U2'" || ko "cancellazione dell'account U2 (senza token) fallita: il trigger non deve mai bloccarla"
  atteso "account U2 cancellato" "$(val "select count(*) from auth.users where id = '$U2'")" "0"
  atteso "senza token: nessuna voce per U2" "$(val "select count(*) from public.polar_revoche_pendenti where user_id = '$U2'")" "0"

  # 3. DELETE diretta del backend come service_role (nessun INSERT sulla coda)
  q -c "set role service_role; delete from public.polar_connessioni where user_id = '$U3';" || ko "DELETE come service_role fallita"
  atteso "service_role cancella: voce per U3 (anche da scollegamento_incerto)" \
    "$(val "select count(*) from public.polar_revoche_pendenti where user_id = '$U3'")" "1"

  # 4. privilegi
  rifiutato "anon non legge la coda" "select * from public.polar_revoche_pendenti" anon
  rifiutato "authenticated non legge la coda" "select * from public.polar_revoche_pendenti" authenticated
  rifiutato "authenticated non cancella la coda" "delete from public.polar_revoche_pendenti" authenticated
  rifiutato "service_role non inserisce a mano" \
    "insert into public.polar_revoche_pendenti (user_id, token_cifrato, polar_user_id_cifrato) values ('$U1','x','y')" service_role
  atteso "service_role legge e cancella" "$(q -tA -c "set role service_role; select count(*) from public.polar_revoche_pendenti;")" "2"
  out="$(q -c "select private.polar_accoda_revoca()" 2>&1)"
  if printf '%s' "$out" | grep -q "trigger functions can only be called as triggers\|permission denied"; then
    ok "funzione trigger non invocabile"; else ko "funzione trigger invocabile: $out"; fi

  # 5. rollback con revoche pendenti: rifiutato con psql e fuori da psql (R8)
  if q -f "$ROLL" >/dev/null 2>"$TMP/roll.err"; then ko "rollback NON rifiutato con revoche pendenti"
  else ok "rollback rifiutato con revoche pendenti"; fi
  atteso "dopo il rifiuto la coda e' intatta" "$(val "select count(*) from public.polar_revoche_pendenti")" "2"
  # il solo blocco del guard, senza \set e senza set_config: la GUC non esiste
  awk '/^do \$\$/{f=1} f{print} /^\$\$;/{if(f){exit}}' "$ROLL" > "$TMP/guard.sql"
  if psql -X -q -h "$SOCK" -p "$PORTA" -U postgres -d prova -v ON_ERROR_STOP=1 -f "$TMP/guard.sql" >/dev/null 2>&1; then
    ko "guard fuori da psql (GUC assente): si apre"
  else ok "guard fuori da psql (GUC assente): resta chiuso"; fi

  # 6. rollback forzato: tutto via, postcondizione
  if q -v polar_rollback_force=1 -f "$ROLL" >/dev/null 2>"$TMP/roll.err"; then ok "rollback forzato eseguito"
  else ko "rollback forzato: $(cat "$TMP/roll.err")"; fi
  atteso "nessun oggetto polar_* rimasto" \
    "$(val "select count(*) from pg_class where relname like 'polar\_%'")" "0"
  atteso "funzione trigger rimossa" "$(val "select count(*) from pg_proc where proname = 'polar_accoda_revoca'")" "0"
  atteso "lo schema private resta" "$(val "select count(*) from pg_namespace where nspname = 'private'")" "1"
  # e il rollback su un database gia' pulito non fallisce
  if q -f "$ROLL" >/dev/null 2>"$TMP/roll.err"; then ok "rollback ripetuto su database pulito"
  else ko "rollback ripetuto: $(cat "$TMP/roll.err")"; fi
done

echo
if [ "$ROSSI" -eq 0 ]; then echo "VERDE"; exit 0; else echo "ROSSO: $ROSSI controlli"; exit 1; fi
