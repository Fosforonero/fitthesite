/**
 * Copy per /delete-account (pagina pubblica, non localizzata, richiesta da
 * Google Play e App Store: cancellazione account fuori dall'app, e
 * cancellazione dati senza cancellare l'account, dichiarata su Play Console
 * Data Safety).
 *
 * Solo EN (sorgente) + IT per ora: le altre 13 lingue del sito restano fuori
 * scope, la pagina serve inglese di default con l'italiano disponibile via
 * toggle.
 *
 * Sprint di completamento (2026-07-14) — fatti verificati, non inventati:
 *  - Cancellazione SOLO dati (non account): `deleteMetricsForRange()` in
 *    `AppFitmesh/flutter_app/lib/features/settings/data/data_export_service.dart`,
 *    invocata da Impostazioni -> Privacy & dati -> "Elimina dati
 *    sincronizzati..." (stringhe esatte verificate in app_en.arb/app_it.arb).
 *    Cancella solo `fitness_metrics` nel periodo scelto (7/30/90 giorni o
 *    intervallo personalizzato); account, impostazioni e device collegati
 *    non vengono toccati. Nessun equivalente sulla dashboard web ad oggi
 *    (verificato: solo cancellazione account completo in
 *    `app/(frontend)/[locale]/app/settings/DeleteAccountSection.tsx`).
 *  - 24 ore per la dashboard web: da
 *    supabase/migrations/20260616090000_gdpr_deletion_execution.sql
 *    (`gdpr_process_deletions`, job pg_cron interno a Postgres — non un cron
 *    Vercel, quindi non soggetto al limite "solo daily" di vercel.json/Hobby
 *    plan). Verificato 2026-07-14 via query dirette: il job esiste, è attivo,
 *    gira ogni 10 minuti, le ultime esecuzioni sono tutte "succeeded", e
 *    zero richieste pendenti hanno più di 24 ore. Il caso limite noto
 *    (proprietari di gruppo Mesh Famiglia/palestra possono far fallire
 *    silenziosamente la propria cancellazione) resta non corretto, spostato
 *    allo sprint separato P0.4E. Finche' non e' risolto, i percorsi
 *    presentati come affidabili sono SOLO: cancellazione immediata dall'app
 *    mobile, e richiesta manuale via privacy@fitmesh.fit (verificata da una
 *    persona). La dashboard web puo' essere menzionata SOLO con la frase
 *    esatta concordata (vedi `timelineBody`), senza garanzia di
 *    completamento automatico.
 *  - Cancellazione immediata da app mobile: da
 *    AppFitmesh/docs/account-deletion/delete_current_user.sql (`delete_current_user()`,
 *    nessuna grace, invocata direttamente da app Flutter — fuori scope, non modificata).
 *  - Dati anonimizzati non cancellati (audit_logs, admin_events): da
 *    supabase/migrations/20260513120005_init_consents_settings.sql
 *    (`anonymize_user_audit_on_delete`).
 *  - Backup: il progetto Supabase e' su piano Free (verificato via API
 *    2026-07-14), che NON ha point-in-time recovery ne' backup giornalieri
 *    garantiti (feature Pro+ secondo la documentazione ufficiale). Il claim
 *    precedente "rotazione 7 giorni" era falso e non riverificabile, rimosso.
 *    Hotfix P0.5A0 (stesso giorno): FitMesh non crea ancora backup propri
 *    (in disegno separato, non ancora attivo — vedi sprint P0.5A/P0.5B); il
 *    testo pubblico dichiara questo E segnala che il fornitore del database
 *    puo' comunque conservare copie tecniche indipendenti (fino a 7 giorni,
 *    non garantito da FitMesh). Non affermare "nessuna copia rimane in
 *    assoluto": non e' verificabile lato fornitore. Quando il backup cifrato
 *    FitMesh sara' realmente operativo (post primo restore drill riuscito),
 *    questo testo va aggiornato a una retention reale fino a 30 giorni, mai
 *    prima.
 *
 * 27/11/2026 (193, revoca Garmin alla cancellazione, GARMIN-POLAR.md §8.11):
 * tolta la frase «does not ... disconnect anything», inesatta per Garmin
 * collegato direttamente. Fatti verificati nel codice del ramo:
 *  - stop: `scollegaInizia` (app) e il trigger su privacy_consents (sito,
 *    migrazione 20261127200000) tolgono la connessione da `attiva`: niente
 *    piu' importazioni ne' rinnovi ordinari (rinnovo programmato, verify,
 *    start); l'accesso si usa solo per la revoca (lib/garmin/revoche.ts);
 *  - richiesta a Garmin: route DELETE /api/v1/garmin/connection con
 *    `cancellazione_account` (app e pagina del sito) e cron orario
 *    garmin-revoche per le richieste dal sito non arrivate;
 *  - tentativi automatici e cancellazione dei dati di revoca entro 7 giorni
 *    (POLITICA_REVOCHE.giorniDichiarati; scadenza della riga 165 ore, cosi'
 *    regge anche il caso peggiore del sito: passaggio alla coda dal cron fino a
 *    1 ora dopo, pulizia fino a 1 ora dopo la scadenza), poi riga cancellata
 *    anche senza revoca (garmin_revoche_scadute); riga cancellata subito a
 *    revoca riuscita o non piu' necessaria/possibile;
 *  - revisione 27/11 notte: NON «nessun legame con l'account». La riga in coda
 *    non ha user_id, ma la connessione chiusa conserva l'ID Garmin fino alla
 *    cascata dell'account (app: subito; sito: 24 ore): fino ad allora una join
 *    ritrova l'account. Dopo la cascata no;
 *  - i giorni contano da quando la richiesta e' registrata: app (route DELETE),
 *    sito (privacy_consents dal browser) ed email (l'operatore segna la
 *    richiesta come il sito: docs/runbooks/cancellazione-account-via-email.md);
 *  - revoca da Garmin Connect: OAuth2 PKCE 2.0 §7 (deregistrazione).
 * Formulazione condizionale («If you connected Garmin to FitMesh directly»):
 * vera prima e dopo l'apertura pubblica di Garmin diretto. Fonte: en.
 * Derivato: it. Controllo nativo: non fatto. Pubblicabile solo con la voce
 * approvata da Matteo (SITE-WRITING 17).
 *
 * 1/12/2026 (193, Polar AccessLink, T12 da approvare;
 * .claude/stato-lavoro/193/integrazioni-dirette/polar-privacy-sito.md):
 * whatKeptPolarBody ed externalPolarBody, paragrafi separati perche' Polar ha
 * un'altra ancora dei giorni. Fatti verificati nel codice del ramo:
 *  - app: DELETE /api/v1/polar/connection con `cancellazione_account` prima di
 *    delete_current_user (app polar_collegamento.dart);
 *  - sito ed email: nessuna chiamata a Polar fino alla cascata da auth.users
 *    (gdpr_process_deletions o cancellazione dell'operatore); il trigger della
 *    migrazione 20261110130000 accoda polar_revoche_pendenti (user_id + token e
 *    ID Polar cifrati, nessun dato di salute);
 *  - cron giornaliero polar-revoche (vercel.json); voce cancellata a revoca
 *    riuscita o non piu' possibile (401/403/404) e comunque dal tetto
 *    POLITICA_REVOCHE_POLAR (141 ore + un giorno di cron < 7 giorni dalla
 *    cancellazione dell'account), lib/polar/revoche.ts.
 * 3/12/2026 (194, dopo M1 nell'app, e1545fcaa): gli allenamenti Polar sono
 * solo sul telefono (mai nel cloud salute), quindi la cancellazione dal sito o
 * via email non li tocca; quella dall'app li toglie dal telefono che la fa
 * (pulizia locale dopo la conferma del server). externalPolarBody lo dice in
 * apertura. 3/12 pomeriggio: cita «Elimina dal telefono» in Fonti dati (app
 * 88809d431, offerto a Polar non collegato) e, con l'esito di 03b7d022e, che
 * il pulsante toglie solo la copia del telefono: gli allenamenti salvati nel
 * cloud da una versione precedente possono tornare (stessa frase di
 * PRIVACY_POLAR.s7; la decisione sui dati del server e' di Matteo).
 * 3/12/2026 sera (rilievo dei revisori, C-SITO 1): externalPolarBody si apre
 * dicendo che descrive le versioni successive dell'app, non quella oggi negli
 * store (nella 192 «Elimina dal telefono» non c'e' e il token torna all'app:
 * PRIVACY_POLAR.s6).
 * Fonte: en. Derivato: it. Controllo nativo: non fatto. Pubblicabile solo con
 * la voce approvata da Matteo (SITE-WRITING 17).
 */

