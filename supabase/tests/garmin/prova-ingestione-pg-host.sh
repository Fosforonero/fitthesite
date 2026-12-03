#!/usr/bin/env bash
# ============================================================================
# Garmin: le quattro migrazioni (collegamento, ingestione, rinnovo programmato, revoche pendenti)
# e le TRE suite pg Garmin (lib/garmin/deposito.pg.test.ts 14, lib/garmin/revoche.pg.test.ts 17,
# lib/garmin/ingestione/ingestione.pg.test.ts 31 = 62 test) su un PostgreSQL 17 USA-E-GETTA
# dell'host, senza Docker (27/11/2026; deposito incluso dal 30/11/2026).
#
# Le tre suite condividono il database: vitest le esegue UNA ALLA VOLTA
# (--no-file-parallelism). In parallelo la cascata GDPR delle revoche
# (gdpr_process_deletions, globale come in produzione) cancellerebbe gli utenti
# che il contratto del deposito segna da cancellare mentre il deposito li usa.
#
# GARMIN_PG_HOST_CORSE=N (1-5, default 1): N corse consecutive di vitest sullo
# STESSO cluster, senza ricrearlo, per provare che le suite non dipendono da un
# database vuoto (la seconda corsa trova le righe della prima).
#
# Stesso preambolo dei ruoli Supabase del gate di release
# (supabase/tests/reset-pg17/00-preambolo-ruoli-supabase.sql) senza le due righe
# `create extension pg_cron/pg_net` (le migrazioni Garmin non le usano), lo
# stub minimo di public.privacy_consents (in produzione esiste), poi le tre
# migrazioni in --single-transaction. Solo socket Unix, nessuna porta TCP;
# la cartella dei dati si cancella all'uscita. Il database e' dedicato
# (garmin_banco_usa_e_getta) e porta nel commento una marca casuale: la suite
# controlla socket, porta, database, marca, cartella dati e assenza di TCP
# PRIMA di ogni scrittura, e con variabili generiche resta saltata.
#
# NON sostituisce il gate PG17 di release (129 migrazioni, PostgREST assente
# anche li'): prova cio' che dipende da Postgres e dalle funzioni garmin_*.
#
# Uso: [GARMIN_PG_HOST_CORSE=2] bash supabase/tests/garmin/prova-ingestione-pg-host.sh [filtro-vitest]
# Esce con il primo exit non nullo di vitest; 2 = SALTATO (manca psql 17), 3 = banco non pronto
# o GARMIN_PG_HOST_CORSE non valida, 4 = vitest verde ma i rollback falliscono o lasciano resti.
# ============================================================================
set -uo pipefail
RADICE="$(cd "$(dirname "$0")/../../.." && pwd)"

for b in initdb pg_ctl psql; do
  command -v "$b" >/dev/null || { echo "SALTATO: $b non trovato nel PATH"; exit 2; }
done
case "$(psql --version)" in *" 17."*) ;; *) echo "SALTATO: serve psql 17 ($(psql --version))"; exit 2;; esac
CORSE="${GARMIN_PG_HOST_CORSE:-1}"
[[ "$CORSE" =~ ^[1-5]$ ]] || { echo "GARMIN_PG_HOST_CORSE non valida: $CORSE (ammesse 1-5)"; exit 3; }

TMP="$(mktemp -d "${TMPDIR:-/tmp}/garmin-pg.XXXXXX")"
SOCK="$(mktemp -d /tmp/garsock.XXXXXX)"
PGDATA="$TMP/dati"
PORTA=$(( 55000 + RANDOM % 900 ))
# Database e marca dedicati: ingestione.pg.test.ts (banco-pg-host.ts) accetta
# SOLO questo cluster, riconosciuto dalla marca nel commento del database.
DB=garmin_banco_usa_e_getta
MARCA="$(openssl rand -hex 16)"
[[ "$MARCA" =~ ^[0-9a-f]{32}$ ]] || { echo "marca non generata"; exit 3; }
fine() {
  pg_ctl -D "$PGDATA" -m immediate stop >/dev/null 2>&1
  case "$TMP" in */garmin-pg.*) rm -rf -- "$TMP";; esac
  case "$SOCK" in /tmp/garsock.*) rm -rf -- "$SOCK";; esac
}
trap fine EXIT

initdb -D "$PGDATA" -U postgres -A trust --no-sync >"$TMP/initdb.log" 2>&1 || { cat "$TMP/initdb.log"; exit 3; }
pg_ctl -D "$PGDATA" -l "$TMP/pg.log" -o "-k $SOCK -p $PORTA -c listen_addresses=''" -w start >/dev/null || { cat "$TMP/pg.log"; exit 3; }

psql -X -q -h "$SOCK" -p "$PORTA" -U postgres -d postgres -v ON_ERROR_STOP=1 \
  -c "create database $DB" -c "comment on database $DB is 'garmin-banco-usa-e-getta $MARCA'" \
  || { echo "database dedicato FALLITO"; exit 3; }
