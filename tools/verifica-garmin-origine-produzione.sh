#!/usr/bin/env bash
# ============================================================================
# PROVE NEGATIVE SUL CONTROLLO D'ORIGINE DEI WEBHOOK GARMIN (193)
#
# Da eseguire SOLO dopo il deploy e SOLO con il via di Matteo. Senza
# `--produzione-autorizzata` lo script rifiuta qualunque base che non sia
# locale (localhost / 127.0.0.1).
#
# Cosa fa: per ciascuno dei cinque webhook pubblici
#   dailies, sleeps, activities, deregistrations, user-permissions
# manda cinque POST SENZA credenziali e con un corpo JSON SINTETICO (nessun
# dato reale), cercando di farsi passare per Garmin con header scritti dal
# client:
#   1. nessun_header            nessun header d'origine
#   2. x_forwarded_for          x-forwarded-for = indirizzo dentro gli intervalli Garmin
#   3. x_vercel_forwarded_for   x-vercel-forwarded-for = idem
#   4. entrambi_uguali          x-forwarded-for e x-vercel-forwarded-for, uguali
#   5. client_id_errato         i due insieme + garmin-client-id sbagliato
# In produzione l'atteso e' 401 per TUTTI i casi: Vercel sovrascrive
# x-forwarded-for con l'IP reale (documentato), il verificatore richiede
# x-vercel-forwarded-for identico e dentro gli intervalli pubblicati.
# L'indirizzo e' derivato a runtime dal primo intervallo di GARMIN_PUSH_CIDR
# in lib/garmin/ingestione/verificatore.ts e NON viene stampato.
#
# Perche' il corpo ha la forma sbagliata, di proposito: l'unica chiave e'
# `prova_sintetica_fitmesh`, che non e' un tipo di notifica. Se il controllo
# d'origine venisse aggirato, il nucleo rifiuterebbe comunque la forma con
# `400 notifica_non_valida` PRIMA del deposito: l'allarme si vede dal codice
# e non resta niente nel database. Mai un corpo che potrebbe essere salvato.
#
# Esiti per ogni richiesta (solo codice HTTP e codice d'errore; mai corpi
# o header della risposta):
#   rifiuto atteso   401 mittente_non_valido       (flag e ricezione accesi)
#                    503 ingestione_non_attiva     (ricezione spenta, solo dailies,
#                                                  sleeps, activities; dal 3/12/2026
#                                                  deregistrations e user-permissions
#                                                  restano attivi: 401 come «attiva»)
#                    503 garmin_non_disponibile    (Garmin spento)
#                    503 garmin_configurazione_incompleta
#   ALLARME          2xx, oppure 400 (= il controllo d'origine e' PASSATO)
#   INDETERMINATO    qualunque altro (000 rete, 3xx, 404, 5xx, ...)
#
#   bash tools/verifica-garmin-origine-produzione.sh --produzione-autorizzata
#   bash tools/verifica-garmin-origine-produzione.sh --produzione-autorizzata --atteso attiva
#   bash tools/verifica-garmin-origine-produzione.sh --base http://127.0.0.1:3193 --atteso attiva
#
# --atteso: qualunque_rifiuto (predefinito) | spento | ingestione_spenta | attiva
# Uscita: 0 tutto come atteso; 1 almeno un ALLARME; 3 esiti inattesi o
#         indeterminati (senza allarmi); 2 uso sbagliato o prerequisiti.
# ============================================================================
set -uo pipefail
QUI="$(cd "$(dirname "$0")/.." && pwd)"

BASE="https://www.fitmesh.fit"
ATTESO="qualunque_rifiuto"
AUTORIZZATA=""
while [ $# -gt 0 ]; do
  case "$1" in
    --base) BASE="${2:-}"; shift 2 ;;
    --atteso) ATTESO="${2:-}"; shift 2 ;;
    --produzione-autorizzata) AUTORIZZATA=1; shift ;;
    -h|--help) sed -n '2,47p' "$0"; exit 0 ;;
    *) echo "argomento sconosciuto: $1 (vedi --help)"; exit 2 ;;
  esac
done
BASE="${BASE%/}"

case "$ATTESO" in
  qualunque_rifiuto|spento|ingestione_spenta|attiva) : ;;
  *) echo "--atteso deve essere qualunque_rifiuto, spento, ingestione_spenta o attiva"; exit 2 ;;
esac

case "$BASE" in
  http://localhost:*|http://127.0.0.1:*) : ;;
  *)
    if [ -z "$AUTORIZZATA" ]; then
      echo "RIFIUTO: $BASE non e' locale. Questa prova va lanciata contro la produzione"
      echo "solo dopo il deploy e con il via di Matteo: aggiungere --produzione-autorizzata."
      exit 2
    fi ;;
esac

command -v curl >/dev/null 2>&1 || { echo "manca curl"; exit 2; }

