# Backend Polar AccessLink: variabili, applicazione, rollback

Stato al 10/11/2026: codice e migration nel ramo `claude/polar-isolato-10nov`,
**niente applicato in Production** (nessuna migration, nessuna variabile,
nessun deploy). Questo documento dice cosa serve, in che ordine, e come si
torna indietro a ogni passo.

## 1. Variabili d'ambiente (solo nomi)

| Nome | Ambiente Vercel | Da dove viene il valore | Se manca o non e' valida |
|---|---|---|---|
| `POLAR_DIRECT_ENABLED` | Production | si scrive a mano: esattamente `true` per accendere | qualunque altro valore (assente, `TRUE`, `1`, ` true`) = **spento**: le route rispondono `503 non_disponibile` (lo stato `200 disponibile:false`), la callback mostra `esito=non_disponibile`; nessuna chiamata a Polar, a Supabase o all'autenticazione |
| `POLAR_CLIENT_ID` | Production | pannello Polar AccessLink, client dell'app (gia' usato dall'exchange della 191) | `503 polar_configurazione_incompleta` |
| `POLAR_CLIENT_SECRET` | Production, **Sensitive** | pannello Polar AccessLink, stesso client (gia' usato dall'exchange della 191) | `503 polar_configurazione_incompleta` |
| `POLAR_TOKEN_ENC_KEY` | Production, **Sensitive** | **nuova**: 32 byte casuali in base64, generati una volta (es. `openssl rand -base64 32`) e conservati fuori dal repository | assente o diversa da 32 byte: `503 polar_configurazione_incompleta` |
| `SUPABASE_SERVICE_ROLE_KEY` | Production (gia' presente per altre route) | Supabase | `503 polar_configurazione_incompleta` |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Production (gia' presenti) | Supabase | `503 polar_configurazione_incompleta` (non il `500` interno di `requireUser`) |

Regole provate da `app/api/v1/polar/cablaggio-rotte.test.ts`:

- a flag spento non si legge nessun'altra variabile;
- a flag acceso il JWT si verifica PRIMA della configurazione (senza JWT: `401`);
- nessun nome o valore di variabile, nessun testo del database o di Polar nel
  corpo delle risposte o nei log;
- un errore del database (es. migration non applicata) diventa `500
  {"error":"errore_interno"}`; il log porta solo `[polar] <route>: errore_interno`.

`POLAR_TOKEN_ENC_KEY` cifra i token a riposo. **Cambiarla rende illeggibili i
token gia' salvati**: le connessioni esistenti andrebbero ricollegate. Non va
ruotata senza un piano.

## 2. Ordine di applicazione e rollback per passo

| # | Passo | Prova dopo il passo | Rollback |
|---|---|---|---|
| 0 | Prova locale: `bash supabase/tests/polar/prova-migration-polar.sh` (PG17 Supabase usa-e-getta + PostgREST) | `VERDE` in fondo | niente da annullare |
| 1 | Migration `supabase/migrations/20261110130000_polar_connessioni.sql` in Production | sola lettura: le due tabelle esistono, RLS attiva, zero policy, `has_table_privilege('anon', ..., 'SELECT') = false` | `supabase/rollback/20261110130000_polar_connessioni_rollback.sql` (rifiuta se ci sono token cifrati, vedi testata) |
| 2 | Variabili `POLAR_TOKEN_ENC_KEY` (nuova) e conferma di `POLAR_CLIENT_ID`/`POLAR_CLIENT_SECRET`; `POLAR_DIRECT_ENABLED` NON ancora `true` | nessuna (le route sono spente) | togliere `POLAR_TOKEN_ENC_KEY` |
| 3 | Deploy del ramo (route nuove, flag spento) | `GET /api/v1/polar/connection` = `200` con `disponibile:false`; `POST /api/v1/oauth/polar/exchange` della 191 invariato | Instant Rollback al deployment precedente |
| 4 | Redirect `https://www.fitmesh.fit/api/v1/oauth/polar/callback` aggiunto nel pannello Polar | — | togliere il redirect dal pannello |
| 5 | `POLAR_DIRECT_ENABLED=true` e Redeploy | con un JWT di prova: `GET /api/v1/polar/connection` = `200 disponibile:true, stato non_collegato` | rimettere il flag a un valore diverso da `true` e Redeploy |
| 6 | Prova reale con un account Polar di prova (build 192 interna) | collegamento, lettura esercizi, scollegamento con `esitoRevoca: confermata` | `DELETE /api/v1/polar/connection`, poi passo 5 al contrario |

Il rollback della migration (passo 1) si fa solo DOPO aver spento il flag e
ridistribuito: con il flag acceso e le tabelle tolte le route rispondono `500
errore_interno` (chiuso, ma rumoroso).

## 3. Cosa vede la 191 pubblicata

Niente cambia. La 191 usa soltanto `POST /api/v1/oauth/polar/exchange`
(`lib/oauth/polar-backend.ts`), che questo ramo non modifica (diff vuoto
contro `origin/main`); `app/api/v1/oauth/polar/exchange/route.test.ts` congela
cosa la 191 manda (`code`, `redirectUri` = `https://www.fitmesh.fit/oauth/polar/callback`)
e cosa legge (`access_token`, `token_type`, `expires_in`, `x_user_id`), anche
con il flag nuovo acceso. Nella 191 Polar e' comunque «In arrivo»
(`kIngestingProviderIds` non contiene `polar`): nessun utente della 191 avvia
un collegamento Polar. Il redirect della 191 va lasciato registrato nel
pannello finche' l'exchange vecchio esiste.

## 4. Limiti noti

- La cancellazione dell'account (`delete_current_user`,
  `gdpr_process_deletions`) toglie le righe in cascata ma NON deregistra
  l'utente presso Polar: l'app deve chiamare prima `DELETE
  /api/v1/polar/connection` con `motivo: cancellazione_account`.
- Le transazioni scadute restano in tabella (nessuna pulizia periodica).
- Il limite di richieste e' in memoria per istanza (come le altre route OAuth).
- Non implementati: `verify`, `dati/aggiorna`, categorie diverse da `esercizi`,
  `permessi_parziali`, notifiche/webhook, ritiro dell'exchange vecchio.
