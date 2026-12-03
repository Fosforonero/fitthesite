# lib/polar: backend Polar AccessLink

**Stato all'11/11/2026: sul ramo, NON in Production.** Migration vera in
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
| corse lettura/scollegamento | `store.ts` `aggiornaSeInvariata`, usata da `gestisciEsercizi` e `gestisciScollega` | ogni scrittura condizionata a generazione e stato letti prima (11/11, revisione R2); provata con archivio finto e forma dell'UPDATE (`store-supabase.test.ts`); NON provata via PostgREST |
| revoca alla cancellazione dell'account | trigger `polar_connessioni_accoda_revoca` + `polar_revoche_pendenti` (migration), `revoche.ts`, `app/api/cron/polar-revoche` | 11/11, revisione R3; trigger provato su PG17 dell'host (`supabase/tests/polar/prova-revoche-pg-host.sh`), svuotamento con archivio finto; MAI contro Polar vero |

## Cosa NON c'e' (resta nel contratto)

`verify` (6.6), `dati/aggiorna` e le categorie diverse da `esercizi` (6.8), lo stato `permessi_parziali`, `scaduto` per durata, notifiche e webhook.

## Passi esterni (nessuno fatto)

1. **Pannello Polar (E1)**: aggiungere `https://www.fitmesh.fit/api/v1/oauth/polar/callback` ai redirect del client, SOLO dopo il deploy del ritiro dell'exchange vecchio; quello vecchio `https://www.fitmesh.fit/oauth/polar/callback` non serve piu' e si puo' togliere (la 191 non avvia Polar).
2. **Prova reale (E4)**: un account Polar con un dispositivo e un esercizio recente.
3. **Licenza (E5)**: «Polar API Limited License Agreement» (https://www.polar.com/en/legal/polar-api-agreement).

## Exchange vecchio: RITIRATO (11/11/2026)

`POST /api/v1/oauth/polar/exchange` risponde sempre `410 {"error":"endpoint_ritirato"}`:
nessuna variabile letta, nessuna rete, nessun log. Restituiva un token Polar a
chiunque presentasse un `code` (niente JWT, niente PKCE; revisione del 10/11,
rilievo R1). Il modulo `lib/oauth/polar-backend.ts`, importato solo da quella
route, e' cancellato. La 191 pubblicata non raggiunge la route (Polar «In
arrivo», `kIngestingProviderIds` senza `polar`, tag `v3.10.0+191`); la 192 usa
`/api/v1/polar`. Prova: `app/api/v1/oauth/polar/exchange/route.test.ts`.