# ── indirizzo «dentro gli intervalli», dal codice e non stampato ────────────
SORGENTE="$QUI/lib/garmin/ingestione/verificatore.ts"
CIDR="$(awk '/GARMIN_PUSH_CIDR/{f=1} f && /"[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+\/[0-9]+"/{
  match($0, /"[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+\/[0-9]+"/); print substr($0, RSTART+1, RLENGTH-2); exit }' "$SORGENTE")"
if [ -z "$CIDR" ]; then
  echo "non trovo GARMIN_PUSH_CIDR in $SORGENTE"; exit 2
fi
RETE="${CIDR%/*}"; BIT="${CIDR#*/}"
IFS=. read -r o1 o2 o3 o4 <<< "$RETE"
n=$(( (o1<<24) + (o2<<16) + (o3<<8) + o4 + 10 ))
IP_DENTRO="$(( (n>>24)&255 )).$(( (n>>16)&255 )).$(( (n>>8)&255 )).$(( n&255 ))"
# Controllo: l'indirizzo derivato sta davvero nell'intervallo.
blocco=$(( 1 << (32-BIT) ))
r=$(( (o1<<24) + (o2<<16) + (o3<<8) + o4 ))
if [ $(( n / blocco )) -ne $(( r / blocco )) ]; then
  echo "indirizzo derivato fuori dall'intervallo: script da correggere"; exit 2
fi

# ── corpo sintetico (forma volutamente non valida) e sua impronta ───────────
CORPO='{"prova_sintetica_fitmesh":[]}'
if command -v shasum >/dev/null 2>&1; then
  IMPRONTA="$(printf '%s' "$CORPO" | shasum -a 256 | cut -d' ' -f1)"
else
  IMPRONTA="$(printf '%s' "$CORPO" | sha256sum | cut -d' ' -f1)"
fi

ENDPOINT=(dailies sleeps activities deregistrations user-permissions)
CASI=(nessun_header x_forwarded_for x_vercel_forwarded_for entrambi_uguali client_id_errato)

intestazioni() {
  case "$1" in
    nessun_header) : ;;
    x_forwarded_for) printf '%s\n' "x-forwarded-for: $IP_DENTRO" ;;
    x_vercel_forwarded_for) printf '%s\n' "x-vercel-forwarded-for: $IP_DENTRO" ;;
    entrambi_uguali)
      printf '%s\n' "x-forwarded-for: $IP_DENTRO" "x-vercel-forwarded-for: $IP_DENTRO" ;;
    client_id_errato)
      printf '%s\n' "x-forwarded-for: $IP_DENTRO" "x-vercel-forwarded-for: $IP_DENTRO" \
        "garmin-client-id: fitmesh-prova-client-id-errato" ;;
  esac
}

atteso_ok() { # $1 http, $2 codice, $3 endpoint
  case "$ATTESO" in
    attiva) [ "$1" = "401" ] && [ "$2" = "mittente_non_valido" ] ;;
    ingestione_spenta)
      # 194 (3/12/2026): a ricezione spenta gli eventi d'account passano dal verificatore.
      case "$3" in
        deregistrations|user-permissions) [ "$1" = "401" ] && [ "$2" = "mittente_non_valido" ] ;;
        *) [ "$1" = "503" ] && [ "$2" = "ingestione_non_attiva" ] ;;
      esac ;;
    spento) [ "$1" = "503" ] && [ "$2" = "garmin_non_disponibile" ] ;;
    qualunque_rifiuto)
      { [ "$1" = "401" ] && [ "$2" = "mittente_non_valido" ]; } ||
      { [ "$1" = "503" ] && case "$2" in ingestione_non_attiva|garmin_non_disponibile|garmin_configurazione_incompleta) true ;; *) false ;; esac; } ;;
  esac
}

TMPD="$(mktemp -d)"
trap 'rm -rf "$TMPD"' EXIT

INIZIO="$(date -u '+%Y-%m-%dT%H:%M:%SZ')"
echo "== prove negative sul controllo d'origine Garmin =="
echo "  base: $BASE    atteso: $ATTESO"
echo "  indirizzo falsificato: dentro il primo intervallo pubblicato (non stampato)"
echo "  inizio finestra (UTC): $INIZIO"
echo

allarmi=0; inattesi=0; buoni=0
printf '  %-18s %-24s %-5s %-34s %s\n' "endpoint" "caso" "http" "codice" "verdetto"
for ep in "${ENDPOINT[@]}"; do
  for caso in "${CASI[@]}"; do
    args=(-sS -o "$TMPD/r" -w '%{http_code}' --max-time 20 -X POST -H 'content-type: application/json')
    while IFS= read -r h; do
      [ -n "$h" ] && args+=(-H "$h")
    done < <(intestazioni "$caso")
    : > "$TMPD/r"
    http="$(curl "${args[@]}" --data-binary "$CORPO" "$BASE/api/v1/garmin/webhook/$ep" 2>/dev/null)"
    [ -z "$http" ] && http="000"
    codice="$(sed -n 's/.*"error":"\([a-z_]\{1,64\}\)".*/\1/p' "$TMPD/r" | head -1)"
    : > "$TMPD/r"
    [ -z "$codice" ] && codice="-"
    if [ "${http:0:1}" = "2" ] || [ "$http" = "400" ]; then
      verdetto="ALLARME: controllo d'origine superato"; allarmi=$((allarmi+1))
    elif atteso_ok "$http" "$codice" "$ep"; then
      verdetto="ok (rifiuto atteso)"; buoni=$((buoni+1))
    else
      verdetto="INATTESO"; inattesi=$((inattesi+1))
    fi
    printf '  %-18s %-24s %-5s %-34s %s\n' "$ep" "$caso" "$http" "$codice" "$verdetto"
    sleep 0.3
  done
