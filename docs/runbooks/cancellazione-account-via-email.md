# Runbook: cancellazione dell'account richiesta via email (FitMesh)

193, 27/11/2026. Per le richieste che arrivano a `privacy@fitmesh.fit`
(percorso «By email, without logging in» della pagina `/delete-account`).
Lo esegue solo Matteo, o chi lui incarica, sul progetto Supabase di
produzione. Nessun agente lo esegue da solo.

## Perché esiste

La pagina `/delete-account` e l'informativa (sezione 7) dicono che, se
l'utente aveva collegato Garmin direttamente, FitMesh chiede a Garmin di
revocare l'accesso e riprova per al massimo 7 giorni da quando la richiesta è
registrata. Garmin lo chiede [DOC Garmin OAuth2 PKCE 2.0 §6, «Delete User
Registration»: «This endpoint must be called if the 3rd party website or
application provides a "Delete My Account" or "Disconnect" mechanism»].

La coda delle revoche vede **solo** le richieste segnate in
`public.privacy_consents.data_deletion_requested_at`, come fa il sito
(`app/(frontend)/[locale]/app/settings/DeleteAccountSection.tsx`). Se invece
l'utente si cancella direttamente (Dashboard → Authentication → Delete user,
oppure `delete from auth.users`), la cascata cancella la connessione Garmin
coi token **prima** che la coda li prenda: la revoca non si può più fare e
resta solo il conteggio `persa_in_cascata` (avviso
`revoche_garmin_perse_in_cascata` nei log). In quel caso la frase della
pagina sarebbe falsa per chi ha scritto via email.

Per questo il passo 3 è **obbligatorio** e va fatto **prima** di qualsiasi
cancellazione.

## Passi

1. **Verifica dell'identità**, come dice la pagina: la richiesta arriva
   dall'indirizzo email dell'account; in caso di dubbio una domanda di
   verifica. Mai cancellare se il mittente non corrisponde.

2. **Trova l'utente** (SQL Editor, sola lettura):

   ```sql
   select id, email, created_at from auth.users where lower(email) = lower('<email del mittente>');
   ```

   Nessuna riga: rispondi che non c'è un account con quell'indirizzo. Più
   righe: fermati e chiedi a Matteo.

3. **Segna la richiesta come fa il sito** (obbligatorio). Non sposta in
   avanti una richiesta già fatta dal sito (`coalesce`):

   ```sql
   insert into public.privacy_consents (user_id, data_deletion_requested_at)
   values ('<user_id>', now())
   on conflict (user_id) do update
     set data_deletion_requested_at =
       coalesce(public.privacy_consents.data_deletion_requested_at, excluded.data_deletion_requested_at);

   insert into public.audit_logs (user_id, action, detail)
   values ('<user_id>', 'deletion_requested', '{"method": "email", "grace_hours": 24}'::jsonb);
   ```

   - Il trigger `garmin_ferma_alla_richiesta_di_cancellazione` (migrazione
     `20261127200000`) ferma subito importazioni e rinnovi ordinari Garmin
     (`attiva` → `scollegamento_incerto`) e annulla i collegamenti in corso.
   - Da qui `gdpr_process_deletions` (pg_cron ogni 10 minuti) cancella
     `profiles` e `auth.users` dopo 24 ore, come per il sito.
   - Se l'insert fallisce per la chiave verso `profiles` (account senza
     profilo): fermati e chiedi a Matteo. Non cancellare a mano.

4. **Controlla se c'è Garmin diretto** (sola lettura):

   ```sql
   select stato, ultimo_errore, access_cifrato is not null as ha_token
     from garmin_privato.connessioni where user_id = '<user_id>';
   ```

   - Nessuna riga: niente Garmin diretto, vai al passo 6.
   - Lo schema `garmin_privato` non esiste: le migrazioni Garmin non sono
     ancora in produzione, vai al passo 6.
   - Stato ancora `attiva` dopo il passo 3: il trigger non è scattato e le
     importazioni Garmin non sono ferme. Non andare avanti: fermati e chiedi a Matteo.

5. **Aspetta il cron orario `garmin-revoche`** (`/api/cron/garmin-revoche`,
   al minuto 7 di ogni ora, `vercel.json`). Dopo la prima esecuzione rifai la
   query del passo 4. Atteso: `stato = 'chiusa'`, `ha_token = false`
   (revoca riuscita, oppure token passati alla coda: `ultimo_errore =
   'revoca_in_coda'`; da lì la coda riprova da sola).
   - Ancora `scollegamento_incerto` o `scollegamento_in_corso` con
     `ha_token = true`: **non cancellare**. Guarda la scheda Cron Jobs di
     Vercel: 503 `garmin_configurazione_incompleta` = credenziali Garmin
     assenti; 401 = `CRON_SECRET` sbagliato. Aspetta l'ora dopo. Le 24 ore di
     `gdpr_process_deletions` lasciano circa 24 esecuzioni.
   - Stato della coda, solo numeri:
     `select public.garmin_revoche_stato(now());`

6. **Cancellazione.** Lascia che la faccia `gdpr_process_deletions` alle 24
   ore dal passo 3 (come per il sito). Se serve cancellare prima, solo
   **dopo** il passo 5 superato (o il passo 4 senza righe), con Dashboard →
   Authentication → Delete user. Mai prima.

7. **Verifica** dopo le 24 ore:

   ```sql
   select count(*) from auth.users where id = '<user_id>';  -- atteso 0
   ```

   Se l'utente c'è ancora: caso noto dei proprietari di gruppi Mesh
   Famiglia o palestra (la cancellazione può fallire in silenzio, sprint
   P0.4E). Guarda nei log di Postgres `gdpr deletion skipped` e chiedi a
   Matteo.

8. **Risposta all'utente.** Conferma la cancellazione. Se aveva Garmin
   diretto: FitMesh ha chiesto a Garmin di revocare l'accesso e, se Garmin non
   ha risposto, riprova in automatico; i dati per la revoca si cancellano
   entro 7 giorni dalla registrazione della richiesta di cancellazione
   (il passo 3). Può controllare o revocare da sé in Garmin
   Connect.

## Mai

- Cancellare l'utente prima del passo 3, o prima del passo 5 se c'è Garmin
  diretto.
- Copiare l'ID utente Garmin, i token o l'ID FitMesh nel ticket, nell'email
  di risposta o in un documento.
- Ripetere il passo 3 per «far ripartire» le 24 ore: `coalesce` lo impedisce
  apposta.

## Limiti

- Questo runbook copre la revoca Garmin. Altri collegamenti diretti non sono
  descritti qui.
- Se le credenziali Garmin mancano in produzione per tutte le 24 ore, la
  connessione arriva alla cascata coi token e la revoca si perde (contata,
  con avviso). Vale anche per il sito. Vedi GARMIN-POLAR.md §8.7.
