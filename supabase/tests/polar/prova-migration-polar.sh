#!/usr/bin/env bash
# ============================================================================
# Prova della migration Polar (20261110130000_polar_connessioni) e del suo
# rollback su un PG17 di Supabase USA-E-GETTA, piu' lo store reale
# (lib/polar/store-supabase.ts) attraverso PostgREST.
#
# PERCHE' L'IMMAGINE DI SUPABASE E NON postgres:17 + preambolo
#   Ruoli veri (anon, authenticated, service_role con BYPASSRLS, postgres NON
#   superuser), auth.users vero, default privileges di `public` identici a
#   quelli letti in produzione il 10/11/2026 (anon/authenticated arwdDxtm). Una
#   revoca si prova solo dove i default l'avrebbero concessa.
#
# COSA FA
#   1. container e rete usa-e-getta, dati su tmpfs (nessun volume);
#   2. per autocommit E --single-transaction, due giri: apply, prove sui dati
#      (01-privilegi-e-vincoli.sql), rollback, impronta identica all'inizio;
#   3. le due modalita' arrivano alla STESSA impronta dopo l'apply;
#   4. guard del rollback: con un token cifrato in tabella rifiuta, con
#      -v polar_rollback_force=1 procede;
#   5. PostgREST davanti al database e prova-store-postgrest.ts: lo store vero,
#      con il client vero (createAdminClient), via HTTP, e i rifiuti per
#      anon/authenticated misurati sulla Data API.
#   Alla fine container e rete vengono rimossi e la rimozione verificata.
#
# NON tocca il Supabase condiviso ne' la produzione: rifiuta per nome.
#   bash supabase/tests/polar/prova-migration-polar.sh
#   SALTA_REST=1 bash supabase/tests/polar/prova-migration-polar.sh   (solo SQL)
# ============================================================================
set -uo pipefail
QUI="$(cd "$(dirname "$0")" && pwd)"
RADICE="$(cd "$QUI/../../.." && pwd)"
MIG="$RADICE/supabase/migrations/20261110130000_polar_connessioni.sql"
ROLL="$RADICE/supabase/rollback/20261110130000_polar_connessioni_rollback.sql"
IMMAGINE="${IMMAGINE:-public.ecr.aws/supabase/postgres:17.6.1.121}"
IMMAGINE_REST="${IMMAGINE_REST:-public.ecr.aws/supabase/postgrest:v14.15}"
CONT="${CONT_NAME:-pg17-polar-prova-$$}"
REST="${CONT}-rest"
RETE="${CONT}-rete"
LOG="$(mktemp)"

case "$CONT" in
  *supabase_db*|*prod*|*live*|*fitmesh_db*) echo "ROSSO: bersaglio vietato «$CONT»."; exit 2 ;;
esac

esito=0
ok()    { echo "  ok     $*"; }
rosso() { echo "  ROSSO  $*"; esito=1; }
passo() { printf "\n== %s ==\n" "$1"; }

pulizia() {
  docker rm -f "$REST" "$CONT" >/dev/null 2>&1
  docker network rm "$RETE" >/dev/null 2>&1
  rm -f "$LOG"
}
trap pulizia EXIT

# psql_file <file> <modo> [argomenti psql]: exit code catturato subito.
psql_file() {
  local f="$1" modo="$2"; shift 2
  local extra=""; [ "$modo" = "transazione" ] && extra="--single-transaction"
  docker exec -i "$CONT" psql -U postgres -h localhost -d postgres -X -q -v ON_ERROR_STOP=1 \
    $extra "$@" < "$f" > "$LOG" 2>&1
}
sql() { docker exec "$CONT" psql -U postgres -h localhost -d postgres -X -tA -v ON_ERROR_STOP=1 -c "$1"; }
impronta() {
  docker exec -i "$CONT" psql -U postgres -h localhost -d postgres -X -tA -v ON_ERROR_STOP=1 \
    < "$QUI/impronta-public.sql"
}