export type DeleteAccountCopy = {
  metaTitle: string;
  metaDescription: string;
  kicker: string;
  h1: string;
  lastUpdated: string;
  intro: string;
  toggleLabel: string;
  howTitle: string;
  howAppTitle: string;
  howAppBody: string;
  howEmailTitle: string;
  howEmailBody: string;
  emailButtonLabel: string;
  identityTitle: string;
  identityBody: string;
  dataOnlyTitle: string;
  dataOnlyBody: string;
  whatDeletedTitle: string;
  whatDeletedIntro: string;
  whatDeletedItems: string[];
  whatKeptTitle: string;
  whatKeptBody: string;
  /** 1/12/2026 (T12, Polar): paragrafo a se', dopo whatKeptBody. */
  whatKeptPolarBody: string;
  backupsTitle: string;
  backupsBody: string;
  backupsLinkLabel: string;
  externalTitle: string;
  externalBody: string;
  /** 1/12/2026 (T12, Polar): paragrafo a se', dopo externalBody. */
  externalPolarBody: string;
  purchasesTitle: string;
  purchasesBody: string;
  timelineTitle: string;
  timelineBody: string;
  faqTitle: string;
  faq: { q: string; a: string }[];
  privacyLinkLabel: string;
  supportLinkLabel: string;
};