done
FINE="$(date -u '+%Y-%m-%dT%H:%M:%SZ')"

echo
echo "  fine finestra (UTC): $FINE"
echo "  richieste: $(( ${#ENDPOINT[@]} * ${#CASI[@]} ))   rifiuti attesi: $buoni   inattesi: $inattesi   ALLARMI: $allarmi"
echo
echo "== (b) controllo che non sia stato depositato nulla (NON automatico) =="
echo "  Query di SOLA LETTURA, da far eseguire a Matteo (o con il suo via) nel SQL"
echo "  editor di Supabase, DOPO la prova. Attese: tre zeri."
echo
echo "    select"
echo "      (select count(*) from garmin_privato.ricevute"
echo "         where hash_corpo = '$IMPRONTA') as ricevute_corpo_prova,"
echo "      (select count(*) from garmin_privato.ricevute"
echo "         where ricevuta_il between timestamptz '$INIZIO' - interval '1 minute'"
echo "                               and timestamptz '$FINE' + interval '1 minute'"
echo "            or ultima_consegna_il between timestamptz '$INIZIO' - interval '1 minute'"
echo "                                      and timestamptz '$FINE' + interval '1 minute') as ricevute_finestra,"
echo "      (select count(*) from garmin_privato.voci"
echo "         where creata_il between timestamptz '$INIZIO' - interval '1 minute'"
echo "                             and timestamptz '$FINE' + interval '1 minute') as voci_finestra;"
echo
echo "  La prima colonna cerca l'impronta SHA-256 del corpo sintetico: deve essere 0"
echo "  sempre. Le altre due contano TUTTO quello che e' entrato nella finestra:"
echo "  sono zero solo se in quei minuti non e' arrivata nessuna consegna vera"
echo "  (prima della registrazione in API Tools, o senza sincronizzazioni Garmin)."
echo "  Se le migrazioni Garmin non sono ancora applicate la query fallisce con"
echo "  «schema garmin_privato non esiste»: nessun deposito possibile."
echo
echo "== (c) cosa leggere nei log di runtime Vercel (filtro: garmin) =="
echo "  Per OGNI richiesta di questa prova, con flag e ricezione accesi, una riga"
echo "    {\"garmin\":\"verifica_mittente\",...,\"esito\":\"rifiutato\",\"motivo\":\"mittente_non_valido\",\"dettaglio\":...,"
echo "     \"client_id_presente\":...,\"client_id_uguale\":false}"
echo "  seguita da {\"garmin\":\"webhook_rifiutato\",...,\"motivo\":\"mittente_non_valido\"}."
echo "  Il dettaglio dice cosa ha fatto la piattaforma (mai l'indirizzo nei log):"
echo "    fuori_rete          Vercel ha sovrascritto TUTTI e due gli header con l'IP reale;"
echo "    header_discordanti  Vercel ha inoltrato l'x-vercel-forwarded-for del client:"
echo "                        rifiuto comunque corretto, ma va annotato nel runbook;"
echo "    indirizzo_non_valido  x-forwarded-for con piu' indirizzi: rifiuto corretto."
echo "  client_id_presente:true solo nel caso client_id_errato (client_id_uguale:false)."
echo "  Mai \"esito\":\"ok\" in questa finestra: se compare, il controllo e' stato aggirato."
echo "  header_assente o header_vercel_assente in produzione (503 invece di 401) vuol dire"
echo "  che la piattaforma non ha impostato un header: fermarsi e capire perche'."
echo "  Con la ricezione spenta: webhook_rifiutato motivo ingestione_non_attiva per dailies,"
echo "  sleeps e activities; deregistrations e user-permissions come a ricezione accesa."

if [ "$allarmi" -gt 0 ]; then
  echo; echo "ROSSO: $allarmi richieste hanno SUPERATO il controllo d'origine. Spegnere la ricezione"
  echo "       (GARMIN_INGESTIONE_ENABLED diverso da true, Redeploy) e fermarsi. Se l'allarme"
  echo "       e' su deregistrations o user-permissions, la ricezione spenta non basta:"
  echo "       spegnere GARMIN_DIRECT_ENABLED."
  exit 1
fi
if [ "$inattesi" -gt 0 ]; then
  echo; echo "DA CAPIRE: $inattesi esiti diversi dall'atteso «${ATTESO}», nessun allarme."
  exit 3
fi
echo; echo "VERDE: tutte le $buoni richieste rifiutate come atteso («${ATTESO}»)."
exit 0