q() { psql -X -q -h "$SOCK" -p "$PORTA" -U postgres -d "$DB" -v ON_ERROR_STOP=1 "$@"; }

grep -v -E '^create extension if not exists pg_(cron|net);' \
  "$RADICE/supabase/tests/reset-pg17/00-preambolo-ruoli-supabase.sql" | q >"$TMP/preambolo.log" 2>&1 \
  || { echo "preambolo FALLITO"; cat "$TMP/preambolo.log"; exit 3; }
echo "preambolo ok"
q -c "create table if not exists public.privacy_consents (user_id uuid primary key references auth.users(id) on delete cascade, data_deletion_requested_at timestamptz, data_deletion_completed_at timestamptz)" \
  || { echo "stub privacy_consents FALLITO"; exit 3; }
# 27/11 sera (revoche alla cancellazione): l'upsert della richiesta lo fa il
# browser come `authenticated` (DeleteAccountSection.tsx); profiles minimo e la
# gdpr_process_deletions della 20260616065134 (24 ore) per provare la cascata.
q -c "grant select, insert, update on public.privacy_consents to authenticated" \
  -c "create table if not exists public.profiles (id uuid primary key references auth.users(id) on delete cascade)" \
  || { echo "stub profiles FALLITO"; exit 3; }
# Revisione R2 (27/11 notte): il passo 3 del runbook delle cancellazioni via
# email (docs/runbooks/cancellazione-account-via-email.md) scrive anche in
# audit_logs; stub con le colonne della 20260513120004.
q -c "create table if not exists public.audit_logs (id bigserial primary key, user_id uuid references public.profiles(id) on delete set null, action text not null, detail jsonb, ip inet, user_agent text, created_at timestamptz not null default now())" \
  || { echo "stub audit_logs FALLITO"; exit 3; }
q --single-transaction -f "$RADICE/supabase/migrations/20260616065134_gdpr_process_deletions_function.sql" >"$TMP/gdpr.log" 2>&1 \
  || { echo "gdpr_process_deletions FALLITA"; cat "$TMP/gdpr.log"; exit 3; }
for m in 20261027100000_garmin_collegamento_diretto 20261027180000_garmin_ingestione 20261127120000_garmin_rinnovo_programmato 20261127200000_garmin_revoche_pendenti; do
  q --single-transaction -f "$RADICE/supabase/migrations/$m.sql" >"$TMP/$m.log" 2>&1 \
    || { echo "$m FALLITA"; cat "$TMP/$m.log"; exit 3; }
  echo "$m ok"
done
q -At -c "select 'tabelle_garmin_privato', count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='garmin_privato' and c.relkind='r'"

cd "$RADICE" || exit 3
esito=0
for corsa in $(seq 1 "$CORSE"); do
  echo "== corsa $corsa di $CORSE sullo stesso cluster (porta $PORTA)"
  GARMIN02_PG_HOST_SOCKET="$SOCK" GARMIN02_PG_HOST_PORT="$PORTA" GARMIN02_PG_HOST_DB="$DB" GARMIN02_PG_HOST_MARCA="$MARCA" \
    ./node_modules/.bin/vitest run --no-file-parallelism lib/garmin/deposito.pg.test.ts \
    lib/garmin/revoche.pg.test.ts lib/garmin/ingestione/ingestione.pg.test.ts ${1:+-t "$1"}
  e=$?
  echo "vitest corsa $corsa exit $e"
  [ "$esito" -eq 0 ] && esito=$e
done
echo "vitest exit $esito"

# Revisione R2 (27/11 notte, la 20261027100000 cambia la forma di
# garmin_cancellazioni_da_revocare): i quattro rollback in ordine inverso sul
# banco appena usato (dati e token presenti: garmin_rollback_force=1, come
# documentato nei file). Atteso: nessuna funzione public.garmin_* e nessuno
# schema garmin_privato. Exit 4 se un rollback fallisce o lascia resti.
rb=0
for m in 20261127200000_garmin_revoche_pendenti 20261127120000_garmin_rinnovo_programmato 20261027180000_garmin_ingestione 20261027100000_garmin_collegamento_diretto; do
  q --single-transaction -v garmin_rollback_force=1 -f "$RADICE/supabase/rollback/${m}_rollback.sql" >"$TMP/rb-$m.log" 2>&1 \
    || { echo "rollback $m FALLITO"; cat "$TMP/rb-$m.log"; rb=1; break; }
  echo "rollback $m ok"
done
if [ "$rb" -eq 0 ]; then
  resti="$(q -At -c "select (select count(*) from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'garmin\\_%') + (select count(*) from pg_catalog.pg_namespace where nspname = 'garmin_privato')")"
  echo "resti dopo i rollback: $resti"
  [ "$resti" = "0" ] || rb=1
fi
[ "$esito" -ne 0 ] && exit "$esito"
[ "$rb" -ne 0 ] && { echo "rollback NON puliti"; exit 4; }
echo "rollback puliti"
exit 0
