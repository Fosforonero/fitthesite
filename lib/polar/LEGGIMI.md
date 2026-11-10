# lib/polar: backend Polar AccessLink

**Stato al 10/11/2026: sul ramo, NON in Production.** Migration vera in
`supabase/migrations/20261110130000_polar_connessioni.sql`, **non applicata**;
nessuna variabile impostata, nessun deploy. Il flag `POLAR_DIRECT_ENABLED` e'
spento per default: con il flag spento ogni route risponde `non_disponibile`
senza JWT e senza chiamate a Polar o al database.

Variabili, ordine di applicazione e rollback: `docs/runbooks/polar-backend-applicazione.md`.

Storia: lotto scritto il 3/11/2026 (`claude/polar-backend-3nov`, `fe0a6e65`),
identico nei file Polar al ramo integrato `claude/provider-integrazione-sito-7nov`
(`a8f00ada`); portato da solo su `main` il 10/11/2026, senza Garmin.

Contratto: `POLAR-RICHIESTA-CONTRATTO-BACKEND-27OTT.md` (v0, proposta). Gli URL e il flusso AccessLink v3 vengono dal kit ufficiale `polarofficial/accesslink-example-python` (MIT, commit `1bc8b890ce3d86dc9310939323dbef156cff5617`); la licenza e' in `docs/third-party/polar-accesslink-example-python.LICENSE.txt`.

## Cosa c'e'

| Contratto | File | Stato |
|---|---|---|
| 6.1 stato | `gestori.ts` `gestisciStato`, `app/api/v1/polar/connection` GET | provato con archivio finto e con lo store vero via PostgREST |
| 6.2 avvio, 6.3 annulla | `gestisciAvvio`, `gestisciAnnulla` | idem |
| 6.4 callback (browser) | `gestisciCallback`, `app/api/v1/oauth/polar/callback` | idem |
| 6.5 completamento | `gestisciCompleta` | idem, compresi due completamenti concorrenti |
| 6.7 scollegamento | `gestisciScollega`, DELETE | idem |
| 6.8 lettura `esercizi` | `gestisciEsercizi`, `app/api/v1/polar/dati/esercizi` | idem |
| custodia a riposo | `custodia.ts` (AES-256-GCM, AAD proprietario+scopo) | provata |
| client AccessLink | `accesslink.ts` | provato con `fetch` finto; MAI contro Polar vero |
| archivio | `store.ts`, `store-memoria.ts` (prove), `store-supabase.ts` | Supabase provato su PG17 Supabase usa-e-getta + PostgREST (`supabase/tests/polar/prova-migration-polar.sh`), MAI su Production |
| guardia delle route | `cablaggio.ts` `rispondiJson`/`rispondiPagina` | un'eccezione diventa `500 errore_interno` (JSON) o la pagina `non_disponibile`; log solo con il codice |

## Cosa NON c'e' (resta nel contratto)

`verify` (6.6), `dati/aggiorna` e le categorie diverse da `esercizi` (6.8), lo stato `permessi_parziali`, `scaduto` per durata, notifiche e webhook, il ritiro di `/api/v1/oauth/polar/exchange` (6.9: va fatto SOLO dopo il riallineamento dell'app, perche' la 191 pubblicata lo usa ancora).

## Passi esterni (nessuno fatto)

1. **Pannello Polar (E1)**: aggiungere `https://www.fitmesh.fit/api/v1/oauth/polar/callback` ai redirect del client; lasciare quello della 191.
2. **Prova reale (E4)**: un account Polar con un dispositivo e un esercizio recente.
3. **Licenza (E5)**: «Polar API Limited License Agreement» (https://www.polar.com/en/legal/polar-api-agreement).

## Scarti trovati nel modulo esistente `lib/oauth/polar-backend.ts` (non modificato)

- usa `x_user_id` di Polar come `member-id`: il contratto vuole un identificativo opaco del backend;
- restituisce all'app `access_token` e `x_user_id`;
- in errore inoltra `polarStatus` e `polarBody` di Polar;
- redirect di ripiego (`https://fitmesh.fit/oauth/polar/callback`) diverso da quello che la 191 invia (`https://www.fitmesh.fit/oauth/polar/callback`).

Restano cosi' finche' la 191 e' pubblicata: correggerli cambierebbe il contratto che la 191 legge.
