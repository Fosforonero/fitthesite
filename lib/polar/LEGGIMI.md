# lib/polar: lotto backend Polar AccessLink (3/11/2026)

**Stato: codice scritto in un worktree separato, NON in produzione, NON deployato, migration NON applicata.** Il flag `POLAR_DIRECT_ENABLED` e' spento per default: con il flag spento ogni route risponde `non_disponibile` senza JWT e senza chiamate a Polar o al database.

Contratto: `POLAR-RICHIESTA-CONTRATTO-BACKEND-27OTT.md` (v0, proposta). Gli URL e il flusso AccessLink v3 vengono dal kit ufficiale `polarofficial/accesslink-example-python` (MIT, commit `1bc8b890ce3d86dc9310939323dbef156cff5617`); la licenza e' in `docs/third-party/polar-accesslink-example-python.LICENSE.txt`.

## Cosa c'e'

| Contratto | File | Stato |
|---|---|---|
| 6.1 stato | `gestori.ts` `gestisciStato`, `app/api/v1/polar/connection` GET | provato con archivio e Polar finti |
| 6.2 avvio, 6.3 annulla | `gestisciAvvio`, `gestisciAnnulla` | idem |
| 6.4 callback (browser) | `gestisciCallback`, `app/api/v1/oauth/polar/callback` | idem |
| 6.5 completamento | `gestisciCompleta` | idem |
| 6.7 scollegamento | `gestisciScollega`, DELETE | idem |
| 6.8 lettura `esercizi` | `gestisciEsercizi`, `app/api/v1/polar/dati/esercizi` | idem |
| custodia a riposo | `custodia.ts` (AES-256-GCM, AAD proprietario+scopo) | provata |
| client AccessLink | `accesslink.ts` | provato con `fetch` finto |
| archivio | `store.ts` (interfaccia), `store-memoria.ts` (prove), `store-supabase.ts` | **Supabase MAI eseguito contro un database** |

## Cosa NON c'e' (resta nel contratto)

`verify` (6.6), `dati/aggiorna` e le categorie diverse da `esercizi` (6.8), lo stato `permessi_parziali`, `scaduto` per durata, notifiche e webhook, il ritiro di `/api/v1/oauth/polar/exchange` (6.9: va fatto SOLO dopo il riallineamento dell'app, perche' oggi l'app lo usa).

## Cosa serve per accenderlo (nessuno di questi passi e' stato fatto)

1. **Migration**: `supabase/proposte-non-applicate/20261103180000_polar_connessioni_PROPOSTA_non_applicata.sql`. La applica Matteo, dopo averla provata su un database di prova.
2. **Variabili**: `POLAR_CLIENT_ID`, `POLAR_CLIENT_SECRET`, `POLAR_TOKEN_ENC_KEY` (32 byte in base64, NUOVA), poi `POLAR_DIRECT_ENABLED=true`.
3. **Pannello Polar (E1)**: registrare `https://www.fitmesh.fit/api/v1/oauth/polar/callback` come redirect. Oggi il vecchio modulo usa `https://fitmesh.fit/oauth/polar/callback`.
4. **App**: cablaggio dello snapshot, manifest (host `polar`), cancello d'uso, e il ritiro dell'exchange.
5. **Prova reale (E4)**: un account Polar con un dispositivo e un esercizio recente. Senza, si prova il collegamento e non la lettura.
6. **Licenza (E5)**: perimetro AI/esportazioni/terzi.

## Scarti trovati nel modulo esistente `lib/oauth/polar-backend.ts` (non modificato)

- usa `x_user_id` di Polar come `member-id`: il contratto vuole un identificativo opaco del backend;
- restituisce all'app `access_token` e `x_user_id`;
- in errore inoltra `polarStatus` e `polarBody` di Polar;
- redirect diverso da quello del contratto.