export const DELETE_ACCOUNT_EMAIL_SUBJECT = "FitMesh account deletion request";

export const DELETE_ACCOUNT_COPY: { en: DeleteAccountCopy; it: DeleteAccountCopy } = {
  en: {
    metaTitle: "Delete your FitMesh account",
    metaDescription:
      "How to permanently delete your FitMesh account and data, from the app or by email. No login required to start.",
    kicker: "Account & data",
    h1: "Delete your FitMesh account",
    lastUpdated: "Last updated: November 27, 2026",
    intro:
      "FitMesh is an app published by Fosforonero (Fosforonero di Matteo Pizzi). This is the official account deletion page for FitMesh, reachable without installing or opening the app, as required by Google Play and the App Store.",
    toggleLabel: "Italiano",
    howTitle: "How to delete your account",
    howAppTitle: "From the mobile app (immediate)",
    howAppBody:
      "In the FitMesh mobile app, go to Settings and choose Delete my account. You'll be asked to type a confirmation phrase. This deletes your account and all its data immediately and cannot be undone.",
    howEmailTitle: "By email, without logging in",
    howEmailBody:
      "Email us from the address linked to your account and ask us to delete it. We verify it's really you, then delete your account and its data ourselves.",
    emailButtonLabel: "Email us to delete my account",
    identityTitle: "Verifying it's you",
    identityBody:
      "When you delete your account from inside the app, you're already signed in, so your session verifies your identity. When you ask by email, we check that the request comes from the email address on your account, and we may ask a follow-up question before processing it. We never delete an account based on an email alone if the sender address doesn't match the account.",
    dataOnlyTitle: "Delete your data without deleting your account",
    dataOnlyBody:
      "If you'd rather keep your account and just clear your synced health data, you can do that from the mobile app: go to Settings, then Privacy & data, then Delete synced data. Pick a period (the last 7, 30, or 90 days, or a custom date range) and type DELETE to confirm. This permanently removes your steps, heart rate, sleep, and every other synced metric for that period. Your account, your settings, and your connected devices are not touched. This isn't available yet from the web dashboard; email privacy@fitmesh.fit if you'd like it done that way instead.",
    whatDeletedTitle: "What gets deleted",
    whatDeletedIntro:
      "Deleting your account permanently removes your sign-in credentials and, with them, everything tied to your profile:",
    whatDeletedItems: [
      "Your profile and account settings",
      "Your health data history: steps, heart rate, sleep, SpO2, HRV, workouts and any other metric synced to FitMesh",
      "Devices and pairing codes connected to your account",
      "Any Mesh Family group you own, plus your membership in groups you belong to",
      "Your subscription record stored in our system (see Subscriptions and purchases below for what this does not affect)",
    ],
    whatKeptTitle: "What we keep, and why",
    whatKeptBody:
      "A small amount of technical information survives in anonymized form: security and error logs, and an internal record that a deletion took place. Both have your identity stripped out as part of the deletion itself, so neither can be traced back to you afterwards. We keep them briefly for troubleshooting and fraud prevention, as described in our Privacy Policy. If you connected Garmin to FitMesh directly, we also keep the data needed to complete the revocation of FitMesh's access at Garmin, and delete it within 7 days from when your deletion request is registered: see Data held by other services below.",
    whatKeptPolarBody:
      "If you connected Polar to FitMesh directly and the revocation of FitMesh's access at Polar has not succeeded by the time your account is deleted, we also keep the internal identifier of the deleted account and the encrypted access data needed to complete it. This is not anonymized, and we delete it within 7 days from when your account is deleted: see Data held by other services below.",
    backupsTitle: "Backups",
    backupsBody:
      "FitMesh does not currently create or retain separate database backups. Our database provider may retain platform recovery copies for up to 7 days under its current backup cycle. After account deletion, any data remaining in those copies is not used by FitMesh for normal processing and expires with the provider's backup cycle.",
    backupsLinkLabel: "Read our Privacy Policy",
    externalTitle: "Data held by other services",
    externalBody:
      "FitMesh reads data from directly connected sources (such as Health Connect, Apple Health, Suunto, or a Colmi smart ring over Bluetooth) and indirect sources synced through Health Connect or Apple Health (such as Garmin or Samsung Health). Deleting your FitMesh account only deletes the copy stored inside FitMesh. It does not delete or change your data in those other services. If you connected Garmin to FitMesh directly (not through Health Connect or Apple Health), once your deletion request is registered (right away from the app or the web dashboard; after we verify your identity if you ask by email), FitMesh stops importing your Garmin data and stops the regular renewal of its Garmin access; from then on it uses that access only to ask Garmin to revoke it. If Garmin does not respond, FitMesh retries automatically for up to 7 days from when your deletion request is registered. The data kept for this (your Garmin user ID and the encrypted access tokens) is stored separately from your FitMesh account, which is then deleted: while the account still exists, your Garmin user ID can link this data back to the account; once the account is deleted, it no longer can. This data is deleted as soon as the revocation succeeds or is no longer needed or possible, and in any case within 7 days from when your deletion request is registered, even if it has not succeeded. You can also revoke FitMesh's access yourself at any time in Garmin Connect. If you also want your data removed from those other services, you need to do that separately, directly with each provider.",
    externalPolarBody:
      "This paragraph describes the direct Polar connection in later versions of the app, not the version currently in the stores. Polar workouts are stored only on the phone: deleting your account from the app removes them from the phone you delete it from, while deleting it from the website or by email does not touch the phone. To remove them there, use “Delete from phone” on the Polar row in Data sources when Polar is not connected, or “Sign out and remove my data from this phone” in the app. “Delete from phone” removes only the copy on the phone: if, with an earlier version of the app and sending health data to the cloud turned on, some Polar workouts were also saved in the FitMesh health cloud, it does not delete them from the server, and those workouts can come back to the phone with a full sync from the cloud or appear on the app's main screen, read from the server. If you connected Polar to FitMesh directly, deleting your account from the app immediately tries to have Polar revoke FitMesh's access to your Polar data; from the website or by email, the revocation starts when the account is actually deleted. To close the access sooner, disconnect Polar in the app. If Polar does not respond, FitMesh retries once a day. The data kept for this (the internal identifier of the deleted account, and the encrypted Polar access token and user ID) contains no health data and is deleted as soon as the revocation succeeds or is no longer possible, and in any case within 7 days from when your account is deleted, even if it has not succeeded. You can also revoke FitMesh's access yourself at any time from your Polar account.",
    purchasesTitle: "Subscriptions and purchases",
    purchasesBody:
      "If you subscribed or bought FitMesh Pro through Google Play or the App Store, deleting your FitMesh account does not cancel that subscription and does not issue a refund. Apple and Google handle billing on their own systems. To cancel a subscription or request a refund, use your Google Play or App Store account settings directly.",
    timelineTitle: "How long it takes",
    timelineBody:
      "These three paths take different amounts of time because each one verifies who you are differently. Deletion from the mobile app happens immediately, because you're already signed in on that device and there's nothing left to check. Deletion requested by email is carried out by us after we verify your identity, since anyone could otherwise write in claiming to be you. Requests made from the web dashboard enter a 24-hour grace period. If the deletion is not completed, contact privacy@fitmesh.fit.",
    faqTitle: "Frequently asked questions",
    faq: [
      {
        q: "Can I cancel a deletion request?",
        a: "Deletion started from the mobile app is immediate and cannot be cancelled. For anything else, contact privacy@fitmesh.fit.",
      },
      {
        q: "Does this delete my data in Health Connect, Garmin, Fitbit, or Apple Health?",
        a: "No. FitMesh only deletes its own copy of your data. Data stored by those services stays there; remove it directly through each provider if you want it gone too.",
      },
      {
        q: "Will deleting my FitMesh account cancel my Google Play or App Store subscription?",
        a: "No, and it won't refund a purchase either. Subscriptions and purchases are managed by Apple or Google, not by FitMesh. Cancel or request a refund from your Google Play or App Store account.",
      },
      {
        q: "I don't have the app installed anymore. Can I still get my account deleted?",
        a: "Yes. Email privacy@fitmesh.fit from the address linked to your account; you don't need the app or a login to start the process.",
      },
    ],
    privacyLinkLabel: "Privacy Policy",
    supportLinkLabel: "Support",
  },
  it: {
    metaTitle: "Elimina il tuo account FitMesh",
    metaDescription:
      "Come eliminare definitivamente il tuo account FitMesh e i tuoi dati, dall'app o via email. Nessun login richiesto per iniziare.",
    kicker: "Account e dati",
    h1: "Elimina il tuo account FitMesh",
    lastUpdated: "Ultimo aggiornamento: 27 novembre 2026",
    intro:
      "FitMesh e' un'app pubblicata da Fosforonero (Fosforonero di Matteo Pizzi). Questa e' la pagina ufficiale per la cancellazione dell'account FitMesh, raggiungibile senza installare o aprire l'app, come richiesto da Google Play e dall'App Store.",
    toggleLabel: "English",
    howTitle: "Come eliminare il tuo account",
    howAppTitle: "Dall'app mobile (immediata)",
    howAppBody:
      "Nell'app mobile FitMesh, vai in Impostazioni e scegli Elimina il mio account. Ti verra' chiesto di digitare una frase di conferma. Questo elimina immediatamente il tuo account e tutti i suoi dati; non puo' essere annullato.",
    howEmailTitle: "Via email, senza accedere",
    howEmailBody:
      "Scrivici dall'indirizzo collegato al tuo account e chiedici di eliminarlo. Verifichiamo che sia davvero tu, poi eliminiamo noi stessi il tuo account e i suoi dati.",
    emailButtonLabel: "Scrivici per eliminare il mio account",
    identityTitle: "Verifica della tua identita'",
    identityBody:
      "Quando elimini l'account dall'app, hai gia' effettuato l'accesso, quindi la tua sessione verifica la tua identita'. Quando lo chiedi via email, controlliamo che la richiesta arrivi dall'indirizzo email del tuo account e potremmo farti una domanda di verifica prima di procedere. Non eliminiamo mai un account solo sulla base di un'email se l'indirizzo del mittente non corrisponde a quello dell'account.",
    dataOnlyTitle: "Elimina i tuoi dati senza eliminare l'account",
    dataOnlyBody:
      "Se preferisci mantenere il tuo account e cancellare solo i dati di salute sincronizzati, puoi farlo dall'app mobile: vai in Impostazioni, poi Privacy e dati, poi Elimina dati sincronizzati. Scegli un periodo (gli ultimi 7, 30 o 90 giorni, oppure un intervallo di date personalizzato) e digita ELIMINA per confermare. Questo rimuove in modo permanente i tuoi passi, la frequenza cardiaca, il sonno e ogni altra metrica sincronizzata per quel periodo. Il tuo account, le tue impostazioni e i dispositivi collegati non vengono toccati. Questa opzione non e' ancora disponibile dalla dashboard web; scrivi a privacy@fitmesh.fit se preferisci che venga fatto in quel modo.",
    whatDeletedTitle: "Cosa viene eliminato",
    whatDeletedIntro:
      "Eliminare il tuo account rimuove in modo permanente le tue credenziali di accesso e, con esse, tutto cio' che e' legato al tuo profilo:",
    whatDeletedItems: [
      "Il tuo profilo e le impostazioni dell'account",
      "Lo storico dei tuoi dati di salute: passi, frequenza cardiaca, sonno, SpO2, HRV, allenamenti e ogni altra metrica sincronizzata con FitMesh",
      "I dispositivi e i codici di abbinamento collegati al tuo account",
      "Ogni gruppo Mesh Famiglia di cui sei proprietario, oltre alla tua appartenenza ai gruppi di cui fai parte",
      "Il record del tuo abbonamento memorizzato nel nostro sistema (vedi piu' sotto Abbonamenti e acquisti per cosa questo non riguarda)",
    ],
    whatKeptTitle: "Cosa conserviamo, e perche'",
    whatKeptBody:
      "Una piccola quantita' di informazioni tecniche sopravvive in forma anonima: log di sicurezza e di errore, e un record interno che attesta che una cancellazione ha avuto luogo. In entrambi i casi la tua identita' viene rimossa come parte della cancellazione stessa, quindi nessuno dei due puo' essere ricollegato a te in seguito. Li conserviamo brevemente per motivi di troubleshooting e prevenzione frodi, come descritto nella nostra Privacy Policy. Se avevi collegato Garmin direttamente a FitMesh, conserviamo anche i dati che servono a completare la revoca dell'accesso di FitMesh presso Garmin e li cancelliamo entro 7 giorni dalla registrazione della richiesta di cancellazione: vedi Dati presenti in altri servizi qui sotto.",
    whatKeptPolarBody:
      "Se avevi collegato Polar direttamente a FitMesh e la revoca dell'accesso di FitMesh presso Polar non e' ancora riuscita quando l'account viene cancellato, conserviamo anche l'identificativo interno dell'account cancellato e i dati di accesso cifrati che servono a completarla. Questi dati non sono in forma anonima e li cancelliamo entro 7 giorni dalla cancellazione dell'account: vedi Dati presenti in altri servizi qui sotto.",
    backupsTitle: "Copie di sicurezza",
    backupsBody:
      "FitMesh non crea né conserva attualmente backup separati del database. Il nostro fornitore del database può conservare copie tecniche di ripristino della piattaforma per un massimo di 7 giorni, secondo il ciclo di backup attuale. Dopo la cancellazione dell'account, eventuali dati residui presenti in tali copie non vengono utilizzati da FitMesh per il trattamento ordinario e vengono eliminati alla scadenza del ciclo del fornitore.",
    backupsLinkLabel: "Leggi la nostra Privacy Policy",
    externalTitle: "Dati presenti in altri servizi",
    externalBody:
      "FitMesh legge i dati da connessioni dirette (come Health Connect, Apple Health, Suunto o un anello smart Colmi via Bluetooth) e da sorgenti indirette sincronizzate tramite Health Connect o Apple Health (come Garmin o Samsung Health). Eliminare il tuo account FitMesh cancella solo la copia conservata dentro FitMesh. Non elimina e non modifica i tuoi dati in quegli altri servizi. Se avevi collegato Garmin direttamente a FitMesh (non tramite Health Connect o Apple Health), da quando la tua richiesta di cancellazione viene registrata (subito dall'app o dalla dashboard web; dopo la verifica della tua identita' se la chiedi via email) FitMesh smette di importare i tuoi dati Garmin e smette di rinnovare regolarmente il proprio accesso a Garmin; da allora usa quell'accesso solo per chiedere a Garmin di revocarlo. Se Garmin non risponde, FitMesh riprova in automatico per al massimo 7 giorni dalla registrazione della richiesta di cancellazione. I dati tenuti per questo (il tuo ID utente Garmin e i token di accesso cifrati) sono conservati separatamente dal tuo account FitMesh, che viene poi cancellato: finche' l'account esiste, l'ID utente Garmin permette di ricollegarli all'account; dopo la cancellazione dell'account non e' piu' possibile. Vengono cancellati appena la revoca riesce o non e' piu' necessaria o possibile e, in ogni caso, entro 7 giorni dalla registrazione della richiesta di cancellazione, anche se non e' riuscita. Puoi anche revocare tu stesso l'accesso di FitMesh in qualsiasi momento da Garmin Connect. Se vuoi che i tuoi dati vengano rimossi anche da quegli altri servizi, devi farlo separatamente, direttamente con ciascun fornitore.",
    externalPolarBody:
      "Questo paragrafo descrive il collegamento diretto a Polar nelle versioni successive dell'app, non la versione oggi negli store. Gli allenamenti Polar sono salvati solo sul telefono: la cancellazione dall'app li toglie dal telefono da cui la fai, mentre la cancellazione dal sito o via email non tocca il telefono. Per toglierli da lì usa nell'app «Elimina dal telefono» sulla riga Polar in Fonti dati, quando Polar non è collegato, oppure «Esci e rimuovi i miei dati da questo telefono». «Elimina dal telefono» toglie solo la copia del telefono: se con una versione precedente dell'app, e con l'invio dei dati salute al cloud attivo, alcuni allenamenti Polar sono stati salvati anche nel cloud salute di FitMesh, non li cancella dal server, e quegli allenamenti possono tornare sul telefono con una sincronizzazione completa dal cloud o comparire nella schermata principale dell'app, letti dal server. Se avevi collegato Polar direttamente a FitMesh, la cancellazione dall'app prova subito a far revocare da Polar l'accesso di FitMesh ai tuoi dati Polar; dal sito o via email la revoca parte quando l'account viene effettivamente cancellato. Per chiudere prima l'accesso, scollega Polar dall'app. Se Polar non risponde, FitMesh riprova una volta al giorno. I dati tenuti per questo (l'identificativo interno dell'account cancellato, il token di accesso e l'ID utente Polar cifrati) non contengono dati di salute e si cancellano appena la revoca riesce o non e' piu' possibile e, in ogni caso, entro 7 giorni dalla cancellazione dell'account, anche se non e' riuscita. Puoi anche revocare tu stesso l'accesso di FitMesh in qualsiasi momento dal tuo account Polar.",
    purchasesTitle: "Abbonamenti e acquisti",
    purchasesBody:
      "Se ti sei abbonato o hai acquistato FitMesh Pro tramite Google Play o l'App Store, eliminare il tuo account FitMesh non annulla quell'abbonamento e non genera un rimborso. Apple e Google gestiscono la fatturazione sui propri sistemi. Per annullare un abbonamento o richiedere un rimborso, usa direttamente le impostazioni del tuo account Google Play o App Store.",
    timelineTitle: "Quanto tempo ci vuole",
    timelineBody:
      "Questi tre percorsi richiedono tempi diversi perche' ciascuno verifica la tua identita' in modo diverso. L'eliminazione dall'app mobile avviene immediatamente, perche' hai gia' effettuato l'accesso su quel dispositivo e non c'e' altro da controllare. L'eliminazione richiesta via email viene eseguita da noi dopo aver verificato la tua identita', perche' altrimenti chiunque potrebbe scriverci fingendo di essere te. Le richieste effettuate dalla dashboard web prevedono un periodo di ripensamento di 24 ore. Se la cancellazione non viene completata, contatta privacy@fitmesh.fit.",
    faqTitle: "Domande frequenti",
    faq: [
      {
        q: "Posso annullare una richiesta di cancellazione?",
        a: "La cancellazione avviata dall'app mobile e' immediata e non puo' essere annullata. Per qualsiasi altro caso, contatta privacy@fitmesh.fit.",
      },
      {
        q: "Questo elimina i miei dati in Health Connect, Garmin, Fitbit o Apple Health?",
        a: "No. FitMesh elimina solo la propria copia dei tuoi dati. I dati conservati da quei servizi restano li'; rimuovili direttamente tramite ciascun fornitore se vuoi eliminarli anche da li'.",
      },
      {
        q: "Eliminare il mio account FitMesh annulla il mio abbonamento Google Play o App Store?",
        a: "No, e non rimborsa nemmeno un acquisto. Abbonamenti e acquisti sono gestiti da Apple o Google, non da FitMesh. Annulla o richiedi un rimborso dal tuo account Google Play o App Store.",
      },
      {
        q: "Non ho piu' l'app installata. Posso comunque far eliminare il mio account?",
        a: "Si'. Scrivi a privacy@fitmesh.fit dall'indirizzo collegato al tuo account; non ti servono l'app o un login per iniziare il processo.",
      },
    ],
    privacyLinkLabel: "Privacy Policy",
    supportLinkLabel: "Supporto",
  },
};