passo "container usa-e-getta $CONT ($IMMAGINE)"
pulizia
docker network create "$RETE" >/dev/null || { echo "ROSSO: rete non creata"; exit 1; }
docker run -d --name "$CONT" --network "$RETE" --tmpfs /var/lib/postgresql/data:rw,size=768m \
  -e POSTGRES_PASSWORD=usaegetta "$IMMAGINE" >/dev/null || { echo "ROSSO: container non partito"; exit 1; }
pronto=0
for _ in $(seq 1 90); do
  if sql "select 1" >/dev/null 2>&1; then pronto=$((pronto+1)); [ "$pronto" -ge 3 ] && break; else pronto=0; fi
  sleep 1
done
[ "$pronto" -ge 3 ] || { echo "ROSSO: il database non e' diventato pronto"; exit 1; }
echo "  $(sql "select version()" | cut -c1-40)"
[ "$(sql "select to_regclass('auth.users') is not null")" = "t" ] || { echo "ROSSO: auth.users assente"; exit 1; }
[ "$(sql "select rolsuper from pg_roles where rolname = current_user")" = "f" ] \
  && ok "le migration girano come postgres NON superuser, come in produzione" \
  || rosso "postgres e' superuser qui: le prove di privilegio non valgono"

A="$(impronta)"
NA=$(printf '%s\n' "$A" | grep -c .)
printf '%s\n' "$A" | grep -q "polar_" && rosso "impronta iniziale con oggetti polar_*: il database non e' pulito"
[ "$NA" -gt 0 ] || { echo "ROSSO: impronta iniziale vuota: il confronto non misurerebbe niente"; exit 1; }
echo "  impronta iniziale di public: $NA righe"

DOPO_autocommit=""; DOPO_transazione=""
for MODO in autocommit transazione; do
  passo "modalita': $MODO"
  for GIRO in 1 2; do
    if ! psql_file "$MIG" "$MODO"; then rosso "giro $GIRO: apply fallito"; sed 's/^/         /' "$LOG" | head -5; break; fi
    B="$(impronta)"; NB=$(printf '%s\n' "$B" | grep -c .)
    [ "$NB" -gt "$NA" ] || { rosso "giro $GIRO: l'impronta non e' cresciuta ($NA -> $NB)"; break; }
    printf '%s\n' "$B" | grep -q "^rel polar_connessioni kind=r rls=true" \
      || { rosso "giro $GIRO: polar_connessioni assente o senza RLS"; break; }
    ok "giro $GIRO apply: $NA -> $NB righe d'impronta"
    [ "$GIRO" -eq 1 ] && eval "DOPO_$MODO=\"\$B\""
    if [ "$GIRO" -eq 1 ]; then
      if psql_file "$QUI/01-privilegi-e-vincoli.sql" autocommit; then
        grep -E "NOTICE: +ok" "$LOG" | sed 's/^NOTICE: */         /'
        ok "prove sui dati verdi"
      else
        rosso "prove sui dati:"; grep -v "^$" "$LOG" | tail -4 | sed 's/^/         /'
      fi
    fi
    if ! psql_file "$ROLL" "$MODO"; then rosso "giro $GIRO: rollback fallito"; sed 's/^/         /' "$LOG" | head -5; break; fi
    C="$(impronta)"
    if [ "$C" = "$A" ]; then ok "giro $GIRO rollback: impronta identica a quella iniziale"
    else rosso "giro $GIRO: il rollback non torna all'impronta iniziale"; diff <(printf '%s\n' "$A") <(printf '%s\n' "$C") | head -6 | sed 's/^/         /'; break; fi
  done
done
if [ -n "$DOPO_autocommit" ] && [ "$DOPO_autocommit" = "$DOPO_transazione" ]; then
  ok "autocommit e transazione arrivano alla stessa impronta dopo l'apply"
else
  rosso "le due modalita' arrivano a impronte diverse (o una non e' arrivata)"
fi

