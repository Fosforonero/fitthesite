# Backend Polar AccessLink: variabili, applicazione, rollback

Stato all'11/11/2026: codice e migration nel ramo `claude/polar-ritiro-exchange-11nov`
(da `claude/polar-isolato-10nov`), **niente applicato in Production** (nessuna
migration, nessuna variabile, nessun deploy). Questo documento dice cosa serve,
in che ordine, e come si torna indietro a ogni passo.

Cambiato l'11/11/2026 rispetto al 10/11:

- l'exchange vecchio `POST /api/v1/oauth/polar/exchange` e' **ritirato**: risponde
  sempre `410 endpoint_ritirato`, senza leggere variabili e senza rete (prima
  consegnava un token Polar a chiunque avesse un `code`);
- letture e scollegamento non si sovrascrivono piu' a vicenda (aggiornamenti
  condizionati a generazione e stato);
- la cancellazione dell'account accoda la revoca presso Polar
  (`polar_revoche_pendenti`, trigger nella stessa migration) e il cron
  `/api/cron/polar-revoche` la esegue.

## 1. Variabili d'ambiente (solo nomi)

| Nome | Ambiente Vercel | Da dove viene il valore | Se manca o non e' valida |
|---|---|---|---|
| `POLAR_DIRECT_ENABLED` | Production | si scrive a mano: esattamente `true` per accendere | qualunque altro valore (assente, `TRUE`, `1`, ` true`) = **spento**: le route rispondono `503 non_disponibile` (lo stato `200 disponibile:false`), la callback mostra `esito=non_disponibile`; nessuna chiamata a Polar, a Supabase o all'autenticazione. NON ferma il cron delle revoche |
| `POLAR_TESTER_USER_IDS` | Production (e Preview se serve) | **193**: UUID degli account FitMesh ammessi (`auth.users.id`), separati da virgole/spazi; voci non UUID ignorate | vuota = nessun account ammesso: con il flag acceso `GET /connection` = `200 disponibile:false`, le altre route `503 non_disponibile` senza archivio; chi ha gia' una connessione puo' solo vederla e scollegarla |
| `POLAR_APERTURA_PUBBLICA` | Production | **193**: esattamente `true` per aprire a tutti gli account, **solo dopo** la prova reale sull'account in elenco | qualunque altro valore = solo l'elenco |
| `POLAR_CLIENT_ID` | Production | pannello Polar AccessLink, client dell'app | `503 polar_configurazione_incompleta` (route e cron delle revoche) |
| `POLAR_CLIENT_SECRET` | Production, **Sensitive** | pannello Polar AccessLink, stesso client | idem |
| `POLAR_TOKEN_ENC_KEY` | Production, **Sensitive** | **nuova**: 32 byte casuali in base64, generati una volta (es. `openssl rand -base64 32`) e conservati fuori dal repository | assente o diversa da 32 byte: idem |
| `POLAR_ACCOUNT_REF_KEY` | Production, **Sensitive** | **nuova (R5)**: 32 byte casuali in base64 per l'impronta `accountRef` (derivata con HKDF `polar-account-ref`), separata da `POLAR_TOKEN_ENC_KEY` cosi' una rotazione di cifratura non rompe il vincolo di unicita' | assente o diversa da 32 byte: idem |
| `POLAR_TOKEN_ENC_KEY_PRECEDENTE` | Production, **Sensitive** | **opzionale (solo durante rotazione R5)**: vecchia `POLAR_TOKEN_ENC_KEY` in base64 (32 byte) tenuta in sola lettura finche' tutti i token/codici cifrati pre-rotazione sono stati rinnovati o scollegati | se valorizzata ma diversa da 32 byte validi: fail-closed (`503`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Production (gia' presente per altre route) | Supabase | idem |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Production (gia' presenti) | Supabase | idem (non il `500` interno di `requireUser`) |
| `CRON_SECRET` | Production (gia' usata dagli altri cron) | gia' presente secondo il codice degli altri cron, **non verificato** | il cron delle revoche risponde `401` e non fa nulla |

Regole provate dai test (`app/api/v1/polar/cablaggio-rotte.test.ts`,
`app/api/cron/polar-revoche/route.test.ts`, `app/api/v1/oauth/polar/exchange/route.test.ts`):

- a flag spento le route non leggono nessun'altra variabile;
- a flag acceso il JWT si verifica PRIMA della configurazione (senza JWT: `401`);
- nessun nome o valore di variabile, nessun testo del database o di Polar nel
  corpo delle risposte o nei log;
- un errore del database (es. migration non applicata) diventa `500
  {"error":"errore_interno"}`; il log porta solo `[polar] <route>: errore_interno`;
- l'exchange vecchio risponde `410` anche con tutte le variabili presenti.

`POLAR_TOKEN_ENC_KEY` cifra i token a riposo (`v1.<kid>.<iv>.<tag>.<ct>`), anche quelli nella coda delle revoche; `POLAR_ACCOUNT_REF_KEY` deriva via HKDF (`polar-account-ref`) l'impronta stabile `accountRef` separata dalla chiave di cifratura (R5). Per ruotare `POLAR_TOKEN_ENC_KEY`: spostare la chiave uscente in `POLAR_TOKEN_ENC_KEY_PRECEDENTE`, impostare la nuova chiave in `POLAR_TOKEN_ENC_KEY` e lasciare invariata `POLAR_ACCOUNT_REF_KEY` (cosi' token e revoche in coda si aprono ancora e `accountRef` non cambia).

## 2. Ordine di applicazione e rollback per passo

Regola trasversale: **le credenziali Polar entrano solo dopo che in Production
gira un deployment con l'exchange ritirato.** Dopo il passo 4 non si fa mai
Redeploy, Promote o Instant Rollback verso un deployment costruito prima del
passo 2 (Vercel ricostruirebbe o servirebbe il vecchio exchange con le
credenziali nuove: comportamento di Vercel non verificato qui, si assume il
peggiore).

| # | Passo | Prova dopo il passo | Rollback |
|---|---|---|---|
| 0 | Prove locali: `bash supabase/tests/polar/prova-migration-polar.sh` (Docker, PG17 Supabase + PostgREST) e `bash supabase/tests/polar/prova-revoche-pg-host.sh` (PG17 dell'host, senza Docker) | `VERDE` in fondo a entrambe | niente da annullare |
| 1 | Migration `supabase/migrations/20261110130000_polar_connessioni.sql` in Production, in una transazione: `psql "$DB_URL" --single-transaction -v ON_ERROR_STOP=1 -f supabase/migrations/20261110130000_polar_connessioni.sql`, poi `insert into supabase_migrations.schema_migrations (version, name) values ('20261110130000', 'polar_connessioni');` (mai `supabase db push`) | sola lettura: tre tabelle (`polar_connessioni`, `polar_transazioni`, `polar_revoche_pendenti`), RLS attiva, zero policy, `has_table_privilege('anon', ..., 'SELECT') = false` sulle tre, trigger `polar_connessioni_accoda_revoca` presente | `psql "$DB_URL" -f supabase/rollback/20261110130000_polar_connessioni_rollback.sql` (rifiuta con token cifrati o revoche pendenti) + `delete from supabase_migrations.schema_migrations where version = '20261110130000';` |
| 2 | Deploy del ramo (merge su `main`): route nuove a flag spento, exchange ritirato, cron delle revoche | `POST /api/v1/oauth/polar/exchange` = `410`; `GET /api/v1/polar/connection` = `200` con `disponibile:false`; ancora nessuna variabile `POLAR_*` | Instant Rollback al deployment precedente (sicuro SOLO finche' le credenziali non ci sono) |
| 3 | Pannello Polar: redirect `https://www.fitmesh.fit/api/v1/oauth/polar/callback` aggiunto; quello vecchio `https://www.fitmesh.fit/oauth/polar/callback` tolto (non serve piu': nessuno lo scambia) | — | rimettere/togliere nel pannello |
| 4 | Variabili `POLAR_CLIENT_ID`, `POLAR_CLIENT_SECRET`, `POLAR_TOKEN_ENC_KEY`, `POLAR_ACCOUNT_REF_KEY` (piu' eventuale `POLAR_TOKEN_ENC_KEY_PRECEDENTE` solo durante rotazione); `POLAR_DIRECT_ENABLED` NON ancora `true`; poi Redeploy **del deployment piu' recente** | exchange ancora `410`; stato ancora `disponibile:false`; cron delle revoche (chiamata manuale con `CRON_SECRET`) = `200 {"esaminate":0,...}` | togliere le variabili, SOLO se `polar_connessioni` non ha token e la coda e' vuota |
| 5 | `POLAR_DIRECT_ENABLED=true` e Redeploy del deployment piu' recente | con un JWT di prova: `GET /api/v1/polar/connection` = `200 disponibile:true, stato non_collegato` | rimettere il flag a un valore diverso da `true` e Redeploy, solo DOPO aver scollegato l'account di prova (da `036a5e28`, a flag spento e con le credenziali ancora presenti, chi ha una connessione la vede e la chiude con `DELETE /connection` e JWT: `lib/polar/integrazione-spenta.test.ts`; senza credenziali la revoca presso Polar non parte) |
| 6 | Prova reale con UN account Polar in `POLAR_TESTER_USER_IDS` (193 pubblica: l'elenco sostituisce la build interna) | collegamento, lettura esercizi, scollegamento con `esitoRevoca: confermata` | `DELETE /api/v1/polar/connection`, poi passo 5 al contrario |

Passo 7 (193): dopo il passo 6 verde, `POLAR_APERTURA_PUBBLICA=true` e Redeploy del deployment piu' recente; rollback: togliere la variabile e Redeploy (gli account gia' collegati possono ancora vedere la connessione e scollegarsi). La leva di chiusura con connessioni reali e' l'elenco/apertura, non `POLAR_DIRECT_ENABLED` (a flag spento lo scollegamento resta possibile con JWT, ma la revoca presso Polar richiede le credenziali ancora in Vercel).

Il rollback della migration (passo 1) si fa solo DOPO aver spento il flag e
ridistribuito: con il flag acceso e le tabelle tolte le route rispondono `500
errore_interno` (chiuso, ma rumoroso).

## 3. Cancellazione dell'account

- `public.delete_current_user` (app) e `public.gdpr_process_deletions` (cron
  del database, 24 ore dopo la richiesta fatta dal sito) cancellano `auth.users`.
  **Non sono state modificate.** La cascata toglie le righe Polar; il trigger
  `polar_connessioni_accoda_revoca` copia prima token e id Polar cifrati in
  `polar_revoche_pendenti` (nessuna chiave esterna verso `auth.users`).
- Il cron Vercel `/api/cron/polar-revoche` (ogni giorno alle 03:30 UTC,
  `vercel.json`) prende al piu' 50 voci, chiama `DELETE /v3/users/{id}` presso
  Polar e cancella la voce su 2xx, 401, 403 o 404; su rete, 5xx o risposta
  anomala la rinvia (+1 tentativo); su 429 si ferma; se il testo non si apre
  (chiave sbagliata) la rinvia senza cancellarla.
- Finche' la voce esiste, restano `user_id` (in chiaro, l'account non esiste
  piu') e i due testi cifrati. Nessun dato di salute.
- Il ritardo massimo e' quello del cron (fino a un giorno) piu' i rinvii.

## 4. Cosa vede la 191 pubblicata

Niente cambia per i suoi utenti. La 191 contiene il codice che chiamerebbe
`POST /api/v1/oauth/polar/exchange`, ma non lo raggiunge: Polar e' «In arrivo»
(`kIngestingProviderIds = {'suunto','strava','oura'}`, tag `v3.10.0+191`), quindi
il pulsante di collegamento non viene disegnato. Se mai lo chiamasse, ricevendo
`410` mostrerebbe un errore di collegamento: nessun token, nessun dato.

## 5. Limiti noti

- Nessuna prova contro Polar vero (OAuth, registrazione, forma reale degli esercizi, deregistrazione).
- Le transazioni scadute restano in tabella (nessuna pulizia periodica).
- Il limite di richieste e' in memoria per istanza (come le altre route OAuth).
- Due collegamenti sovrapposti dello stesso utente (doppio avvio, due
  autorizzazioni) possono ancora sostituire il primo account senza
  deregistrarlo (revisione del 10/11, R4: non corretto qui).
- Uno scollegamento rimasto appeso oltre 60 secondi, se nel frattempo l'utente
  ricollega LO STESSO account Polar, puo' deregistrare presso Polar anche il
  collegamento nuovo (la riga resta corretta, la revoca presso Polar no).
- La coda delle revoche non ha un tetto di tentativi: una voce che fallisce
  sempre resta e si riprova ogni giorno.
- Non implementati: `verify`, `dati/aggiorna`, categorie diverse da `esercizi`,
  `permessi_parziali`, notifiche/webhook, revoca in blocco a fine rapporto con Polar.