passo "guard del rollback: un token cifrato in tabella"
U="aaaaaaaa-0000-4000-8000-0000000000b1"
if psql_file "$MIG" autocommit \
   && sql "insert into auth.users (id) values ('$U'); set role service_role;
           insert into public.polar_connessioni (user_id, stato, token_cifrato) values ('$U', 'collegato', 'v1.a.b.c');" >/dev/null; then
  if psql_file "$ROLL" autocommit; then
    rosso "il rollback ha eliminato un token cifrato senza forzatura"
  elif [ "$(sql "select to_regclass('public.polar_connessioni') is not null")" = "t" ] && grep -q "rollback rifiutato" "$LOG"; then
    ok "senza forzatura il rollback rifiuta e le tabelle restano"
  else
    rosso "il rollback e' fallito, ma non per il guard"; head -3 "$LOG" | sed 's/^/         /'
  fi
  if psql_file "$ROLL" transazione; then rosso "in transazione il guard non ferma"
  else ok "il guard ferma anche dentro --single-transaction"; fi
  if psql_file "$ROLL" autocommit -v polar_rollback_force=1 && sql "delete from auth.users where id = '$U'" >/dev/null \
     && [ "$(impronta)" = "$A" ]; then
    ok "con -v polar_rollback_force=1 procede e l'impronta torna quella iniziale"
  else
    rosso "rollback forzato fallito o impronta diversa"; head -3 "$LOG" | sed 's/^/         /'
  fi
else
  rosso "preparazione del guard fallita"; head -3 "$LOG" | sed 's/^/         /'
fi

if [ "${SALTA_REST:-}" = "1" ]; then
  passo "PostgREST: SALTATO su richiesta (SALTA_REST=1), dichiarato"
else
  passo "store reale via PostgREST ($IMMAGINE_REST)"
  PW="$(openssl rand -hex 16)"
  SEGRETO_JWT="$(openssl rand -hex 32)"
  if ! psql_file "$MIG" autocommit; then rosso "apply per PostgREST fallito"; else
    docker exec "$CONT" psql -U supabase_admin -h localhost -d postgres -X -q -v ON_ERROR_STOP=1 \
      -c "alter role authenticator with login password '$PW';" >/dev/null 2>&1 \
      || rosso "password di authenticator non impostata"
    docker run -d --name "$REST" --network "$RETE" -p 127.0.0.1::3000 \
      -e PGRST_DB_URI="postgres://authenticator:$PW@$CONT:5432/postgres" \
      -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon \
      -e PGRST_JWT_SECRET="$SEGRETO_JWT" "$IMMAGINE_REST" >/dev/null \
      || rosso "PostgREST non partito"
    PORTA="$(docker port "$REST" 3000/tcp 2>/dev/null | head -1 | sed 's/.*://')"
    pronto=0
    for _ in $(seq 1 60); do
      curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORTA/" 2>/dev/null | grep -qE '^(200|401)$' && { pronto=1; break; }
      sleep 1
    done
    if [ "$pronto" -ne 1 ]; then
      rosso "PostgREST non risponde"; docker logs "$REST" 2>&1 | tail -5 | sed 's/^/         /'
    else
      sql "insert into auth.users (id) values ('aaaaaaaa-0000-4000-8000-0000000000c1'), ('aaaaaaaa-0000-4000-8000-0000000000c2');" >/dev/null
      ( cd "$RADICE" && POLAR_PROVA_REST_URL="http://127.0.0.1:$PORTA" POLAR_PROVA_JWT_SECRET="$SEGRETO_JWT" \
          npx tsx supabase/tests/polar/prova-store-postgrest.ts ) > "$LOG" 2>&1
      c=$?
      sed 's/^/  /' "$LOG"
      [ "$c" -eq 0 ] && ok "store reale via PostgREST: verde" || rosso "store reale via PostgREST: uscita $c"
    fi
  fi
fi

passo "pulizia"
pulizia
trap - EXIT
rm -f "$LOG"
if docker ps -a --format '{{.Names}}' | grep -qx -e "$CONT" -e "$REST"; then rosso "container ancora presenti"
else ok "container e rete rimossi"; fi

echo
if [ "$esito" -ne 0 ]; then echo "ROSSO: la prova della migration Polar non e' verde."; exit 1; fi
echo "VERDE: migration e rollback Polar provati in due modalita', guard, store reale via PostgREST."
