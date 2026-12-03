import type { Metadata } from "next";
import Link from "next/link";
import { locales, type Locale, type Dictionary, getDictionary, localeAlternates } from "@/lib/i18n";
import { LegalPage, Section, List, Callout } from "@/components/legal/LegalLayout";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { LegalJsonLd } from "@/components/seo/LegalJsonLd";
import { TraderIdentity } from "@/components/legal/TraderIdentity";
import { PRIVACY_POLAR } from "@/lib/content/privacy-polar-copy";

const SITE_URL = "https://www.fitmesh.fit";
/**
 * P0.18A-A (MICRO-GATE): fonte unica della data machine-readable, usata SOLO
 * da LegalJsonLd.dateModified qui sotto. Le 6 stringhe LAST_UPDATED_* restano
 * separate perché sono testo umano localizzato (non derivabile 1:1 da un ISO),
 * ma sono state verificate manualmente coerenti con questa stessa data.
 * ATTENZIONE: se il merge di questa PR avviene in una data diversa da quella
 * qui sotto, questa costante E le 6 stringhe LAST_UPDATED_* vanno aggiornate
 * alla vera data di merge PRIMA di mergiare, e il gate (in particolare
 * selfhost:privacy-truth-check e seo:redirect-integrity-check) va rieseguito.
 * Non lasciare una data falsa: rappresenta quando il contenuto legale è
 * davvero cambiato, non quando è stato scritto il codice.
 */
const LEGAL_DATE_ISO = "2026-11-27";
const LAST_UPDATED_IT = "27 novembre 2026";
const LAST_UPDATED_EN = "November 27, 2026";
const LAST_UPDATED_ES = "27 de noviembre de 2026";
const LAST_UPDATED_DE = "27. November 2026";
const LAST_UPDATED_PT = "27 de novembro de 2026";
const LAST_UPDATED_FR = "27 novembre 2026";

/**
 * 193 (27/11/2026): base giuridica della voce «Dati per la revoca dell'accesso
 * Garmin» (sezione 7), una stringa per lingua, usata SOLO li'.
 * [DA DECIDERE: Matteo] Oggi 6(1)(b), come il resto dell'informativa. Le due
 * alternative (6(1)(c) con gli artt. 17 e 19 GDPR; 6(1)(f)) sono descritte in
 * GARMIN-POLAR.md §8.13. Per cambiarla: queste 6 stringhe e BASE_ATTESA in
 * lib/content/revoca-garmin-testi.test.ts. Pubblicabile solo con la voce
 * approvata da Matteo (SITE-WRITING 17).
 */
const BASE_GIURIDICA_REVOCA_GARMIN = {
  it: "art. 6(1)(b) GDPR (esecuzione della tua richiesta di cancellazione dell'account)",
  en: "GDPR Art. 6(1)(b) (carrying out your account deletion request)",
  es: "art. 6(1)(b) RGPD (ejecución de tu solicitud de eliminación de la cuenta)",
  de: "Art. 6(1)(b) DSGVO (Ausführung Ihres Antrags auf Kontolöschung)",
  pt: "art. 6(1)(b) do GDPR (execução do seu pedido de exclusão da conta)",
  fr: "art. 6(1)(b) du RGPD (exécution de votre demande de suppression du compte)",
} as const;

export async function generateMetadata(
  { params }: { params: Promise<{ locale: string }> },
): Promise<Metadata> {
  const { locale } = await params;
  const titles: Record<Locale, string> = {
    it: "Privacy Policy",
    en: "Privacy Policy",
    es: "Política de privacidad",
    de: "Datenschutzerklärung",
    pt: "Política de Privacidade",
    fr: "Politique de confidentialité",
    pl: "Polityka prywatnosci",
    tr: "Gizlilik Politikasi",
    nl: "Privacybeleid",
    ja: "プライバシーポリシー",
    ko: "개인정보 처리방침",
    sv: "Integritetspolicy",
    da: "Privatlivspolitik",
    no: "Personvernerklæring",
    fi: "Tietosuojakäytäntö",
  };
  const desc: Record<Locale, string> = {
    it: "Come FitMesh Sync raccoglie, utilizza e protegge i dati di salute: quali dati, dove sono conservati, con chi condivisi, come e quando cancellarli.",
    en: "How FitMesh Sync collects, uses and safeguards your health data: what's collected, where it's stored, who it's shared with, how to delete it.",
    es: "Cómo FitMesh Sync recopila, utiliza y protege tus datos de salud.",
    de: "Wie FitMesh Sync Gesundheitsdaten erhebt, nutzt und schützt.",
    pt: "Como o FitMesh Sync coleta, usa e protege dados de saúde.",
    fr: "Comment FitMesh Sync collecte, utilise et protège vos données de santé.",
    pl: "Jak FitMesh Sync zbiera, wykorzystuje i chroni dane zdrowotne.",
    tr: "FitMesh Sync'in saglik verilerini nasil topladigini, kullandigini ve korudugunu aciklar.",
    nl: "Hoe FitMesh Sync gezondheidsgegevens verzamelt, gebruikt en beschermt.",
    ja: "FitMesh Syncが健康データをどのように収集、使用、保護するか。",
    ko: "FitMesh Sync가 건강 데이터를 수집, 사용 및 보호하는 방법.",
    sv: "Hur FitMesh Sync samlar in, använder och skyddar hälsodata.",
    da: "Hvordan FitMesh Sync indsamler, bruger og beskytter sundhedsdata.",
    no: "Hvordan FitMesh Sync samler inn, bruker og beskytter helsedata.",
    fi: "Miten FitMesh Sync kerää, käyttää ja suojaa terveystietoja.",
  };
  const lc = (locales as readonly string[]).includes(locale) ? (locale as Locale) : "it";
  return {
    // P0.17: "Privacy Policy" da solo e' generico (identico su migliaia di
    // altri siti) — stesso suffisso " · FitMesh" gia' usato per ogni post
    // del blog (vedi blog/[slug]/page.tsx), qui applicato SOLO al <title>
    // metadata. L'H1 (t.legal.privacy_title, sotto) resta invariato: e'
    // una fonte diversa, non tocca questa stringa.
    title: `${titles[lc]} · FitMesh`,
    description: desc[lc],
    alternates: {
      canonical: `${SITE_URL}/${lc}/privacy`,
      languages: localeAlternates((l) => `${SITE_URL}/${l}/privacy`),
    },
    openGraph: {
      title: `${titles[lc]} · FitMesh`,
      description: desc[lc],
      url: `${SITE_URL}/${lc}/privacy`,
      siteName: "FitMesh Sync",
      type: "website",
    },
    twitter: {
      card: "summary",
      title: `${titles[lc]} · FitMesh`,
      description: desc[lc],
    },
  };
}

export default async function PrivacyPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const lc: Locale = (locales as readonly string[]).includes(locale) ? (locale as Locale) : "it";
  const t = await getDictionary(lc);
  const lastUpdated = `${t.legal.last_updated}: ${
    lc === "it" ? LAST_UPDATED_IT :
    lc === "es" ? LAST_UPDATED_ES :
    lc === "de" ? LAST_UPDATED_DE :
    lc === "pt" ? LAST_UPDATED_PT :
    lc === "fr" ? LAST_UPDATED_FR :
    LAST_UPDATED_EN
  }`;

  return (
    <>
      <Breadcrumbs items={[{ name: t.legal.privacy_title, path: `/${lc}/privacy` }]} locale={lc} />
      <LegalJsonLd locale={lc} path="/privacy" name={t.legal.privacy_title} dateModified={LEGAL_DATE_ISO} />
      <LegalPage kicker={t.legal.section} title={t.legal.privacy_title} lastUpdated={lastUpdated}>
        {lc === "it" ? <PrivacyIT /> : lc === "es" ? <PrivacyES /> : lc === "de" ? <PrivacyDE /> : lc === "pt" ? <PrivacyPT /> : lc === "fr" ? <PrivacyFR /> : <PrivacyEN labels={t.cookie_banner} />}
      </LegalPage>
    </>
  );
}

function PrivacyIT() {
  return (
    <>
      <Section title="1. Titolare del trattamento">
        <div className="rounded-[14px] border border-divider bg-bg-card/60 p-6">
          <TraderIdentity locale="it" showContact={false} className="text-sm" />
          <ul className="mt-4 space-y-1.5 text-sm">
            <li><span className="text-text-muted">Email contatto privacy:</span> <a className="text-brand-aqua hover:text-brand-blue" href="mailto:privacy@fitmesh.fit">privacy@fitmesh.fit</a></li>
            <li><span className="text-text-muted">DPO (Data Protection Officer):</span> non designato. Il trattamento non rientra nei casi obbligatori previsti dall'art. 37 GDPR (autorità pubblica, monitoraggio sistematico su larga scala, categorie particolari su larga scala). Per qualsiasi richiesta sulla privacy contattare l'email sopra.</li>
          </ul>
        </div>
      </Section>

      <Section title="2. Introduzione">
        <p>
          FitMesh Sync ("noi", "nostro", "l'app") rispetta la tua privacy e si impegna a proteggere
          i tuoi dati personali. Questa Privacy Policy spiega come raccogliamo, utilizziamo e
          proteggiamo le informazioni relative alla salute quando utilizzi la nostra applicazione
          mobile FitMesh Sync (<em>com.fitmeshsync.app</em> su Google Play).
        </p>
        <p>
          Base giuridica del trattamento: art. 6(1)(b) GDPR (esecuzione del servizio richiesto
          dall'utente) e art. 9(2)(a) GDPR (consenso esplicito al trattamento di dati relativi alla
          salute, fornito tramite le autorizzazioni Health Connect/Samsung Health/Huawei Health Service Kit
          all'interno dell'app).
        </p>
      </Section>

      <Section title="3. Informazioni che raccogliamo">
        <p>
          FitMesh Sync raccoglie i seguenti dati relativi alla salute dal tuo dispositivo Android
          tramite servizi autorizzati (Health Connect, Samsung Health Data SDK, Huawei Health Service Kit):
        </p>
        <List items={[
          ["Attività fisica", "passi, distanza percorsa, calorie bruciate (attive e totali), piani saliti"],
          ["Frequenza cardiaca", "media, range minimo/massimo, frequenza a riposo, HRV"],
          ["Sonno", "durata totale, fasi (profondo, REM, leggero, sveglio), orari inizio/fine"],
          ["Composizione corporea", "peso, altezza, BMI (se forniti dall'utente)"],
          ["Altri parametri", "saturazione ossigeno (SpO₂), temperatura cutanea, dislivello"],
          ["Sessioni di esercizio", "tipo di attività, durata, distanza, calorie"],
          ["Account", "indirizzo email (per autenticazione tramite Supabase Auth) e identificativo dispositivo"],
          ["Contenuti scritti da te", "titolo e note degli allenamenti: testo libero, memorizzato sul nostro backend e collegato al tuo account"],
          ["Acquisti", "cronologia degli acquisti in-app, tentativi di acquisto e stato dell'abbonamento, collegati al tuo account"],
          ["Identificatori", "identificativo dell'installazione, token di notifica push e identificativo dell'account: sono memorizzati insieme, quindi collegati alla tua identita'"],
        ]} />
        <p className="text-text-primary font-medium">
          I dati di salute e attivita' sono collegati al tuo account: ogni misura e' memorizzata insieme al tuo identificativo utente. Google Sign-In, se lo usi, dichiara di raccogliere per proprio conto nome, email, numero di telefono, posizione approssimativa, identificatori e dati d'uso, in parte per finalita' analitiche proprie di Google.
        </p>
        <Callout>
          Importante: questi dati vengono letti solo dai servizi di salute già presenti sul tuo
          dispositivo e solo dopo che hai concesso esplicitamente i permessi necessari.
        </Callout>
        <p className="text-sm text-text-muted mt-3">
          <strong>Huawei Health Service Kit (integrazione Android opzionale in sola lettura):</strong>{" "}
          quando colleghi Huawei Health su Android (versione 3.12.0), l'app richiede esclusivamente i quattro permessi di sola lettura <code>step.read</code> (passi), <code>activityrecord.read</code> (allenamenti), <code>heartrate.read</code> (frequenza cardiaca intraday) e <code>sleep.read</code> (sonno). Nessun permesso di scrittura, nessuna lettura delle calorie continue né della saturazione di ossigeno (SpO₂) è richiesta. I dati importati sono usati unicamente per la visualizzazione fitness personale (nessun fine medico, pubblicitario o di vendita) e vengono conservati solo localmente sul dispositivo (cloud salute disabilitato nella 3.12.0). Puoi scollegare Huawei Health in qualsiasi momento da Fonti in FitMesh Sync (cancellando i dati locali sincronizzati da Huawei) e revocare i consensi nelle impostazioni di Huawei Health / HMS Core.
        </p>
        <p className="text-sm text-text-muted mt-3">
          <strong>{PRIVACY_POLAR.it.s3Titolo}</strong>{" "}{PRIVACY_POLAR.it.s3}
        </p>
        <div className="text-sm text-text-muted">
          <List items={PRIVACY_POLAR.it.s3Voci} />
        </div>
      </Section>

      <Section title="4. Come utilizziamo i dati">
        <p>I dati raccolti vengono utilizzati esclusivamente per:</p>
        <List items={[
          ["Sincronizzazione", "ricevere e archiviare le tue metriche di salute sul nostro backend cloud"],
          ["Visualizzazione", "permettere la visualizzazione dei dati sulla dashboard dell'app"],
          ["Supporto", "diagnosticare problemi tecnici quando ce li segnali via email"],
          ["Notifiche", "inviare avvisi configurabili (es. promemoria sync) tramite Firebase Cloud Messaging"],
          ["Stabilità", "diagnosticare crash ed errori dell'app tramite Firebase Crashlytics"],
          // 27/11/2026, revoca Garmin alla cancellazione dell'account (GARMIN-POLAR.md §8.11.1).
          // Fonte: it. Derivati: en, es, de, pt, fr (stessa revisione). Controllo nativo
          // (TRANSLATIONS 6): non fatto. Pubblicabile solo con la voce approvata da Matteo
          // (SITE-WRITING 17). Fatti nel codice: lib/garmin/revoche.ts, migrazione 20261127200000.
          ["Revoca dell'accesso Garmin (se avevi collegato Garmin direttamente a FitMesh)", "completare la revoca dell'accesso di FitMesh ai tuoi dati Garmin dopo la richiesta di cancellazione dell'account (dettagli nella sezione 7)"],
          PRIVACY_POLAR.it.s4,
        ]} />
        <p className="text-text-primary font-medium">
          Non vendiamo, non condividiamo e non utilizziamo i tuoi dati per pubblicità o marketing.
          Non esiste alcuna profilazione automatizzata che produca effetti giuridici sull'utente.
        </p>
      </Section>

      <Section title="5. Dove vengono salvati i dati">
        <p>
          I dati sincronizzati vengono inviati al backend FitMesh Sync ospitato su:
        </p>
        <List items={[
          ["Vercel Inc.", "hosting dell'API serverless fitmesh.fit (regione preferita: Europa fra1; alcuni edge function girano nella regione più vicina all'utente)"],
          ["Supabase Inc.", "database PostgreSQL gestito + autenticazione + storage (progetto in regione EU, eu-central-1 Frankfurt)"],
        ]} />
        <p>
          I dati rimangono sul tuo dispositivo Android in una cache locale fino al momento della
          sincronizzazione. Dopo la conferma di ricezione, la cache locale viene svuotata.
        </p>
        <p className="text-sm">
          Esiste anche un meccanismo tecnico di self-host (backend Supabase alternativo scelto
          dall'utente): vedi lo <Link href="/it/self-host" className="text-brand-aqua hover:text-brand-green underline underline-offset-4">stato attuale</Link>.
        </p>
      </Section>

      <Section title="6. Trasferimento dati extra-UE">
        <p>
          Il database principale (Supabase Postgres) è ospitato in Unione Europea (Francoforte,
          Germania). Tuttavia, alcuni servizi accessori comportano un trasferimento verso paesi
          terzi (in particolare gli Stati Uniti):
        </p>
        <List items={[
          ["Vercel (USA)", "edge runtime e logging delle richieste. Trasferimento basato su Standard Contractual Clauses (SCC) approvate dalla Commissione Europea (decisione 2021/914) e su Data Processing Addendum sottoscritto con Vercel"],
          ["Resend (USA)", "invio email transazionali (conferma signup beta, comunicazioni di supporto). Trasferimento basato su SCC + DPA"],
          ["Firebase Cloud Messaging (Google LLC, USA)", "trasporto delle notifiche push. Google aderisce alle SCC + Data Privacy Framework"],
          ["Firebase Crashlytics (Google LLC, USA)", "diagnostica crash e stabilità dell'app. Google aderisce alle SCC + Data Privacy Framework"],
          ["Google Sign-In (Google LLC, USA)", "autenticazione opzionale tramite account Google. Trasferimento basato su SCC + DPF"],
          ["Firebase Installations (Google LLC, USA)", "identificativo tecnico dell'installazione, usato da Crashlytics e dalle notifiche. Il fornitore lo dichiara come dato diagnostico"],
          ["OpenStreetMap Foundation (Regno Unito)", "quando apri la mappa di un allenamento, l'app scarica i riquadri della mappa dai loro server: la richiesta rivela la zona che stai guardando. Il percorso registrato NON viene mai inviato: resta sul dispositivo"],
          PRIVACY_POLAR.it.s6,
        ]} />
        <p>
          Prima di trasferire dati verso gli USA abbiamo valutato il rischio (Transfer Impact
          Assessment) considerando: i dati trasferiti sono limitati e non includono identificatori
          biometrici puri; le SCC includono clausole di sospensione in caso di richieste da
          autorità governative; i fornitori scelti aderiscono al Data Privacy Framework UE-USA
          dove disponibile.
        </p>
      </Section>

      <Section title="7. Conservazione dei dati (retention)">
        <List items={[
          ["Metriche di salute", "conservate finché l'account utente è attivo. La cancellazione segue le procedure descritte nella pagina di cancellazione account (fitmesh.fit/delete-account), che elimina definitivamente i dati di salute associati"],
          ["Log applicativi e sync log", "conservati 90 giorni a fini di troubleshooting, poi eliminati automaticamente"],
          ["Email di contatto (privacy/support)", "conservate 24 mesi per garantire continuità del supporto, poi cancellate"],
          ["Copie di sicurezza del database", "FitMesh non crea né conserva attualmente backup separati del database. Il fornitore del database può conservare copie tecniche di ripristino della piattaforma per un massimo di 7 giorni. Eventuali dati residui presenti in tali copie dopo la cancellazione dell'account non vengono utilizzati da FitMesh per il trattamento ordinario e vengono eliminati alla scadenza del ciclo del fornitore"],
          ["Dati account beta signup", "conservati fino al lancio pubblico, poi anonimizzati o cancellati"],
          // 27/11/2026, revoca Garmin alla cancellazione dell'account (GARMIN-POLAR.md §8.11.1).
          // Fonte: it. Derivati: en, es, de, pt, fr (stessa revisione). Controllo nativo
          // (TRANSLATIONS 6): non fatto. Pubblicabile solo con la voce approvata da Matteo
          // (SITE-WRITING 17). Fatti nel codice: lib/garmin/revoche.ts, migrazione 20261127200000.
          // Revisione 27/11 notte (GARMIN-POLAR.md §8.13): tolto «senza alcun legame» (la
          // connessione chiusa conserva l'ID Garmin fino alla cascata dell'account); i giorni
          // contano da quando la richiesta e' registrata, email compresa
          // (docs/runbooks/cancellazione-account-via-email.md); cancellazione entro 7 giorni
          // (POLITICA_REVOCHE.durataMassimaS 165 ore); base giuridica nella costante in testa.
          // Revisione R2 (27/11 notte, GARMIN-POLAR.md §8.14): ancora esplicita dopo ogni durata
          // («dalla registrazione della richiesta di cancellazione»: la scadenza della coda parte
          // da li', anche per sito ed email); «smette di importare» come in /delete-account.
          ["Dati per la revoca dell'accesso Garmin (se avevi collegato Garmin direttamente a FitMesh)", `quando la tua richiesta di cancellazione dell'account viene registrata (subito dall'app o dal sito; dopo la verifica della tua identità se la chiedi via email), FitMesh smette di importare i tuoi dati Garmin e chiede a Garmin di revocare l'accesso di FitMesh a quei dati. Solo per completare questa revoca conserva l'ID utente Garmin e i token di accesso cifrati, separati dal tuo account FitMesh, che viene poi cancellato: finché l'account esiste, l'ID utente Garmin permette di ricollegare questi dati all'account; dopo la cancellazione dell'account non è più possibile. Se Garmin non risponde, FitMesh riprova in automatico per al massimo 7 giorni dalla registrazione della richiesta di cancellazione. Questi dati si cancellano appena la revoca riesce, oppure appena risulta non più necessaria o non più possibile; in ogni caso si cancellano entro 7 giorni dalla registrazione della richiesta di cancellazione, anche se la revoca non è riuscita. Base giuridica: ${BASE_GIURIDICA_REVOCA_GARMIN.it}`],
          PRIVACY_POLAR.it.s7,
        ]} />
      </Section>

      <Section title="8. Permessi richiesti">
        <p>FitMesh Sync richiede i seguenti permessi:</p>
        <List items={[
          ["Health Connect", "per leggere i dati di salute dal sistema operativo Android"],
          ["Samsung Health (opzionale)", "se hai un Galaxy Watch, per dati aggiuntivi non esposti da Health Connect"],
          ["Huawei Health Service Kit (opzionale, solo Android)", "per importare localmente in sola lettura passi (step.read), allenamenti (activityrecord.read), frequenza cardiaca intraday (heartrate.read) e sonno (sleep.read)"],
          ["Accesso Internet", "per sincronizzare i dati con il backend FitMesh Sync"],
          ["Sync in background", "per inviare dati periodicamente anche quando l'app è chiusa (best-effort: dipende dal sistema operativo)"],
          ["Notifiche", "per ricevere promemoria sync e notifiche di sistema"],
          ["Esclusione ottimizzazione batteria", "per ridurre le probabilità che il sistema operativo blocchi la sync in background"],
        ]} />
        <p>
          Tutti i permessi sono richiesti esplicitamente e puoi revocarli in qualsiasi momento dalle
          impostazioni del dispositivo o dell'applicazione.
        </p>
      </Section>

      <Section title="9. Sicurezza dei dati">
        <List items={[
          ["Trasporto", "tutti i dati transitano via HTTPS/TLS 1.2+ verso fitmesh.fit"],
          ["Persistenza locale", "la cache locale viene svuotata dopo invio confermato dal server"],
          ["Token di autenticazione", "JWT Supabase salvati in Android Keystore (flutter_secure_storage)"],
          ["Row-Level Security", "ogni utente può leggere/scrivere solo le proprie righe (policy RLS Supabase su tutte le tabelle esposte)"],
          ["Nessun tracker terzo nell'app", "non includiamo SDK di analytics, advertising o profilazione lato app"],
        ]} />
      </Section>

      <Section title="10. I tuoi diritti">
        <p>In conformità al GDPR hai il diritto di:</p>
        <List items={[
          ["Accedere", "richiedere una copia dei tuoi dati salvati sui nostri sistemi"],
          ["Rettificare", "correggere dati inesatti o incompleti"],
          ["Cancellare", "richiedere la cancellazione completa del tuo account e dei dati associati, con tempistiche diverse a seconda del canale: vedi la pagina di cancellazione account (fitmesh.fit/delete-account)"],
          ["Limitare", "richiedere la limitazione del trattamento in casi specifici"],
          ["Portabilità", "esportare tutti i tuoi dati in autonomia, in formato JSON strutturato, dalla pagina export disponibile nell'area utente (/app/export)"],
          ["Opporsi", "opporti al trattamento per motivi legittimi"],
          ["Revocare il consenso", "disabilitare i permessi di accesso ai dati di salute in qualsiasi momento (la revoca non pregiudica la liceità del trattamento svolto prima della revoca)"],
        ]} />
        <p><strong>{PRIVACY_POLAR.it.s10Titolo}</strong>{" "}{PRIVACY_POLAR.it.s10}</p>
        <p>
          Puoi esercitare in autonomia i diritti di portabilità (export dati) e di cancellazione
          direttamente dall'area utente. Per gli altri diritti, o se preferisci, scrivici a{" "}
          <a className="text-brand-aqua hover:text-brand-blue underline underline-offset-4" href="mailto:privacy@fitmesh.fit">
            privacy@fitmesh.fit
          </a>
          . Rispondiamo entro 30 giorni come previsto dall'art. 12 GDPR. Per la pagina dedicata
          alla cancellazione dell'account, con tutte le opzioni disponibili, vedi{" "}
          <Link className="text-brand-aqua hover:text-brand-blue underline underline-offset-4" href="/delete-account">
            fitmesh.fit/delete-account
          </Link>
          .
        </p>
      </Section>

      <Section title="11. Dati di terze parti (responsabili del trattamento)">
        <p>FitMesh Sync utilizza i seguenti responsabili del trattamento (Data Processors):</p>
        <List items={[
          ["Health Connect (Google LLC)", "fonte dati di salute Android, letti localmente, non comunicati a Google da noi"],
          ["Samsung Health Data SDK (Samsung Electronics)", "fonte dati Galaxy Watch, letti localmente"],
          ["Huawei Health Service Kit (Huawei Device Co., Ltd.)", "fonte dati Huawei Health su Android (sola lettura: step.read, activityrecord.read, heartrate.read, sleep.read), letti localmente sul dispositivo, non comunicati da noi a Huawei"],
          ["Supabase Inc.", "database PostgreSQL gestito + Auth (Francoforte, DE), DPA firmato"],
          ["Vercel Inc.", "hosting API serverless (USA, edge globale), DPA firmato + SCC"],
          ["Resend, Inc.", "delivery email transazionali (USA), DPA + SCC"],
          ["Google LLC (Firebase Cloud Messaging)", "trasporto notifiche push (USA), DPA + SCC + DPF"],
          ["Google LLC (Firebase Crashlytics)", "diagnostica crash app (USA), DPA + SCC + DPF"],
          ["Google LLC (Google Sign-In, opzionale)", "autenticazione OAuth (USA), DPA + SCC + DPF"],
          ["Google LLC (Google Play Billing)", "gestione acquisti in-app, soggetto a Google Play Terms"],
          ["Google Analytics 4 (solo sito web, opt-in)", "statistiche di utilizzo del sito, raccolte solo dopo il consenso esplicito nel banner dei cookie; la scelta si cambia da «Preferenze cookie»"],
          PRIVACY_POLAR.it.s11,
        ]} />
        <p>
          Maggiori dettagli sui cookie del sito web nella nostra{" "}
          <a href="/it/cookies" className="text-brand-aqua hover:text-brand-blue underline underline-offset-4">Cookie Policy</a>.
        </p>
      </Section>

      <Section title="12. Modifiche">
        <p>
          Possiamo aggiornare questa Privacy Policy di tanto in tanto. Per modifiche significative
          ti notificheremo via email o mostrando un avviso nell'app prima della prossima
          sincronizzazione. La data di ultimo aggiornamento è indicata in cima alla pagina.
        </p>
      </Section>

      <Section title="13. Minori">
        <p>
          FitMesh Sync non è destinata a utenti di età inferiore ai 16 anni (soglia art. 8 GDPR in
          Italia per il consenso digitale). Non raccogliamo consapevolmente dati personali da minori
          di 16 anni senza il consenso del titolare della responsabilità genitoriale.
        </p>
      </Section>

      <Section title="14. Reclami all'Autorità Garante">
        <p>
          Se ritieni che il trattamento dei tuoi dati violi il GDPR, puoi presentare reclamo
          all'Autorità Garante per la Protezione dei Dati Personali italiana:{" "}
          <a className="text-brand-aqua hover:text-brand-blue underline underline-offset-4" href="https://www.garanteprivacy.it/" target="_blank" rel="noopener">
            garanteprivacy.it
          </a>
          . Se sei residente in un altro Stato UE puoi rivolgerti all'autorità nazionale competente.
        </p>
      </Section>

      <Section title="15. Contatti">
        <div className="rounded-[14px] border border-divider bg-bg-card/60 p-6">
          <ul className="space-y-1.5 text-sm">
            <li><span className="text-text-muted">Privacy:</span> <a className="text-brand-aqua hover:text-brand-blue" href="mailto:privacy@fitmesh.fit">privacy@fitmesh.fit</a></li>
            <li><span className="text-text-muted">Supporto:</span> <a className="text-brand-aqua hover:text-brand-blue" href="mailto:support@fitmesh.fit">support@fitmesh.fit</a></li>
            <li><span className="text-text-muted">Generale:</span> <a className="text-brand-aqua hover:text-brand-blue" href="mailto:hello@fitmesh.fit">hello@fitmesh.fit</a></li>
            <li><span className="text-text-muted">Sito:</span> <a className="text-brand-aqua hover:text-brand-blue" href="https://www.fitmesh.fit">www.fitmesh.fit</a></li>
          </ul>
        </div>
      </Section>
    </>
  );
}

/** Il corpo inglese e' servito anche a pl, tr, nl, ja, ko, sv, da, no, fi: il nome del pulsante viene dal dizionario della lingua della pagina. */
function PrivacyEN({ labels }: { labels: Dictionary["cookie_banner"] }) {
  return (
    <>
      <Section title="1. Data Controller">
        <div className="rounded-[14px] border border-divider bg-bg-card/60 p-6">
          <TraderIdentity locale="en" showContact={false} className="text-sm" />
          <ul className="mt-4 space-y-1.5 text-sm">
            <li><span className="text-text-muted">Privacy contact:</span> <a className="text-brand-aqua hover:text-brand-blue" href="mailto:privacy@fitmesh.fit">privacy@fitmesh.fit</a></li>
            <li><span className="text-text-muted">DPO (Data Protection Officer):</span> not appointed. Processing does not fall under the mandatory cases listed in GDPR Art. 37 (public authority, large-scale systematic monitoring, large-scale special categories). For privacy requests, use the email above.</li>
          </ul>
        </div>
      </Section>

      <Section title="2. Introduction">
        <p>
          FitMesh Sync ("we", "our", "the app") respects your privacy and is committed to
          protecting your personal data. This Privacy Policy explains how we collect, use and
          safeguard health information when you use our mobile application FitMesh Sync
          (<em>com.fitmeshsync.app</em> on Google Play).
        </p>
        <p>
          Legal basis: GDPR Art. 6(1)(b) (performance of a service requested by the user) and
          Art. 9(2)(a) (explicit consent to processing health-related data, granted through the
          Health Connect/Samsung Health/Huawei Health Service Kit authorizations inside the app).
        </p>
      </Section>

      <Section title="3. Information we collect">
        <p>
          FitMesh Sync reads the following health-related data from your Android device via
          authorized services (Health Connect, Samsung Health Data SDK, Huawei Health Service Kit):
        </p>
        <List items={[
          ["Physical activity", "steps, distance travelled, calories burned (active and total), floors climbed"],
          ["Heart rate", "average, min/max range, resting heart rate, HRV"],
          ["Sleep", "total duration, stages (deep, REM, light, awake), start/end times"],
          ["Body composition", "weight, height, BMI (when provided by the user)"],
          ["Other metrics", "oxygen saturation (SpO₂), skin temperature, elevation gain"],
          ["Exercise sessions", "activity type, duration, distance, calories"],
          ["Account", "email address (Supabase Auth) and device identifier"],
          ["Content you write", "workout title and notes: free text, stored on our backend and linked to your account"],
          ["Purchases", "in-app purchase history, purchase attempts and subscription status, linked to your account"],
          ["Identifiers", "installation identifier, push notification token and account identifier: stored together, therefore linked to your identity"],
        ]} />
        <p className="text-text-primary font-medium">
          Health and fitness data are linked to your account: every measurement is stored together with your user identifier. Google Sign-In, if you use it, declares that it collects on its own behalf name, email, phone number, coarse location, identifiers and usage data, partly for Google's own analytics purposes.
        </p>
        <Callout>
          Important: this data is read only from health services already present on your device
          and only after you have explicitly granted the required permissions.
        </Callout>
        <p className="text-sm text-text-muted mt-3">
          <strong>Huawei Health Service Kit (optional read-only Android integration):</strong>{" "}
          when you connect Huawei Health on Android (version 3.12.0), the app requests exclusively the four read-only permissions <code>step.read</code> (steps), <code>activityrecord.read</code> (workouts), <code>heartrate.read</code> (intraday heart rate), and <code>sleep.read</code> (sleep). No write permissions, no continuous calories, and no oxygen saturation (SpO₂) are requested. Imported metrics are used solely for personal fitness display inside FitMesh Sync (non-medical, never sold, never used for advertising) and are stored locally on your device only (remote health cloud sync is disabled in 3.12.0). You can disconnect Huawei Health at any time from Sources in FitMesh Sync (clearing local Huawei-synced data) and revoke consent in Huawei Health / HMS Core settings.
        </p>
        <p className="text-sm text-text-muted mt-3">
          <strong>{PRIVACY_POLAR.en.s3Titolo}</strong>{" "}{PRIVACY_POLAR.en.s3}
        </p>
        <div className="text-sm text-text-muted">
          <List items={PRIVACY_POLAR.en.s3Voci} />
        </div>
      </Section>

      <Section title="4. How we use the data">
        <p>The collected data is used exclusively to:</p>
        <List items={[
          ["Sync", "ingest and persist your health metrics on our cloud backend"],
          ["Visualization", "display the data on the in-app dashboard"],
          ["Support", "diagnose technical issues when you report them by email"],
          ["Notifications", "deliver configurable reminders (e.g. sync nudges) via Firebase Cloud Messaging"],
          ["Stability", "diagnose app crashes and errors via Firebase Crashlytics"],
          ["Garmin access revocation (if you had connected Garmin to FitMesh directly)", "complete the revocation of FitMesh's access to your Garmin data after you ask to delete your account (details in section 7)"],
          PRIVACY_POLAR.en.s4,
        ]} />
        <p className="text-text-primary font-medium">
          We never sell, share or use your data for advertising or marketing.
          No automated profiling that produces legal effects on the user is performed.
        </p>
      </Section>

      <Section title="5. Where data is stored">
        <p>Synced data is sent to the FitMesh Sync backend hosted on:</p>
        <List items={[
          ["Vercel Inc.", "serverless API for fitmesh.fit (preferred region: Europe fra1; some edge functions run closest to the user)"],
          ["Supabase Inc.", "managed PostgreSQL + auth + storage (EU region, eu-central-1 Frankfurt)"],
        ]} />
        <p>
          Data stays on your Android device in a local cache until sync. After delivery is
          confirmed, the local cache is cleared.
        </p>
        <p className="text-sm">
          A technical self-hosting mechanism also exists (an alternate, user-chosen Supabase
          backend): see its <Link href="/en/self-host" className="text-brand-aqua hover:text-brand-green underline underline-offset-4">current status</Link>.
        </p>
      </Section>

      <Section title="6. International data transfers (outside the EU)">
        <p>
          The primary database (Supabase Postgres) is hosted in the European Union (Frankfurt,
          Germany). However, some auxiliary services involve a transfer to third countries (in
          particular the United States):
        </p>
        <List items={[
          ["Vercel (US)", "edge runtime and request logging. Transfer governed by Standard Contractual Clauses (SCC) approved by the European Commission (Decision 2021/914) and Data Processing Addendum signed with Vercel"],
          ["Resend (US)", "transactional email delivery (beta signup confirmation, support replies). Transfer governed by SCC + DPA"],
          ["Firebase Cloud Messaging (Google LLC, US)", "push notification transport. Google adheres to SCC + EU-US Data Privacy Framework"],
          ["Firebase Crashlytics (Google LLC, US)", "app crash and stability diagnostics. Google adheres to SCC + EU-US Data Privacy Framework"],
          ["Google Sign-In (Google LLC, US)", "optional authentication via Google account. Transfer governed by SCC + DPF"],
          ["Firebase Installations (Google LLC, US)", "technical installation identifier used by Crashlytics and notifications. The provider declares it as diagnostic data"],
          ["OpenStreetMap Foundation (United Kingdom)", "when you open a workout map, the app downloads map tiles from their servers: the request reveals the area you are viewing. The recorded route is NEVER sent: it stays on the device"],
          PRIVACY_POLAR.en.s6,
        ]} />
        <p>
          Before transferring data to the US we performed a Transfer Impact Assessment: data
          transferred is limited and does not include raw biometric identifiers; the SCC include
          suspension clauses in case of government authority requests; chosen vendors adhere to
          the EU-US Data Privacy Framework where available.
        </p>
      </Section>

      <Section title="7. Data retention">
        <List items={[
          ["Health metrics", "kept while the user account is active. Deletion follows the procedure described on the account deletion page (fitmesh.fit/delete-account), which permanently erases the associated health data"],
          ["Application and sync logs", "kept for 90 days for troubleshooting, then automatically purged"],
          ["Contact emails (privacy/support)", "kept for 24 months to ensure support continuity, then deleted"],
          ["Database backups", "FitMesh does not currently create or retain separate database backups. The database provider may retain platform recovery copies for up to 7 days. Any data remaining in those copies after account deletion is not used by FitMesh for normal processing and expires with the provider's backup cycle"],
          ["Beta signup data", "kept until public launch, then anonymized or deleted"],
          ["Garmin access revocation data (if you had connected Garmin to FitMesh directly)", `once your account deletion request is registered (right away from the app or the website; after we verify your identity if you ask by email), FitMesh stops importing your Garmin data and asks Garmin to revoke FitMesh's access to that data. Only to complete this revocation, FitMesh keeps your Garmin user ID and the encrypted access tokens, stored separately from your FitMesh account, which is then deleted: while the account still exists, your Garmin user ID can link this data back to the account; once the account is deleted, it no longer can. If Garmin does not respond, FitMesh retries automatically for up to 7 days from when your deletion request is registered. This data is deleted as soon as the revocation succeeds, or as soon as it is no longer needed or no longer possible; in any case it is deleted within 7 days from when your deletion request is registered, even if the revocation has not succeeded. Legal basis: ${BASE_GIURIDICA_REVOCA_GARMIN.en}`],
          PRIVACY_POLAR.en.s7,
        ]} />
      </Section>

      <Section title="8. Required permissions">
        <p>FitMesh Sync requires the following permissions:</p>
        <List items={[
          ["Health Connect", "to read health data from the Android operating system"],
          ["Samsung Health (optional)", "if you own a Galaxy Watch, for extra data not exposed by Health Connect"],
          ["Huawei Health Service Kit (optional, Android only)", "for local read-only import of steps (step.read), workouts (activityrecord.read), intraday heart rate (heartrate.read), and sleep (sleep.read)"],
          ["Internet access", "to sync data with the FitMesh Sync backend"],
          ["Background sync", "to send data periodically even when the app is closed (best-effort: depends on the operating system)"],
          ["Notifications", "to receive sync reminders and system notices"],
          ["Battery optimization exemption", "to reduce the chance the operating system blocks background sync"],
        ]} />
        <p>
          All permissions are requested explicitly and you can revoke them at any time from the
          device or app settings.
        </p>
      </Section>

      <Section title="9. Data security">
        <List items={[
          ["Transport", "all data flows over HTTPS/TLS 1.2+ to fitmesh.fit"],
          ["Local persistence", "the local cache is cleared after server-confirmed delivery"],
          ["Auth tokens", "Supabase JWT stored in the Android Keystore (flutter_secure_storage)"],
          ["Row-Level Security", "each user can only read/write their own rows (Supabase RLS policies on every exposed table)"],
          ["No third-party trackers in the app", "no analytics, advertising or profiling SDKs are bundled in the app"],
        ]} />
      </Section>

      <Section title="10. Your rights">
        <p>Under the GDPR you have the right to:</p>
        <List items={[
          ["Access", "request a copy of your data stored on our systems"],
          ["Rectify", "correct inaccurate or incomplete data"],
          ["Delete", "request full deletion of your account and associated data, with timing that depends on the channel used: see the account deletion page (fitmesh.fit/delete-account)"],
          ["Restrict", "request restriction of processing in specific cases"],
          ["Portability", "export all of your data yourself, in a structured JSON format, from the export page in the user area (/app/export)"],
          ["Object", "object to processing for legitimate reasons"],
          ["Withdraw consent", "disable health-data permissions at any time (withdrawal does not affect the lawfulness of processing before withdrawal)"],
        ]} />
        <p><strong>{PRIVACY_POLAR.en.s10Titolo}</strong>{" "}{PRIVACY_POLAR.en.s10}</p>
        <p>
          You can exercise the portability (data export) and deletion rights yourself directly from
          the user area. For the other rights, or if you prefer, email us at{" "}
          <a className="text-brand-aqua hover:text-brand-blue underline underline-offset-4" href="mailto:privacy@fitmesh.fit">
            privacy@fitmesh.fit
          </a>
          . We reply within 30 days as required by GDPR Art. 12. For the dedicated account
          deletion page, with every available option, see{" "}
          <Link className="text-brand-aqua hover:text-brand-blue underline underline-offset-4" href="/delete-account">
            fitmesh.fit/delete-account
          </Link>
          .
        </p>
      </Section>

      <Section title="11. Third-party processors">
        <p>FitMesh Sync uses the following data processors:</p>
        <List items={[
          ["Health Connect (Google LLC)", "Android health data source, read locally, not communicated by us to Google"],
          ["Samsung Health Data SDK (Samsung Electronics)", "Galaxy Watch data source, read locally"],
          ["Huawei Health Service Kit (Huawei Device Co., Ltd.)", "Huawei Health data source on Android (read-only: step.read, activityrecord.read, heartrate.read, sleep.read), read locally on device, not sent back by us to Huawei"],
          ["Supabase Inc.", "managed PostgreSQL + Auth (Frankfurt, DE), DPA signed"],
          ["Vercel Inc.", "serverless API hosting (US, global edge), DPA signed + SCC"],
          ["Resend, Inc.", "transactional email delivery (US), DPA + SCC"],
          ["Google LLC (Firebase Cloud Messaging)", "push notification transport (US), DPA + SCC + DPF"],
          ["Google LLC (Firebase Crashlytics)", "app crash diagnostics (US), DPA + SCC + DPF"],
          ["Google LLC (Google Sign-In, optional)", "OAuth authentication (US), DPA + SCC + DPF"],
          ["Google LLC (Google Play Billing)", "in-app purchase handling, subject to Google Play Terms"],
          ["Google Analytics 4 (website only, opt-in)", `website usage statistics, collected only after explicit consent in the cookie banner; you can change the choice from “${labels.preferences}”`],
          PRIVACY_POLAR.en.s11,
        ]} />
        <p>
          More website-cookie details in our{" "}
          <a href="/en/cookies" className="text-brand-aqua hover:text-brand-blue underline underline-offset-4">Cookie Policy</a>.
        </p>
      </Section>

      <Section title="12. Changes">
        <p>
          We may update this Privacy Policy from time to time. For material changes we will notify
          you by email or with an in-app notice before the next sync. The last-updated date is
          shown at the top of this page.
        </p>
      </Section>

      <Section title="13. Minors">
        <p>
          FitMesh Sync is not intended for users under 16 years of age (the digital consent age
          for Italy under GDPR Art. 8). We do not knowingly collect personal data from minors
          under 16 without parental consent.
        </p>
      </Section>

      <Section title="14. Complaints to the supervisory authority">
        <p>
          If you believe the processing of your data violates the GDPR, you may file a complaint
          with your national data protection authority. For Italian residents this is the Garante
          per la Protezione dei Dati Personali (<a className="text-brand-aqua hover:text-brand-blue underline underline-offset-4" href="https://www.garanteprivacy.it/" target="_blank" rel="noopener">garanteprivacy.it</a>).
        </p>
      </Section>

      <Section title="15. Contact">
        <div className="rounded-[14px] border border-divider bg-bg-card/60 p-6">
          <ul className="space-y-1.5 text-sm">
            <li><span className="text-text-muted">Privacy:</span> <a className="text-brand-aqua hover:text-brand-blue" href="mailto:privacy@fitmesh.fit">privacy@fitmesh.fit</a></li>
            <li><span className="text-text-muted">Support:</span> <a className="text-brand-aqua hover:text-brand-blue" href="mailto:support@fitmesh.fit">support@fitmesh.fit</a></li>
            <li><span className="text-text-muted">General:</span> <a className="text-brand-aqua hover:text-brand-blue" href="mailto:hello@fitmesh.fit">hello@fitmesh.fit</a></li>
            <li><span className="text-text-muted">Web:</span> <a className="text-brand-aqua hover:text-brand-blue" href="https://www.fitmesh.fit">www.fitmesh.fit</a></li>
          </ul>
        </div>
      </Section>
    </>
  );
}

function PrivacyES() {
  return (
    <>
      <Section title="1. Responsable del tratamiento">
        <div className="rounded-[14px] border border-divider bg-bg-card/60 p-6">
          <TraderIdentity locale="es" showContact={false} className="text-sm" />
          <ul className="mt-4 space-y-1.5 text-sm">
            <li><span className="text-text-muted">Contacto de privacidad:</span> <a className="text-brand-aqua hover:text-brand-blue" href="mailto:privacy@fitmesh.fit">privacy@fitmesh.fit</a></li>
            <li><span className="text-text-muted">DPO (Delegado de Protección de Datos):</span> no designado. El tratamiento no entra en los supuestos de designación obligatoria del art. 37 RGPD (autoridad pública, supervisión sistemática a gran escala, categorías especiales a gran escala). Para cualquier consulta sobre privacidad, usa el correo indicado arriba.</li>
          </ul>
        </div>
      </Section>

      <Section title="2. Introducción">
        <p>
          FitMesh Sync ("nosotros", "nuestra", "la app") respeta tu privacidad y se compromete a
          proteger tus datos personales. Esta Política de privacidad explica cómo recopilamos,
          utilizamos y protegemos la información de salud cuando usas nuestra aplicación móvil
          FitMesh Sync (<em>com.fitmeshsync.app</em> en Google Play).
        </p>
        <p>
          Base jurídica del tratamiento: art. 6(1)(b) RGPD (ejecución del servicio solicitado por
          el usuario) y art. 9(2)(a) RGPD (consentimiento explícito para el tratamiento de datos
          relativos a la salud, otorgado mediante los permisos de Health Connect/Samsung Health/Huawei Health Service Kit
          dentro de la app).
        </p>
      </Section>

      <Section title="3. Información que recopilamos">
        <p>
          FitMesh Sync lee los siguientes datos de salud desde tu dispositivo Android a través de
          servicios autorizados (Health Connect, Samsung Health Data SDK, Huawei Health Service Kit):
        </p>
        <List items={[
          ["Actividad física", "pasos, distancia recorrida, calorías quemadas (activas y totales), pisos subidos"],
          ["Frecuencia cardíaca", "media, rango mínimo/máximo, frecuencia cardíaca en reposo, HRV"],
          ["Sueño", "duración total, fases (profundo, REM, ligero, despierto), horarios de inicio y fin"],
          ["Composición corporal", "peso, altura, IMC (si los facilita el usuario)"],
          ["Otros parámetros", "saturación de oxígeno (SpO₂), temperatura cutánea, desnivel"],
          ["Sesiones de entrenamiento", "tipo de actividad, duración, distancia, calorías"],
          ["Cuenta", "dirección de correo electrónico (para autenticación mediante Supabase Auth) e identificador de dispositivo"],
          ["Contenido escrito por ti", "título y notas de los entrenamientos: texto libre, almacenado en nuestro backend y vinculado a tu cuenta"],
          ["Compras", "historial de compras dentro de la app, intentos de compra y estado de la suscripción, vinculados a tu cuenta"],
          ["Identificadores", "identificador de la instalación, token de notificaciones push e identificador de la cuenta: se almacenan juntos, por lo que están vinculados a tu identidad"],
        ]} />
        <p className="text-text-primary font-medium">
          Los datos de salud y actividad están vinculados a tu cuenta: cada medición se almacena junto con tu identificador de usuario. Google Sign-In, si lo usas, declara recopilar por su cuenta nombre, correo, número de teléfono, ubicación aproximada, identificadores y datos de uso, en parte con fines analíticos propios de Google.
        </p>
        <Callout>
          Importante: estos datos se leen únicamente desde los servicios de salud ya presentes en
          tu dispositivo y solo después de que hayas concedido explícitamente los permisos
          necesarios.
        </Callout>
        <p className="text-sm text-text-muted mt-3">
          <strong>Huawei Health Service Kit (integración Android opcional de solo lectura):</strong>{" "}
          cuando conectas Huawei Health en Android (versión 3.12.0), la app solicita únicamente los cuatro permisos de solo lectura <code>step.read</code> (pasos), <code>activityrecord.read</code> (entrenamientos), <code>heartrate.read</code> (frecuencia cardíaca intradía) y <code>sleep.read</code> (sueño). No se solicitan permisos de escritura, calorías continuas ni saturación de oxígeno (SpO₂). Los datos importados se utilizan exclusivamente para mostrar tus métricas personales de fitness en FitMesh Sync (sin fines médicos, de venta ni publicitarios) y se almacenan solo localmente en tu dispositivo (la nube de salud está desactivada en la 3.12.0). Puedes desconectar Huawei Health en cualquier momento desde Fuentes en FitMesh Sync (eliminando los datos locales de Huawei) y revocar el acceso en los ajustes de Huawei Health / HMS Core.
        </p>
        <p className="text-sm text-text-muted mt-3">
          <strong>{PRIVACY_POLAR.es.s3Titolo}</strong>{" "}{PRIVACY_POLAR.es.s3}
        </p>
        <div className="text-sm text-text-muted">
          <List items={PRIVACY_POLAR.es.s3Voci} />
        </div>
      </Section>

      <Section title="4. Cómo utilizamos los datos">
        <p>Los datos recopilados se utilizan exclusivamente para:</p>
        <List items={[
          ["Sincronización", "recibir y almacenar tus métricas de salud en nuestro backend en la nube"],
          ["Visualización", "mostrar los datos en el panel de la app"],
          ["Soporte", "diagnosticar problemas técnicos cuando nos los comunicas por correo electrónico"],
          ["Notificaciones", "enviarte recordatorios configurables (p. ej., avisos de sincronización) mediante Firebase Cloud Messaging"],
          ["Estabilidad", "diagnosticar fallos y errores de la app mediante Firebase Crashlytics"],
          ["Revocación del acceso a Garmin (si habías conectado Garmin directamente a FitMesh)", "completar la revocación del acceso de FitMesh a tus datos de Garmin después de que solicites eliminar tu cuenta (detalles en la sección 7)"],
          PRIVACY_POLAR.es.s4,
        ]} />
        <p className="text-text-primary font-medium">
          No vendemos, compartimos ni utilizamos tus datos con fines publicitarios o de marketing.
          No existe ninguna elaboración de perfiles automatizada que produzca efectos jurídicos sobre el usuario.
        </p>
      </Section>

      <Section title="5. Dónde se almacenan los datos">
        <p>
          Los datos sincronizados se envían al backend de FitMesh Sync alojado en:
        </p>
        <List items={[
          ["Vercel Inc.", "alojamiento de la API serverless de fitmesh.fit (región preferida: Europa fra1; algunas funciones edge se ejecutan en la región más cercana al usuario)"],
          ["Supabase Inc.", "base de datos PostgreSQL gestionada + autenticación + almacenamiento (proyecto en región UE, eu-central-1 Fráncfort)"],
        ]} />
        <p>
          Los datos permanecen en tu dispositivo Android en una caché local hasta el momento de la
          sincronización. Tras confirmar la recepción, la caché local se vacía.
        </p>
        <p className="text-sm">
          También existe un mecanismo técnico de self-hosting (backend Supabase alternativo
          elegido por el usuario): consulta su <Link href="/en/self-host" className="text-brand-aqua hover:text-brand-green underline underline-offset-4">estado actual</Link>.
        </p>
      </Section>

      <Section title="6. Transferencias internacionales de datos (fuera de la UE)">
        <p>
          La base de datos principal (Supabase Postgres) está alojada en la Unión Europea
          (Fráncfort, Alemania). Sin embargo, algunos servicios auxiliares implican una
          transferencia a terceros países (en particular, Estados Unidos):
        </p>
        <List items={[
          ["Vercel (EE. UU.)", "edge runtime y registro de solicitudes. Transferencia basada en las Cláusulas Contractuales Tipo (CCT) aprobadas por la Comisión Europea (Decisión 2021/914) y en el Addendum de Procesamiento de Datos firmado con Vercel"],
          ["Resend (EE. UU.)", "envío de correos transaccionales (confirmación de registro beta, comunicaciones de soporte). Transferencia basada en CCT + DPA"],
          ["Firebase Cloud Messaging (Google LLC, EE. UU.)", "transporte de notificaciones push. Google se adhiere a las CCT + Marco de Privacidad de Datos UE-EE. UU."],
          ["Firebase Crashlytics (Google LLC, EE. UU.)", "diagnóstico de fallos y estabilidad de la app. Google se adhiere a las CCT + Marco de Privacidad de Datos UE-EE. UU."],
          ["Google Sign-In (Google LLC, EE. UU.)", "autenticación opcional mediante cuenta de Google. Transferencia basada en CCT + DPF"],
          ["Firebase Installations (Google LLC, EE. UU.)", "identificador técnico de la instalación, usado por Crashlytics y las notificaciones. El proveedor lo declara como dato de diagnóstico"],
          ["OpenStreetMap Foundation (Reino Unido)", "cuando abres el mapa de un entrenamiento, la app descarga los mosaicos del mapa de sus servidores: la solicitud revela la zona que estás viendo. La ruta registrada NUNCA se envía: permanece en el dispositivo"],
          PRIVACY_POLAR.es.s6,
        ]} />
        <p>
          Antes de transferir datos a EE. UU. realizamos una Evaluación de Impacto de la
          Transferencia: los datos transferidos son limitados y no incluyen identificadores
          biométricos puros; las CCT incluyen cláusulas de suspensión en caso de solicitudes de
          autoridades gubernamentales; los proveedores elegidos se adhieren al Marco de Privacidad
          de Datos UE-EE. UU. cuando está disponible.
        </p>
      </Section>

      <Section title="7. Conservación de los datos">
        <List items={[
          ["Métricas de salud", "conservadas mientras la cuenta del usuario esté activa. La eliminación sigue el proceso descrito en la página de eliminación de cuenta (fitmesh.fit/delete-account), que borra de forma definitiva los datos de salud asociados"],
          ["Registros de aplicación y sincronización", "conservados 90 días con fines de diagnóstico y, después, eliminados automáticamente"],
          ["Correos de contacto (privacidad/soporte)", "conservados 24 meses para garantizar la continuidad del soporte y, después, eliminados"],
          ["Copias de seguridad de la base de datos", "FitMesh no crea ni conserva actualmente copias de seguridad de la base de datos independientes. El proveedor de la base de datos puede conservar copias técnicas de recuperación de la plataforma durante un máximo de 7 días. Los datos que puedan quedar en esas copias tras la eliminación de la cuenta no se utilizan para el tratamiento habitual y caducan con el ciclo de copias de seguridad del proveedor"],
          ["Datos de registro beta", "conservados hasta el lanzamiento público y, después, anonimizados o eliminados"],
          ["Datos para revocar el acceso a Garmin (si habías conectado Garmin directamente a FitMesh)", `cuando se registra tu solicitud de eliminación de la cuenta (enseguida desde la app o desde el sitio web; después de verificar tu identidad si la pides por correo electrónico), FitMesh deja de importar tus datos de Garmin y pide a Garmin que revoque el acceso de FitMesh a esos datos. Solo para completar esta revocación, FitMesh conserva tu ID de usuario de Garmin y los tokens de acceso cifrados, guardados por separado de tu cuenta de FitMesh, que después se elimina: mientras la cuenta existe, tu ID de usuario de Garmin permite volver a vincular estos datos con la cuenta; una vez eliminada la cuenta, ya no es posible. Si Garmin no responde, FitMesh lo vuelve a intentar automáticamente durante un máximo de 7 días desde el registro de tu solicitud de eliminación. Estos datos se eliminan en cuanto la revocación tiene éxito, o en cuanto deja de ser necesaria o de ser posible; en cualquier caso se eliminan en un plazo de 7 días desde el registro de tu solicitud de eliminación, aunque la revocación no haya tenido éxito. Base jurídica: ${BASE_GIURIDICA_REVOCA_GARMIN.es}`],
          PRIVACY_POLAR.es.s7,
        ]} />
      </Section>

      <Section title="8. Permisos requeridos">
        <p>FitMesh Sync requiere los siguientes permisos:</p>
        <List items={[
          ["Health Connect", "para leer los datos de salud del sistema operativo Android"],
          ["Samsung Health (opcional)", "si tienes un Galaxy Watch, para obtener datos adicionales que Health Connect no expone"],
          ["Huawei Health Service Kit (opcional, solo Android)", "para importar localmente en solo lectura pasos (step.read), entrenamientos (activityrecord.read), frecuencia cardíaca intradía (heartrate.read) y sueño (sleep.read)"],
          ["Acceso a Internet", "para sincronizar los datos con el backend de FitMesh Sync"],
          ["Sincronización en segundo plano", "para enviar datos periódicamente incluso cuando la app está cerrada (best-effort: depende del sistema operativo)"],
          ["Notificaciones", "para recibir recordatorios de sincronización y avisos del sistema"],
          ["Exención de optimización de batería", "para reducir la probabilidad de que el sistema operativo bloquee la sincronización en segundo plano"],
        ]} />
        <p>
          Todos los permisos se solicitan de forma explícita y puedes revocarlos en cualquier
          momento desde los ajustes del dispositivo o de la aplicación.
        </p>
      </Section>

      <Section title="9. Seguridad de los datos">
        <List items={[
          ["Transporte", "todos los datos se transmiten mediante HTTPS/TLS 1.2+ hacia fitmesh.fit"],
          ["Persistencia local", "la caché local se vacía tras la confirmación de envío por parte del servidor"],
          ["Tokens de autenticación", "JWT de Supabase almacenados en el Android Keystore (flutter_secure_storage)"],
          ["Seguridad a nivel de fila (RLS)", "cada usuario solo puede leer y escribir sus propias filas (políticas RLS de Supabase en todas las tablas expuestas)"],
          ["Sin rastreadores de terceros en la app", "no incluimos SDKs de analítica, publicidad ni elaboración de perfiles en la app"],
        ]} />
      </Section>

      <Section title="10. Tus derechos">
        <p>De conformidad con el RGPD, tienes derecho a:</p>
        <List items={[
          ["Acceder", "solicitar una copia de tus datos almacenados en nuestros sistemas"],
          ["Rectificar", "corregir datos inexactos o incompletos"],
          ["Suprimir", "solicitar la eliminación completa de tu cuenta y de los datos asociados, con plazos que dependen del canal usado: consulta la página de eliminación de cuenta (fitmesh.fit/delete-account)"],
          ["Limitar", "solicitar la limitación del tratamiento en casos específicos"],
          ["Portabilidad", "exportar todos tus datos por ti mismo, en formato JSON estructurado, desde la página de exportación disponible en el área de usuario (/app/export)"],
          ["Oponerte", "oponerte al tratamiento por motivos legítimos"],
          ["Retirar el consentimiento", "deshabilitar los permisos de acceso a los datos de salud en cualquier momento (la retirada no afecta a la licitud del tratamiento realizado antes de la misma)"],
        ]} />
        <p><strong>{PRIVACY_POLAR.es.s10Titolo}</strong>{" "}{PRIVACY_POLAR.es.s10}</p>
        <p>
          Puedes ejercer por ti mismo los derechos de portabilidad (exportación de datos) y de
          supresión directamente desde el área de usuario. Para los demás derechos, o si lo
          prefieres, escríbenos a{" "}
          <a className="text-brand-aqua hover:text-brand-blue underline underline-offset-4" href="mailto:privacy@fitmesh.fit">
            privacy@fitmesh.fit
          </a>
          . Respondemos en un plazo de 30 días, conforme al art. 12 RGPD.
        </p>
      </Section>

      <Section title="11. Terceros encargados del tratamiento">
        <p>FitMesh Sync utiliza los siguientes encargados del tratamiento:</p>
        <List items={[
          ["Health Connect (Google LLC)", "fuente de datos de salud Android, leídos localmente, no comunicados por nosotros a Google"],
          ["Samsung Health Data SDK (Samsung Electronics)", "fuente de datos de Galaxy Watch, leídos localmente"],
          ["Huawei Health Service Kit (Huawei Device Co., Ltd.)", "fuente de datos Huawei Health en Android (solo lectura: step.read, activityrecord.read, heartrate.read, sleep.read), leídos localmente en el dispositivo, no enviados a Huawei por nosotros"],
          ["Supabase Inc.", "PostgreSQL gestionado + Auth (Fráncfort, DE), DPA firmado"],
          ["Vercel Inc.", "alojamiento de API serverless (EE. UU., edge global), DPA firmado + CCT"],
          ["Resend, Inc.", "envío de correos transaccionales (EE. UU.), DPA + CCT"],
          ["Google LLC (Firebase Cloud Messaging)", "transporte de notificaciones push (EE. UU.), DPA + CCT + DPF"],
          ["Google LLC (Firebase Crashlytics)", "diagnóstico de fallos de la app (EE. UU.), DPA + CCT + DPF"],
          ["Google LLC (Google Sign-In, opcional)", "autenticación OAuth (EE. UU.), DPA + CCT + DPF"],
          ["Google LLC (Google Play Billing)", "gestión de compras en la app, sujeto a los Términos de Google Play"],
          ["Google Analytics 4 (solo sitio web, opt-in)", "estadísticas de uso del sitio, que se recogen solo tras el consentimiento explícito en el banner de cookies; puedes cambiar la elección desde «Preferencias de cookies»"],
          PRIVACY_POLAR.es.s11,
        ]} />
        <p>
          Más detalles sobre las cookies del sitio web en nuestra{" "}
          <a href="/es/cookies" className="text-brand-aqua hover:text-brand-blue underline underline-offset-4">Política de cookies</a>.
        </p>
      </Section>

      <Section title="12. Cambios">
        <p>
          Podemos actualizar esta Política de privacidad de vez en cuando. Para cambios
          significativos, te notificaremos por correo electrónico o mediante un aviso en la app
          antes de la próxima sincronización. La fecha de última actualización aparece en la parte
          superior de esta página.
        </p>
      </Section>

      <Section title="13. Menores">
        <p>
          FitMesh Sync no está destinada a usuarios menores de 16 años (edad mínima de consentimiento
          digital según el art. 8 RGPD). No recopilamos conscientemente datos personales de menores
          de 16 años sin el consentimiento de quien ejerza la patria potestad o tutela.
        </p>
      </Section>

      <Section title="14. Reclamaciones ante la autoridad de control">
        <p>
          Si consideras que el tratamiento de tus datos infringe el RGPD, puedes presentar una
          reclamación ante la autoridad de protección de datos de tu país. Para residentes en
          Italia, la autoridad competente es el Garante per la Protezione dei Dati Personali{" "}
          <a className="text-brand-aqua hover:text-brand-blue underline underline-offset-4" href="https://www.garanteprivacy.it/" target="_blank" rel="noopener">
            garanteprivacy.it
          </a>
          . Si resides en otro Estado miembro de la UE, puedes dirigirte a tu autoridad nacional
          competente.
        </p>
      </Section>

      <Section title="15. Contacto">
        <div className="rounded-[14px] border border-divider bg-bg-card/60 p-6">
          <ul className="space-y-1.5 text-sm">
            <li><span className="text-text-muted">Privacidad:</span> <a className="text-brand-aqua hover:text-brand-blue" href="mailto:privacy@fitmesh.fit">privacy@fitmesh.fit</a></li>
            <li><span className="text-text-muted">Soporte:</span> <a className="text-brand-aqua hover:text-brand-blue" href="mailto:support@fitmesh.fit">support@fitmesh.fit</a></li>
            <li><span className="text-text-muted">General:</span> <a className="text-brand-aqua hover:text-brand-blue" href="mailto:hello@fitmesh.fit">hello@fitmesh.fit</a></li>
            <li><span className="text-text-muted">Sitio web:</span> <a className="text-brand-aqua hover:text-brand-blue" href="https://www.fitmesh.fit">www.fitmesh.fit</a></li>
          </ul>
        </div>
      </Section>
    </>
  );
}

function PrivacyDE() {
  return (
    <>
      <Section title="1. Verantwortlicher">
        <div className="rounded-[14px] border border-divider bg-bg-card/60 p-6">
          <TraderIdentity locale="de" showContact={false} className="text-sm" />
          <ul className="mt-4 space-y-1.5 text-sm">
            <li><span className="text-text-muted">Datenschutzkontakt:</span> <a className="text-brand-aqua hover:text-brand-blue" href="mailto:privacy@fitmesh.fit">privacy@fitmesh.fit</a></li>
            <li><span className="text-text-muted">DSB (Datenschutzbeauftragter):</span> nicht benannt. Die Verarbeitung fällt nicht unter die Pflichtfälle des Art. 37 DSGVO (Behörde, systematische Überwachung im großen Maßstab, umfangreiche Verarbeitung besonderer Kategorien). Für Datenschutzanfragen nutzen Sie bitte die obige E-Mail-Adresse.</li>
          </ul>
        </div>
      </Section>

      <Section title="2. Einleitung">
        <p>
          FitMesh Sync ("wir", "unser", "die App") respektiert Ihre Privatsphäre und verpflichtet sich
          zum Schutz Ihrer personenbezogenen Daten. Diese Datenschutzerklärung erläutert, wie wir
          Gesundheitsdaten erheben, verwenden und schützen, wenn Sie unsere mobile Anwendung
          FitMesh Sync (<em>com.fitmeshsync.app</em> auf Google Play) nutzen.
        </p>
        <p>
          Rechtsgrundlage der Verarbeitung: Art. 6(1)(b) DSGVO (Erfüllung des vom Nutzer
          angeforderten Dienstes) und Art. 9(2)(a) DSGVO (ausdrückliche Einwilligung zur
          Verarbeitung gesundheitsbezogener Daten, erteilt über die Health Connect/Samsung Health/Huawei Health Service Kit
          Berechtigungen innerhalb der App).
        </p>
      </Section>

      <Section title="3. Erhobene Daten">
        <p>
          FitMesh Sync liest folgende Gesundheitsdaten von Ihrem Android-Gerät über autorisierte
          Dienste (Health Connect, Samsung Health Data SDK, Huawei Health Service Kit):
        </p>
        <List items={[
          ["Körperliche Aktivität", "Schritte, zurückgelegte Distanz, verbrannte Kalorien (aktiv und gesamt), erklommene Stockwerke"],
          ["Herzfrequenz", "Durchschnitt, Minimum/Maximum, Ruheherzfrequenz, HRV"],
          ["Schlaf", "Gesamtdauer, Schlafphasen (Tiefschlaf, REM, Leichtschlaf, wach), Einschlaf- und Aufwachzeiten"],
          ["Körperzusammensetzung", "Gewicht, Größe, BMI (sofern vom Nutzer angegeben)"],
          ["Weitere Parameter", "Sauerstoffsättigung (SpO₂), Hauttemperatur, Höhenunterschied"],
          ["Trainingseinheiten", "Aktivitätstyp, Dauer, Distanz, Kalorien"],
          ["Konto", "E-Mail-Adresse (zur Authentifizierung über Supabase Auth) und Gerätekennung"],
          ["Von dir verfasste Inhalte", "Titel und Notizen zu Trainings: Freitext, auf unserem Backend gespeichert und mit deinem Konto verknüpft"],
          ["Käufe", "Verlauf der In-App-Käufe, Kaufversuche und Abonnementstatus, mit deinem Konto verknüpft"],
          ["Kennungen", "Installationskennung, Push-Benachrichtigungstoken und Kontokennung: gemeinsam gespeichert und daher mit deiner Identität verknüpft"],
        ]} />
        <p className="text-text-primary font-medium">
          Gesundheits- und Fitnessdaten sind mit deinem Konto verknüpft: jede Messung wird zusammen mit deiner Nutzerkennung gespeichert. Google Sign-In erklärt, sofern du es nutzt, in eigenem Namen Name, E-Mail, Telefonnummer, ungefähren Standort, Kennungen und Nutzungsdaten zu erheben, teilweise für eigene Analysezwecke von Google.
        </p>
        <Callout>
          Wichtig: Diese Daten werden ausschließlich aus bereits auf Ihrem Gerät vorhandenen
          Gesundheitsdiensten gelesen und nur nachdem Sie die erforderlichen Berechtigungen
          ausdrücklich erteilt haben.
        </Callout>
        <p className="text-sm text-text-muted mt-3">
          <strong>Huawei Health Service Kit (optionale Android-Nur-Lese-Integration):</strong>{" "}
          wenn Sie Huawei Health auf Android (Version 3.12.0) verbinden, fordert die App ausschließlich die vier Nur-Lese-Berechtigungen <code>step.read</code> (Schritte), <code>activityrecord.read</code> (Trainings), <code>heartrate.read</code> (Intraday-Herzfrequenz) und <code>sleep.read</code> (Schlaf) an. Es werden keine Schreibrechte, keine kontinuierlichen Kalorien und keine Sauerstoffsättigung (SpO₂) angefordert. Die importierten Werte dienen ausschließlich Ihrer persönlichen Fitness-Anzeige in FitMesh Sync (kein medizinischer Zweck, kein Verkauf, keine Werbung) und bleiben lokal auf Ihrem Gerät gespeichert (Gesundheits-Cloud in 3.12.0 deaktiviert). Sie können Huawei Health jederzeit unter Quellen in FitMesh Sync trennen (wodurch lokale Huawei-Daten gelöscht werden) und die Einwilligung in den Einstellungen von Huawei Health / HMS Core widerrufen.
        </p>
        <p className="text-sm text-text-muted mt-3">
          <strong>{PRIVACY_POLAR.de.s3Titolo}</strong>{" "}{PRIVACY_POLAR.de.s3}
        </p>
        <div className="text-sm text-text-muted">
          <List items={PRIVACY_POLAR.de.s3Voci} />
        </div>
      </Section>

      <Section title="4. Verwendung der Daten">
        <p>Die erhobenen Daten werden ausschließlich verwendet für:</p>
        <List items={[
          ["Synchronisierung", "Empfang und Speicherung Ihrer Gesundheitsmetriken in unserem Cloud-Backend"],
          ["Visualisierung", "Darstellung der Daten auf der Dashboard-Ansicht der App"],
          ["Support", "Diagnose technischer Probleme, wenn Sie uns diese per E-Mail melden"],
          ["Benachrichtigungen", "Versand konfigurierbarer Erinnerungen (z. B. Sync-Hinweise) über Firebase Cloud Messaging"],
          ["Stabilität", "App-Abstürze und Fehler über Firebase Crashlytics diagnostizieren"],
          ["Widerruf des Garmin-Zugriffs (falls Sie Garmin direkt mit FitMesh verbunden hatten)", "Abschluss des Widerrufs des Zugriffs von FitMesh auf Ihre Garmin-Daten, nachdem Sie die Löschung Ihres Kontos beantragt haben (Details in Abschnitt 7)"],
          PRIVACY_POLAR.de.s4,
        ]} />
        <p className="text-text-primary font-medium">
          Wir verkaufen, teilen oder verwenden Ihre Daten nicht für Werbung oder Marketing.
          Es findet keine automatisierte Profilbildung statt, die rechtliche Wirkung für den Nutzer entfaltet.
        </p>
      </Section>

      <Section title="5. Datenspeicherung">
        <p>
          Synchronisierte Daten werden an das FitMesh Sync-Backend gesendet, das gehostet wird bei:
        </p>
        <List items={[
          ["Vercel Inc.", "Hosting der serverlosen API für fitmesh.fit (bevorzugte Region: Europa fra1; einige Edge-Funktionen laufen in der dem Nutzer nächstgelegenen Region)"],
          ["Supabase Inc.", "verwaltete PostgreSQL-Datenbank + Authentifizierung + Speicher (Projekt in EU-Region, eu-central-1 Frankfurt)"],
        ]} />
        <p>
          Die Daten verbleiben bis zur Synchronisierung in einem lokalen Cache auf Ihrem
          Android-Gerät. Nach Empfangsbestätigung wird der lokale Cache geleert.
        </p>
        <p className="text-sm">
          Es gibt auch einen technischen Self-Hosting-Mechanismus (ein alternatives, selbst
          gewähltes Supabase-Backend): siehe den <Link href="/en/self-host" className="text-brand-aqua hover:text-brand-green underline underline-offset-4">aktuellen Status</Link>.
        </p>
      </Section>

      <Section title="6. Internationale Datenübermittlungen (außerhalb der EU)">
        <p>
          Die primäre Datenbank (Supabase Postgres) wird in der Europäischen Union (Frankfurt,
          Deutschland) gehostet. Einige Zusatzdienste bedingen jedoch eine Übermittlung in
          Drittländer, insbesondere in die USA:
        </p>
        <List items={[
          ["Vercel (USA)", "Edge-Runtime und Anfrage-Logging. Übermittlung auf Grundlage der von der Europäischen Kommission genehmigten Standardvertragsklauseln (SCC, Beschluss 2021/914) und eines mit Vercel unterzeichneten Datenverarbeitungsvertrags (DPA)"],
          ["Resend (USA)", "Versand transaktionaler E-Mails (Beta-Anmeldebestätigung, Support-Kommunikation). Übermittlung auf Grundlage von SCC + DPA"],
          ["Firebase Cloud Messaging (Google LLC, USA)", "Push-Benachrichtigungstransport. Google hält SCC und das EU-US Data Privacy Framework ein"],
          ["Firebase Crashlytics (Google LLC, USA)", "App-Absturz- und Stabilitätsdiagnose. Google hält SCC und das EU-US Data Privacy Framework ein"],
          ["Google Sign-In (Google LLC, USA)", "optionale Authentifizierung über Google-Konto. Übermittlung auf Grundlage von SCC + DPF"],
          ["Firebase Installations (Google LLC, USA)", "technische Installationskennung, von Crashlytics und den Benachrichtigungen verwendet. Der Anbieter deklariert sie als Diagnosedaten"],
          ["OpenStreetMap Foundation (Vereinigtes Königreich)", "wenn du die Karte eines Trainings öffnest, lädt die App die Kartenkacheln von deren Servern: die Anfrage verrät den betrachteten Bereich. Die aufgezeichnete Route wird NIE gesendet: sie bleibt auf dem Gerät"],
          PRIVACY_POLAR.de.s6,
        ]} />
        <p>
          Vor der Übermittlung von Daten in die USA haben wir eine Übertragungsfolgenabschätzung
          (Transfer Impact Assessment) durchgeführt: die übermittelten Daten sind begrenzt und
          enthalten keine reinen biometrischen Identifikatoren; die SCC enthalten
          Aussetzungsklauseln bei Anfragen staatlicher Behörden; die gewählten Anbieter halten das
          EU-US Data Privacy Framework ein, soweit verfügbar.
        </p>
      </Section>

      <Section title="7. Datenspeicherdauer (Retention)">
        <List items={[
          ["Gesundheitsmetriken", "gespeichert solange das Nutzerkonto aktiv ist. Die Löschung folgt dem auf der Seite zur Kontolöschung (fitmesh.fit/delete-account) beschriebenen Ablauf und löscht die zugehörigen Gesundheitsdaten endgültig"],
          ["Anwendungs- und Sync-Logs", "90 Tage zur Fehlerbehebung aufbewahrt, danach automatisch gelöscht"],
          ["Kontakt-E-Mails (Datenschutz/Support)", "24 Monate zur Sicherstellung des Support-Kontinuums aufbewahrt, danach gelöscht"],
          ["Datenbank-Sicherungskopien", "FitMesh erstellt oder speichert derzeit keine eigenen Datenbank-Sicherungskopien. Der Datenbankanbieter kann technische Wiederherstellungskopien der Plattform bis zu 7 Tage lang aufbewahren. Verbleibende Daten in diesen Kopien werden nach der Kontolöschung nicht von FitMesh für die normale Verarbeitung genutzt und verfallen mit dem Sicherungszyklus des Anbieters"],
          ["Beta-Anmeldedaten", "bis zum öffentlichen Launch aufbewahrt, danach anonymisiert oder gelöscht"],
          ["Daten für den Widerruf des Garmin-Zugriffs (falls Sie Garmin direkt mit FitMesh verbunden hatten)", `sobald Ihr Antrag auf Löschung des Kontos erfasst ist (sofort über die App oder die Website; nach Prüfung Ihrer Identität, wenn Sie ihn per E-Mail stellen), beendet FitMesh den Import Ihrer Garmin-Daten und bittet Garmin, den Zugriff von FitMesh auf diese Daten zu widerrufen. Nur um diesen Widerruf abzuschließen, speichert FitMesh Ihre Garmin-Nutzer-ID und die verschlüsselten Zugriffstoken, getrennt von Ihrem FitMesh-Konto, das danach gelöscht wird: Solange das Konto besteht, lassen sich diese Daten über Ihre Garmin-Nutzer-ID wieder dem Konto zuordnen; nach der Löschung des Kontos ist das nicht mehr möglich. Antwortet Garmin nicht, versucht FitMesh es automatisch erneut, längstens bis 7 Tage nach der Erfassung Ihres Löschantrags. Diese Daten werden gelöscht, sobald der Widerruf erfolgreich ist oder sobald er nicht mehr nötig oder nicht mehr möglich ist; spätestens 7 Tage nach der Erfassung Ihres Löschantrags werden sie auch dann gelöscht, wenn der Widerruf nicht gelungen ist. Rechtsgrundlage: ${BASE_GIURIDICA_REVOCA_GARMIN.de}`],
          PRIVACY_POLAR.de.s7,
        ]} />
      </Section>

      <Section title="8. Erforderliche Berechtigungen">
        <p>FitMesh Sync benötigt folgende Berechtigungen:</p>
        <List items={[
          ["Health Connect", "zum Lesen von Gesundheitsdaten aus dem Android-Betriebssystem"],
          ["Samsung Health (optional)", "bei Besitz einer Galaxy Watch, für zusätzliche Daten, die Health Connect nicht bereitstellt"],
          ["Huawei Health Service Kit (optional, nur Android)", "zum lokalen Nur-Lese-Import von Schritten (step.read), Trainings (activityrecord.read), Intraday-Herzfrequenz (heartrate.read) und Schlaf (sleep.read)"],
          ["Internetzugang", "zur Synchronisierung der Daten mit dem FitMesh Sync-Backend"],
          ["Hintergrund-Sync", "zum periodischen Senden von Daten auch wenn die App geschlossen ist (best-effort: abhängig vom Betriebssystem)"],
          ["Benachrichtigungen", "zum Empfang von Sync-Erinnerungen und Systemmeldungen"],
          ["Ausnahme von der Akkuoptimierung", "um die Wahrscheinlichkeit zu verringern, dass das Betriebssystem die Hintergrundsynchronisierung blockiert"],
        ]} />
        <p>
          Alle Berechtigungen werden ausdrücklich angefordert und können jederzeit in den
          Geräte- oder App-Einstellungen widerrufen werden.
        </p>
      </Section>

      <Section title="9. Datensicherheit">
        <List items={[
          ["Übertragung", "alle Daten werden über HTTPS/TLS 1.2+ an fitmesh.fit übertragen"],
          ["Lokale Speicherung", "der lokale Cache wird nach vom Server bestätigter Zustellung geleert"],
          ["Authentifizierungs-Token", "Supabase-JWT im Android Keystore gespeichert (flutter_secure_storage)"],
          ["Row-Level Security", "jeder Nutzer kann ausschließlich seine eigenen Datensätze lesen und schreiben (Supabase-RLS-Richtlinien auf allen exponierten Tabellen)"],
          ["Keine Drittanbieter-Tracker in der App", "es sind keine Analytics-, Werbe- oder Profilierungs-SDKs in die App integriert"],
        ]} />
      </Section>

      <Section title="10. Ihre Rechte">
        <p>Gemäß der DSGVO haben Sie das Recht:</p>
        <List items={[
          ["Auskunft", "eine Kopie Ihrer bei uns gespeicherten Daten anzufordern"],
          ["Berichtigung", "unrichtige oder unvollständige Daten zu korrigieren"],
          ["Löschung", "die vollständige Löschung Ihres Kontos und der zugehörigen Daten zu verlangen, mit einer Dauer, die vom genutzten Kanal abhängt: siehe die Seite zur Kontolöschung (fitmesh.fit/delete-account)"],
          ["Einschränkung", "in bestimmten Fällen die Einschränkung der Verarbeitung zu verlangen"],
          ["Datenübertragbarkeit", "alle Ihre Daten selbst in strukturiertem JSON-Format aus der Export-Seite im Nutzerbereich (/app/export) zu exportieren"],
          ["Widerspruch", "der Verarbeitung aus legitimen Gründen zu widersprechen"],
          ["Widerruf der Einwilligung", "die Berechtigungen zum Zugriff auf Gesundheitsdaten jederzeit zu deaktivieren (der Widerruf berührt nicht die Rechtmäßigkeit der vor dem Widerruf erfolgten Verarbeitung)"],
        ]} />
        <p><strong>{PRIVACY_POLAR.de.s10Titolo}</strong>{" "}{PRIVACY_POLAR.de.s10}</p>
        <p>
          Das Recht auf Datenübertragbarkeit (Datenexport) und auf Löschung können Sie direkt
          im Nutzerbereich selbst ausüben. Für die übrigen Rechte oder falls Sie es vorziehen,
          schreiben Sie uns an{" "}
          <a className="text-brand-aqua hover:text-brand-blue underline underline-offset-4" href="mailto:privacy@fitmesh.fit">
            privacy@fitmesh.fit
          </a>
          . Wir antworten innerhalb von 30 Tagen gemäß Art. 12 DSGVO.
        </p>
      </Section>

      <Section title="11. Drittanbieter (Auftragsverarbeiter)">
        <p>FitMesh Sync nutzt folgende Auftragsverarbeiter:</p>
        <List items={[
          ["Health Connect (Google LLC)", "Android-Gesundheitsdatenquelle, lokal gelesen, nicht von uns an Google übermittelt"],
          ["Samsung Health Data SDK (Samsung Electronics)", "Galaxy Watch-Datenquelle, lokal gelesen"],
          ["Huawei Health Service Kit (Huawei Device Co., Ltd.)", "Huawei-Health-Datenquelle auf Android (nur Lesen: step.read, activityrecord.read, heartrate.read, sleep.read), lokal auf dem Gerät gelesen, von uns nicht an Huawei übermittelt"],
          ["Supabase Inc.", "verwaltetes PostgreSQL + Auth (Frankfurt, DE), DPA unterzeichnet"],
          ["Vercel Inc.", "serverlose API-Hosting (USA, globale Edge), DPA unterzeichnet + SCC"],
          ["Resend, Inc.", "transaktionale E-Mail-Zustellung (USA), DPA + SCC"],
          ["Google LLC (Firebase Cloud Messaging)", "Push-Benachrichtigungstransport (USA), DPA + SCC + DPF"],
          ["Google LLC (Firebase Crashlytics)", "App-Absturzdiagnose (USA), DPA + SCC + DPF"],
          ["Google LLC (Google Sign-In, optional)", "OAuth-Authentifizierung (USA), DPA + SCC + DPF"],
          ["Google LLC (Google Play Billing)", "Verwaltung von In-App-Käufen, unterliegt den Google Play-Nutzungsbedingungen"],
          ["Google Analytics 4 (nur Website, Opt-in)", "Nutzungsstatistiken der Website, die erst nach ausdrücklicher Einwilligung im Cookie-Banner erhoben werden; die Wahl lässt sich unter „Cookie-Einstellungen“ ändern"],
          PRIVACY_POLAR.de.s11,
        ]} />
        <p>
          Weitere Details zu den Website-Cookies finden Sie in unserer{" "}
          <a href="/de/cookies" className="text-brand-aqua hover:text-brand-blue underline underline-offset-4">Cookie-Richtlinie</a>.
        </p>
      </Section>

      <Section title="12. Änderungen">
        <p>
          Diese Datenschutzerklärung kann von Zeit zu Zeit aktualisiert werden. Bei wesentlichen
          Änderungen werden wir Sie per E-Mail oder über einen Hinweis in der App vor der
          nächsten Synchronisierung informieren. Das Datum der letzten Aktualisierung ist oben
          auf dieser Seite angegeben.
        </p>
      </Section>

      <Section title="13. Minderjährige">
        <p>
          FitMesh Sync richtet sich nicht an Nutzer unter 16 Jahren (Altersgrenze gemäß Art. 8
          DSGVO für die digitale Einwilligung). Wir erheben wissentlich keine personenbezogenen
          Daten von Minderjährigen unter 16 Jahren ohne Einwilligung der Person mit elterlicher
          Verantwortung.
        </p>
      </Section>

      <Section title="14. Beschwerden bei der Aufsichtsbehörde">
        <p>
          Wenn Sie der Ansicht sind, dass die Verarbeitung Ihrer Daten gegen die DSGVO verstößt,
          können Sie eine Beschwerde bei der zuständigen Datenschutzaufsichtsbehörde einreichen.
          Für Nutzer mit Wohnsitz in Italien ist dies der Garante per la Protezione dei Dati
          Personali:{" "}
          <a className="text-brand-aqua hover:text-brand-blue underline underline-offset-4" href="https://www.garanteprivacy.it/" target="_blank" rel="noopener">
            garanteprivacy.it
          </a>
          . Wohnen Sie in einem anderen EU-Mitgliedstaat, können Sie sich an Ihre nationale
          zuständige Behörde wenden.
        </p>
      </Section>

      <Section title="15. Kontakt">
        <div className="rounded-[14px] border border-divider bg-bg-card/60 p-6">
          <ul className="space-y-1.5 text-sm">
            <li><span className="text-text-muted">Datenschutz:</span> <a className="text-brand-aqua hover:text-brand-blue" href="mailto:privacy@fitmesh.fit">privacy@fitmesh.fit</a></li>
            <li><span className="text-text-muted">Support:</span> <a className="text-brand-aqua hover:text-brand-blue" href="mailto:support@fitmesh.fit">support@fitmesh.fit</a></li>
            <li><span className="text-text-muted">Allgemein:</span> <a className="text-brand-aqua hover:text-brand-blue" href="mailto:hello@fitmesh.fit">hello@fitmesh.fit</a></li>
            <li><span className="text-text-muted">Website:</span> <a className="text-brand-aqua hover:text-brand-blue" href="https://www.fitmesh.fit">www.fitmesh.fit</a></li>
          </ul>
        </div>
      </Section>
    </>
  );
}

function PrivacyPT() {
  return (
    <>
      <Section title="1. Controlador de dados">
        <div className="rounded-[14px] border border-divider bg-bg-card/60 p-6">
          <TraderIdentity locale="pt" showContact={false} className="text-sm" />
          <ul className="mt-4 space-y-1.5 text-sm">
            <li><span className="text-text-muted">Contato de privacidade:</span> <a className="text-brand-aqua hover:text-brand-blue" href="mailto:privacy@fitmesh.fit">privacy@fitmesh.fit</a></li>
            <li><span className="text-text-muted">DPO (Encarregado de Proteção de Dados):</span> não designado. O tratamento não se enquadra nos casos de designação obrigatória previstos no art. 37 do GDPR (autoridade pública, monitoramento sistemático em larga escala, categorias especiais em larga escala). Para qualquer solicitação sobre privacidade, use o e-mail acima.</li>
          </ul>
        </div>
      </Section>

      <Section title="2. Introdução">
        <p>
          FitMesh Sync ("nós", "nosso", "o app") respeita sua privacidade e se compromete a proteger
          seus dados pessoais. Esta Política de Privacidade explica como coletamos, usamos e
          protegemos informações de saúde quando você usa nosso aplicativo móvel FitMesh Sync
          (<em>com.fitmeshsync.app</em> no Google Play).
        </p>
        <p>
          Base legal do tratamento: art. 6(1)(b) do GDPR (execução do serviço solicitado pelo
          usuário) e art. 9(2)(a) do GDPR (consentimento explícito para o tratamento de dados
          relativos à saúde, concedido por meio das permissões do Health Connect/Samsung Health/Huawei Health Service Kit
          dentro do app).
        </p>
      </Section>

      <Section title="3. Dados que coletamos">
        <p>
          FitMesh Sync lê os seguintes dados de saúde do seu dispositivo Android por meio de
          serviços autorizados (Health Connect, Samsung Health Data SDK, Huawei Health Service Kit):
        </p>
        <List items={[
          ["Atividade física", "passos, distância percorrida, calorias queimadas (ativas e totais), andares subidos"],
          ["Frequência cardíaca", "média, mínimo/máximo, frequência cardíaca em repouso, HRV"],
          ["Sono", "duração total, fases (profundo, REM, leve, acordado), horários de início e fim"],
          ["Composição corporal", "peso, altura, IMC (quando fornecidos pelo usuário)"],
          ["Outros parâmetros", "saturação de oxigênio (SpO₂), temperatura da pele, ganho de elevação"],
          ["Sessões de treino", "tipo de atividade, duração, distância, calorias"],
          ["Conta", "endereço de e-mail (para autenticação via Supabase Auth) e identificador do dispositivo"],
          ["Conteúdo escrito por ti", "título e notas dos treinos: texto livre, armazenado no nosso backend e associado à tua conta"],
          ["Compras", "histórico de compras na app, tentativas de compra e estado da subscrição, associados à tua conta"],
          ["Identificadores", "identificador da instalação, token de notificações push e identificador da conta: são armazenados em conjunto, portanto associados à tua identidade"],
        ]} />
        <p className="text-text-primary font-medium">
          Os dados de saúde e atividade estão associados à tua conta: cada medição é armazenada junto com o teu identificador de utilizador. O Google Sign-In, se o usares, declara recolher por conta própria nome, e-mail, número de telefone, localização aproximada, identificadores e dados de utilização, em parte para fins analíticos do próprio Google.
        </p>
        <Callout>
          Importante: esses dados são lidos apenas dos serviços de saúde já presentes no seu
          dispositivo e somente após você ter concedido explicitamente as permissões necessárias.
        </Callout>
        <p className="text-sm text-text-muted mt-3">
          <strong>Huawei Health Service Kit (integração Android opcional somente leitura):</strong>{" "}
          ao conectar o Huawei Health no Android (versão 3.12.0), o app solicita exclusivamente as quatro permissões somente leitura <code>step.read</code> (passos), <code>activityrecord.read</code> (treinos), <code>heartrate.read</code> (frequência cardíaca intradia) e <code>sleep.read</code> (sono). Nenhuma permissão de escrita, calorias contínuas ou saturação de oxigênio (SpO₂) é solicitada. Os dados importados são usados apenas para exibição pessoal de fitness no FitMesh Sync (sem fins médicos, venda ou publicidade) e armazenados apenas localmente no seu dispositivo (nuvem de saúde desativada na 3.12.0). Você pode desconectar o Huawei Health a qualquer momento em Fontes no FitMesh Sync (removendo os dados locais da Huawei) e revogar as permissões nas configurações do Huawei Health / HMS Core.
        </p>
        <p className="text-sm text-text-muted mt-3">
          <strong>{PRIVACY_POLAR.pt.s3Titolo}</strong>{" "}{PRIVACY_POLAR.pt.s3}
        </p>
        <div className="text-sm text-text-muted">
          <List items={PRIVACY_POLAR.pt.s3Voci} />
        </div>
      </Section>

      <Section title="4. Como usamos os dados">
        <p>Os dados coletados são usados exclusivamente para:</p>
        <List items={[
          ["Sincronização", "receber e armazenar suas métricas de saúde no nosso backend na nuvem"],
          ["Visualização", "exibir os dados no painel do app"],
          ["Suporte", "diagnosticar problemas técnicos quando você os reporta por e-mail"],
          ["Notificações", "enviar lembretes configuráveis (por exemplo, avisos de sincronização) via Firebase Cloud Messaging"],
          ["Estabilidade", "diagnosticar falhas e erros do app via Firebase Crashlytics"],
          ["Revogação do acesso à Garmin (se você tinha conectado a Garmin diretamente à FitMesh)", "concluir a revogação do acesso da FitMesh aos seus dados da Garmin depois que você pedir a exclusão da conta (detalhes na seção 7)"],
          PRIVACY_POLAR.pt.s4,
        ]} />
        <p className="text-text-primary font-medium">
          Não vendemos, compartilhamos nem usamos seus dados para publicidade ou marketing.
          Não realizamos nenhuma criação de perfis automatizada que produza efeitos jurídicos sobre o usuário.
        </p>
      </Section>

      <Section title="5. Onde os dados são armazenados">
        <p>
          Os dados sincronizados são enviados ao backend do FitMesh Sync hospedado em:
        </p>
        <List items={[
          ["Vercel Inc.", "hospedagem da API serverless de fitmesh.fit (região preferencial: Europa fra1; algumas funções edge são executadas na região mais próxima do usuário)"],
          ["Supabase Inc.", "banco de dados PostgreSQL gerenciado + autenticação + armazenamento (projeto na região da UE, eu-central-1 Frankfurt)"],
        ]} />
        <p>
          Os dados permanecem no seu dispositivo Android em um cache local até o momento da
          sincronização. Após a confirmação de recebimento, o cache local é limpo.
        </p>
        <p className="text-sm">
          Também existe um mecanismo técnico de self-hosting (backend Supabase alternativo
          escolhido pelo usuário): veja o <Link href="/en/self-host" className="text-brand-aqua hover:text-brand-green underline underline-offset-4">status atual</Link>.
        </p>
      </Section>

      <Section title="6. Transferências internacionais de dados (fora da UE)">
        <p>
          O banco de dados principal (Supabase Postgres) está hospedado na União Europeia
          (Frankfurt, Alemanha). No entanto, alguns serviços auxiliares envolvem transferência
          para países terceiros, em especial os Estados Unidos:
        </p>
        <List items={[
          ["Vercel (EUA)", "edge runtime e registro de requisições. Transferência baseada nas Cláusulas Contratuais Padrão (SCC) aprovadas pela Comissão Europeia (Decisão 2021/914) e no Adendo de Processamento de Dados assinado com a Vercel"],
          ["Resend (EUA)", "envio de e-mails transacionais (confirmação de cadastro beta, comunicações de suporte). Transferência baseada em SCC + DPA"],
          ["Firebase Cloud Messaging (Google LLC, EUA)", "transporte de notificações push. O Google adere às SCC e ao EU-US Data Privacy Framework"],
          ["Firebase Crashlytics (Google LLC, EUA)", "diagnóstico de falhas e estabilidade do app. O Google adere às SCC e ao EU-US Data Privacy Framework"],
          ["Google Sign-In (Google LLC, EUA)", "autenticação opcional via conta Google. Transferência baseada em SCC + DPF"],
          ["Firebase Installations (Google LLC, EUA)", "identificador técnico da instalação, usado pelo Crashlytics e pelas notificações. O fornecedor declara-o como dado de diagnóstico"],
          ["OpenStreetMap Foundation (Reino Unido)", "quando abres o mapa de um treino, a app descarrega os mosaicos do mapa dos servidores deles: o pedido revela a zona que estás a ver. O percurso registado NUNCA é enviado: fica no dispositivo"],
          PRIVACY_POLAR.pt.s6,
        ]} />
        <p>
          Antes de transferir dados para os EUA, realizamos uma Avaliação de Impacto da
          Transferência: os dados transferidos são limitados e não incluem identificadores
          biométricos puros; as SCC incluem cláusulas de suspensão em caso de solicitações de
          autoridades governamentais; os fornecedores escolhidos aderem ao EU-US Data Privacy
          Framework quando disponível.
        </p>
      </Section>

      <Section title="7. Retenção de dados">
        <List items={[
          ["Métricas de saúde", "mantidas enquanto a conta do usuário estiver ativa. A exclusão segue o processo descrito na página de exclusão de conta (fitmesh.fit/delete-account), eliminando definitivamente os dados de saúde associados"],
          ["Logs de aplicação e sincronização", "mantidos por 90 dias para fins de diagnóstico, depois excluídos automaticamente"],
          ["E-mails de contato (privacidade/suporte)", "mantidos por 24 meses para garantir a continuidade do suporte, depois excluídos"],
          ["Backups do banco de dados", "A FitMesh não cria nem mantém atualmente cópias de segurança separadas do banco de dados. O fornecedor do banco de dados pode manter cópias técnicas de recuperação da plataforma por até 7 dias. Os dados que permaneçam nessas cópias após a eliminação da conta não são utilizados pela FitMesh para o tratamento normal e expiram com o ciclo de backup do fornecedor"],
          ["Dados de cadastro beta", "mantidos até o lançamento público, depois anonimizados ou excluídos"],
          ["Dados para revogar o acesso à Garmin (se você tinha conectado a Garmin diretamente à FitMesh)", `quando o seu pedido de exclusão da conta é registrado (na hora pelo app ou pelo site; depois de verificarmos a sua identidade, se você pedir por e-mail), a FitMesh para de importar os seus dados da Garmin e pede à Garmin que revogue o acesso da FitMesh a esses dados. Somente para concluir essa revogação, a FitMesh guarda o seu ID de usuário da Garmin e os tokens de acesso criptografados, separados da sua conta FitMesh, que depois é excluída: enquanto a conta existe, o seu ID de usuário da Garmin permite vincular esses dados de novo à conta; depois da exclusão da conta, isso não é mais possível. Se a Garmin não responder, a FitMesh tenta de novo automaticamente por até 7 dias a partir do registro do seu pedido de exclusão. Esses dados são excluídos assim que a revogação dá certo, ou assim que ela deixa de ser necessária ou de ser possível; em qualquer caso, são excluídos em até 7 dias a partir do registro do seu pedido de exclusão, mesmo que a revogação não tenha dado certo. Base legal: ${BASE_GIURIDICA_REVOCA_GARMIN.pt}`],
          PRIVACY_POLAR.pt.s7,
        ]} />
      </Section>

      <Section title="8. Permissões necessárias">
        <p>FitMesh Sync requer as seguintes permissões:</p>
        <List items={[
          ["Health Connect", "para ler dados de saúde do sistema operacional Android"],
          ["Samsung Health (opcional)", "se você possui uma Galaxy Watch, para dados adicionais não disponibilizados pelo Health Connect"],
          ["Huawei Health Service Kit (opcional, apenas Android)", "para importar localmente em somente leitura passos (step.read), treinos (activityrecord.read), frequência cardíaca intradia (heartrate.read) e sono (sleep.read)"],
          ["Acesso à internet", "para sincronizar os dados com o backend do FitMesh Sync"],
          ["Sincronização em segundo plano", "para enviar dados periodicamente mesmo quando o app está fechado (best-effort: depende do sistema operacional)"],
          ["Notificações", "para receber lembretes de sincronização e avisos do sistema"],
          ["Isenção de otimização de bateria", "para reduzir a probabilidade de o sistema operacional bloquear a sincronização em segundo plano"],
        ]} />
        <p>
          Todas as permissões são solicitadas explicitamente e você pode revogá-las a qualquer
          momento nas configurações do dispositivo ou do aplicativo.
        </p>
      </Section>

      <Section title="9. Segurança dos dados">
        <List items={[
          ["Transporte", "todos os dados trafegam via HTTPS/TLS 1.2+ para fitmesh.fit"],
          ["Persistência local", "o cache local é limpo após a entrega confirmada pelo servidor"],
          ["Tokens de autenticação", "JWT do Supabase armazenados no Android Keystore (flutter_secure_storage)"],
          ["Row-Level Security", "cada usuário pode ler e gravar apenas seus próprios registros (políticas RLS do Supabase em todas as tabelas expostas)"],
          ["Sem rastreadores de terceiros no app", "não incluímos SDKs de análise, publicidade ou criação de perfis no app"],
        ]} />
      </Section>

      <Section title="10. Seus direitos">
        <p>De acordo com o GDPR, você tem o direito de:</p>
        <List items={[
          ["Acesso", "solicitar uma cópia dos seus dados armazenados nos nossos sistemas"],
          ["Retificação", "corrigir dados inexatos ou incompletos"],
          ["Exclusão", "solicitar a exclusão completa da sua conta e dos dados associados, com prazos que dependem do canal usado: consulte a página de exclusão de conta (fitmesh.fit/delete-account)"],
          ["Limitação", "solicitar a limitação do tratamento em casos específicos"],
          ["Portabilidade", "exportar todos os seus dados por conta própria, em formato JSON estruturado, na página de exportação disponível na área do usuário (/app/export)"],
          ["Oposição", "se opor ao tratamento por motivos legítimos"],
          ["Retirar o consentimento", "desativar as permissões de acesso a dados de saúde a qualquer momento (a retirada não afeta a licitude do tratamento realizado antes dela)"],
        ]} />
        <p><strong>{PRIVACY_POLAR.pt.s10Titolo}</strong>{" "}{PRIVACY_POLAR.pt.s10}</p>
        <p>
          Você pode exercer por conta própria os direitos de portabilidade (exportação de dados)
          e exclusão diretamente na área do usuário. Para os demais direitos, ou se preferir,
          escreva para{" "}
          <a className="text-brand-aqua hover:text-brand-blue underline underline-offset-4" href="mailto:privacy@fitmesh.fit">
            privacy@fitmesh.fit
          </a>
          . Respondemos em até 30 dias conforme exigido pelo art. 12 do GDPR.
        </p>
      </Section>

      <Section title="11. Terceiros (operadores de dados)">
        <p>FitMesh Sync utiliza os seguintes operadores de dados:</p>
        <List items={[
          ["Health Connect (Google LLC)", "fonte de dados de saúde Android, lidos localmente, não comunicados por nós ao Google"],
          ["Samsung Health Data SDK (Samsung Electronics)", "fonte de dados da Galaxy Watch, lidos localmente"],
          ["Huawei Health Service Kit (Huawei Device Co., Ltd.)", "fonte de dados Huawei Health no Android (somente leitura: step.read, activityrecord.read, heartrate.read, sleep.read), lidos localmente no dispositivo, não enviados à Huawei por nós"],
          ["Supabase Inc.", "PostgreSQL gerenciado + Auth (Frankfurt, DE), DPA assinado"],
          ["Vercel Inc.", "hospedagem de API serverless (EUA, edge global), DPA assinado + SCC"],
          ["Resend, Inc.", "entrega de e-mails transacionais (EUA), DPA + SCC"],
          ["Google LLC (Firebase Cloud Messaging)", "transporte de notificações push (EUA), DPA + SCC + DPF"],
          ["Google LLC (Firebase Crashlytics)", "diagnóstico de falhas do app (EUA), DPA + SCC + DPF"],
          ["Google LLC (Google Sign-In, opcional)", "autenticação OAuth (EUA), DPA + SCC + DPF"],
          ["Google LLC (Google Play Billing)", "gerenciamento de compras no app, sujeito aos Termos do Google Play"],
          ["Google Analytics 4 (somente site, opt-in)", "estatísticas de uso do site, coletadas somente após consentimento explícito no banner de cookies; a escolha pode ser alterada em “Preferências de cookies”"],
          PRIVACY_POLAR.pt.s11,
        ]} />
        <p>
          Mais detalhes sobre os cookies do site em nossa{" "}
          <a href="/pt/cookies" className="text-brand-aqua hover:text-brand-blue underline underline-offset-4">Política de Cookies</a>.
        </p>
      </Section>

      <Section title="12. Alterações">
        <p>
          Podemos atualizar esta Política de Privacidade periodicamente. Para alterações
          significativas, notificaremos você por e-mail ou com um aviso no app antes da próxima
          sincronização. A data da última atualização é indicada no topo desta página.
        </p>
      </Section>

      <Section title="13. Menores">
        <p>
          FitMesh Sync não se destina a usuários com menos de 16 anos (idade mínima para
          consentimento digital segundo o art. 8 do GDPR). Não coletamos conscientemente dados
          pessoais de menores de 16 anos sem o consentimento de quem detém a responsabilidade
          parental.
        </p>
      </Section>

      <Section title="14. Reclamações à autoridade supervisora">
        <p>
          Se você acredita que o tratamento dos seus dados viola o GDPR, pode apresentar uma
          reclamação à autoridade de proteção de dados do seu país. Para residentes na Itália,
          a autoridade competente é o Garante per la Protezione dei Dati Personali:{" "}
          <a className="text-brand-aqua hover:text-brand-blue underline underline-offset-4" href="https://www.garanteprivacy.it/" target="_blank" rel="noopener">
            garanteprivacy.it
          </a>
          . Se você residir em outro Estado-Membro da UE, pode recorrer à sua autoridade
          nacional competente.
        </p>
      </Section>

      <Section title="15. Contato">
        <div className="rounded-[14px] border border-divider bg-bg-card/60 p-6">
          <ul className="space-y-1.5 text-sm">
            <li><span className="text-text-muted">Privacidade:</span> <a className="text-brand-aqua hover:text-brand-blue" href="mailto:privacy@fitmesh.fit">privacy@fitmesh.fit</a></li>
            <li><span className="text-text-muted">Suporte:</span> <a className="text-brand-aqua hover:text-brand-blue" href="mailto:support@fitmesh.fit">support@fitmesh.fit</a></li>
            <li><span className="text-text-muted">Geral:</span> <a className="text-brand-aqua hover:text-brand-blue" href="mailto:hello@fitmesh.fit">hello@fitmesh.fit</a></li>
            <li><span className="text-text-muted">Site:</span> <a className="text-brand-aqua hover:text-brand-blue" href="https://www.fitmesh.fit">www.fitmesh.fit</a></li>
          </ul>
        </div>
      </Section>
    </>
  );
}

function PrivacyFR() {
  return (
    <>
      <Section title="1. Responsable du traitement">
        <div className="rounded-[14px] border border-divider bg-bg-card/60 p-6">
          <TraderIdentity locale="fr" showContact={false} className="text-sm" />
          <ul className="mt-4 space-y-1.5 text-sm">
            <li><span className="text-text-muted">Contact vie privée:</span> <a className="text-brand-aqua hover:text-brand-blue" href="mailto:privacy@fitmesh.fit">privacy@fitmesh.fit</a></li>
            <li><span className="text-text-muted">DPO (Délégué à la Protection des Données):</span> non désigné. Le traitement ne relève pas des cas de désignation obligatoire prévus à l'art. 37 du RGPD (autorité publique, surveillance systématique à grande échelle, catégories particulières à grande échelle). Pour toute demande relative à la vie privée, contactez l'adresse e-mail ci-dessus.</li>
          </ul>
        </div>
      </Section>

      <Section title="2. Introduction">
        <p>
          FitMesh Sync ("nous", "notre", "l'application") respecte votre vie privée et s'engage à
          protéger vos données personnelles. Cette Politique de confidentialité explique comment nous
          collectons, utilisons et protégeons les informations de santé lorsque vous utilisez notre
          application mobile FitMesh Sync (<em>com.fitmeshsync.app</em> sur Google Play).
        </p>
        <p>
          Base légale du traitement: art. 6(1)(b) du RGPD (exécution du service demandé par
          l'utilisateur) et art. 9(2)(a) du RGPD (consentement explicite au traitement de données
          relatives à la santé, accordé via les autorisations Health Connect/Samsung Health/Huawei Health Service Kit dans
          l'application).
        </p>
      </Section>

      <Section title="3. Données collectées">
        <p>
          FitMesh Sync lit les données de santé suivantes depuis votre appareil Android via des
          services autorisés (Health Connect, Samsung Health Data SDK, Huawei Health Service Kit):
        </p>
        <List items={[
          ["Activité physique", "pas, distance parcourue, calories brûlées (actives et totales), étages montés"],
          ["Fréquence cardiaque", "moyenne, plage min/max, fréquence cardiaque au repos, HRV"],
          ["Sommeil", "durée totale, phases (profond, REM, léger, éveillé), heures de début et de fin"],
          ["Composition corporelle", "poids, taille, IMC (si renseignés par l'utilisateur)"],
          ["Autres paramètres", "saturation en oxygène (SpO₂), température cutanée, dénivelé"],
          ["Séances d'entraînement", "type d'activité, durée, distance, calories"],
          ["Compte", "adresse e-mail (pour l'authentification via Supabase Auth) et identifiant de l'appareil"],
          ["Contenus que tu rédiges", "titre et notes des séances : texte libre, stocké sur notre backend et lié à ton compte"],
          ["Achats", "historique des achats intégrés, tentatives d'achat et état de l'abonnement, liés à ton compte"],
          ["Identifiants", "identifiant d'installation, jeton de notification push et identifiant de compte : stockés ensemble, donc liés à ton identité"],
        ]} />
        <p className="text-text-primary font-medium">
          Les données de santé et d'activité sont liées à ton compte : chaque mesure est stockée avec ton identifiant utilisateur. Google Sign-In, si tu l'utilises, déclare collecter pour son propre compte nom, e-mail, numéro de téléphone, position approximative, identifiants et données d'usage, en partie à des fins analytiques propres à Google.
        </p>
        <Callout>
          Important: ces données sont lues uniquement depuis les services de santé déjà présents
          sur votre appareil et seulement après que vous avez accordé explicitement les
          autorisations nécessaires.
        </Callout>
        <p className="text-sm text-text-muted mt-3">
          <strong>Huawei Health Service Kit (intégration Android optionnelle en lecture seule) :</strong>{" "}
          lorsque vous connectez Huawei Health sur Android (version 3.12.0), l'application demande exclusivement les quatre autorisations en lecture seule <code>step.read</code> (pas), <code>activityrecord.read</code> (séances d'entraînement), <code>heartrate.read</code> (fréquence cardiaque intrajournalière) et <code>sleep.read</code> (sommeil). Aucune autorisation d'écriture, de calories continues ni de saturation en oxygène (SpO₂) n'est demandée. Les données importées sont utilisées uniquement pour l'affichage fitness personnel dans FitMesh Sync (sans but médical, ni vente, ni publicité) et sont conservées uniquement localement sur votre appareil (le cloud santé est désactivé dans la 3.12.0). Vous pouvez déconnecter Huawei Health à tout moment depuis Sources dans FitMesh Sync (ce qui supprime les données locales Huawei) et révoquer l'accès dans les paramètres Huawei Health / HMS Core.
        </p>
        <p className="text-sm text-text-muted mt-3">
          <strong>{PRIVACY_POLAR.fr.s3Titolo}</strong>{" "}{PRIVACY_POLAR.fr.s3}
        </p>
        <div className="text-sm text-text-muted">
          <List items={PRIVACY_POLAR.fr.s3Voci} />
        </div>
      </Section>

      <Section title="4. Utilisation des données">
        <p>Les données collectées sont utilisées exclusivement pour:</p>
        <List items={[
          ["Synchronisation", "recevoir et stocker vos métriques de santé sur notre backend cloud"],
          ["Visualisation", "afficher les données sur le tableau de bord de l'application"],
          ["Support", "diagnostiquer les problèmes techniques lorsque vous nous les signalez par e-mail"],
          ["Notifications", "envoyer des rappels configurables (par exemple, rappels de synchronisation) via Firebase Cloud Messaging"],
          ["Stabilité", "diagnostiquer les plantages et erreurs de l'application via Firebase Crashlytics"],
          ["Révocation de l'accès à Garmin (si vous aviez connecté Garmin directement à FitMesh)", "finaliser la révocation de l'accès de FitMesh à vos données Garmin après votre demande de suppression du compte (détails à la section 7)"],
          PRIVACY_POLAR.fr.s4,
        ]} />
        <p className="text-text-primary font-medium">
          Nous ne vendons, ne partageons ni n'utilisons vos données à des fins publicitaires ou marketing.
          Aucun profilage automatisé produisant des effets juridiques sur l'utilisateur n'est effectué.
        </p>
      </Section>

      <Section title="5. Stockage des données">
        <p>
          Les données synchronisées sont envoyées au backend FitMesh Sync hébergé sur:
        </p>
        <List items={[
          ["Vercel Inc.", "hébergement de l'API serverless de fitmesh.fit (région préférée: Europe fra1; certaines fonctions edge s'exécutent dans la région la plus proche de l'utilisateur)"],
          ["Supabase Inc.", "base de données PostgreSQL gérée + authentification + stockage (projet en région UE, eu-central-1 Francfort)"],
        ]} />
        <p>
          Les données restent sur votre appareil Android dans un cache local jusqu'au moment de
          la synchronisation. Après confirmation de réception, le cache local est vidé.
        </p>
        <p className="text-sm">
          Il existe aussi un mécanisme technique de self-hosting (backend Supabase alternatif
          choisi par l'utilisateur) : voir son <Link href="/en/self-host" className="text-brand-aqua hover:text-brand-green underline underline-offset-4">état actuel</Link>.
        </p>
      </Section>

      <Section title="6. Transferts internationaux de données (hors UE)">
        <p>
          La base de données principale (Supabase Postgres) est hébergée dans l'Union européenne
          (Francfort, Allemagne). Toutefois, certains services auxiliaires impliquent un transfert
          vers des pays tiers, notamment les États-Unis:
        </p>
        <List items={[
          ["Vercel (États-Unis)", "edge runtime et journalisation des requêtes. Transfert encadré par les Clauses Contractuelles Types (CCT) approuvées par la Commission européenne (Décision 2021/914) et par l'Avenant sur le traitement des données signé avec Vercel"],
          ["Resend (États-Unis)", "envoi d'e-mails transactionnels (confirmation d'inscription bêta, communications de support). Transfert encadré par CCT + DPA"],
          ["Firebase Cloud Messaging (Google LLC, États-Unis)", "transport des notifications push. Google adhère aux CCT et au Cadre de protection des données UE-États-Unis"],
          ["Firebase Crashlytics (Google LLC, États-Unis)", "diagnostic des plantages et de la stabilité de l'application. Google adhère aux CCT et au Cadre de protection des données UE-États-Unis"],
          ["Google Sign-In (Google LLC, États-Unis)", "authentification optionnelle via compte Google. Transfert encadré par CCT + DPF"],
          ["Firebase Installations (Google LLC, États-Unis)", "identifiant technique d'installation, utilisé par Crashlytics et les notifications. Le fournisseur le déclare comme donnée de diagnostic"],
          ["OpenStreetMap Foundation (Royaume-Uni)", "quand tu ouvres la carte d'une séance, l'app télécharge les tuiles depuis leurs serveurs : la requête révèle la zone que tu consultes. Le parcours enregistré n'est JAMAIS envoyé : il reste sur l'appareil"],
          PRIVACY_POLAR.fr.s6,
        ]} />
        <p>
          Avant de transférer des données vers les États-Unis, nous avons réalisé une Évaluation
          d'Impact du Transfert: les données transférées sont limitées et n'incluent pas
          d'identifiants biométriques bruts; les CCT comprennent des clauses de suspension en cas
          de demandes d'autorités gouvernementales; les fournisseurs retenus adhèrent au Cadre de
          protection des données UE-États-Unis lorsqu'il est disponible.
        </p>
      </Section>

      <Section title="7. Conservation des données">
        <List items={[
          ["Métriques de santé", "conservées tant que le compte utilisateur est actif. La suppression suit la procédure décrite sur la page de suppression de compte (fitmesh.fit/delete-account), qui supprime définitivement les données de santé associées"],
          ["Journaux applicatifs et de synchronisation", "conservés 90 jours à des fins de diagnostic, puis supprimés automatiquement"],
          ["E-mails de contact (confidentialité/support)", "conservés 24 mois pour assurer la continuité du support, puis supprimés"],
          ["Sauvegardes de la base de données", "FitMesh ne crée ni ne conserve actuellement de sauvegardes distinctes de la base de données. Le fournisseur de la base de données peut conserver des copies techniques de récupération de la plateforme pendant un maximum de 7 jours. Les données éventuellement restantes dans ces copies après la suppression du compte ne sont pas utilisées par FitMesh pour le traitement normal et expirent avec le cycle de sauvegarde du fournisseur"],
          ["Données d'inscription bêta", "conservées jusqu'au lancement public, puis anonymisées ou supprimées"],
          ["Données pour la révocation de l'accès à Garmin (si vous aviez connecté Garmin directement à FitMesh)", `lorsque votre demande de suppression du compte est enregistrée (immédiatement depuis l'app ou le site web; après vérification de votre identité si vous la faites par e-mail), FitMesh cesse d'importer vos données Garmin et demande à Garmin de révoquer l'accès de FitMesh à ces données. Uniquement pour finaliser cette révocation, FitMesh conserve votre identifiant utilisateur Garmin et les jetons d'accès chiffrés, séparément de votre compte FitMesh, qui est ensuite supprimé: tant que le compte existe, votre identifiant utilisateur Garmin permet de relier à nouveau ces données au compte; une fois le compte supprimé, ce n'est plus possible. Si Garmin ne répond pas, FitMesh réessaie automatiquement pendant au maximum 7 jours à compter de l'enregistrement de votre demande de suppression. Ces données sont supprimées dès que la révocation réussit, ou dès qu'elle n'est plus nécessaire ou plus possible; dans tous les cas, elles sont supprimées dans un délai de 7 jours à compter de l'enregistrement de votre demande de suppression, même si la révocation n'a pas réussi. Base légale: ${BASE_GIURIDICA_REVOCA_GARMIN.fr}`],
          PRIVACY_POLAR.fr.s7,
        ]} />
      </Section>

      <Section title="8. Autorisations requises">
        <p>FitMesh Sync requiert les autorisations suivantes:</p>
        <List items={[
          ["Health Connect", "pour lire les données de santé depuis le système d'exploitation Android"],
          ["Samsung Health (optionnel)", "si vous possédez une Galaxy Watch, pour des données supplémentaires non exposées par Health Connect"],
          ["Huawei Health Service Kit (optionnel, Android uniquement)", "pour importer localement en lecture seule les pas (step.read), les séances (activityrecord.read), la fréquence cardiaque intrajournalière (heartrate.read) et le sommeil (sleep.read)"],
          ["Accès à Internet", "pour synchroniser les données avec le backend FitMesh Sync"],
          ["Synchronisation en arrière-plan", "pour envoyer des données périodiquement même lorsque l'application est fermée (best-effort : dépend du système d'exploitation)"],
          ["Notifications", "pour recevoir des rappels de synchronisation et des avis système"],
          ["Exemption d'optimisation de la batterie", "pour réduire le risque que le système d'exploitation bloque la synchronisation en arrière-plan"],
        ]} />
        <p>
          Toutes les autorisations sont demandées explicitement et vous pouvez les révoquer à
          tout moment depuis les paramètres de l'appareil ou de l'application.
        </p>
      </Section>

      <Section title="9. Sécurité des données">
        <List items={[
          ["Transport", "toutes les données transitent via HTTPS/TLS 1.2+ vers fitmesh.fit"],
          ["Persistance locale", "le cache local est vidé après livraison confirmée par le serveur"],
          ["Jetons d'authentification", "JWT Supabase stockés dans l'Android Keystore (flutter_secure_storage)"],
          ["Sécurité au niveau des lignes (RLS)", "chaque utilisateur ne peut lire et écrire que ses propres enregistrements (politiques RLS de Supabase sur toutes les tables exposées)"],
          ["Aucun traceur tiers dans l'application", "aucun SDK d'analyse, de publicité ou de profilage n'est intégré dans l'application"],
        ]} />
      </Section>

      <Section title="10. Vos droits">
        <p>Conformément au RGPD, vous disposez du droit de:</p>
        <List items={[
          ["Accès", "demander une copie de vos données stockées dans nos systèmes"],
          ["Rectification", "corriger des données inexactes ou incomplètes"],
          ["Effacement", "demander la suppression complète de votre compte et des données associées, avec un délai qui dépend du canal utilisé: voir la page de suppression de compte (fitmesh.fit/delete-account)"],
          ["Limitation", "demander la limitation du traitement dans des cas spécifiques"],
          ["Portabilité", "exporter toutes vos données vous-même, au format JSON structuré, depuis la page d'export disponible dans l'espace utilisateur (/app/export)"],
          ["Opposition", "vous opposer au traitement pour des raisons légitimes"],
          ["Retrait du consentement", "désactiver les autorisations d'accès aux données de santé à tout moment (le retrait ne remet pas en cause la licéité du traitement effectué avant celui-ci)"],
        ]} />
        <p><strong>{PRIVACY_POLAR.fr.s10Titolo}</strong>{" "}{PRIVACY_POLAR.fr.s10}</p>
        <p>
          Vous pouvez exercer vous-même les droits à la portabilité (export des données) et à
          l'effacement directement depuis l'espace utilisateur. Pour les autres droits, ou si vous
          le préférez, écrivez-nous à{" "}
          <a className="text-brand-aqua hover:text-brand-blue underline underline-offset-4" href="mailto:privacy@fitmesh.fit">
            privacy@fitmesh.fit
          </a>
          . Nous répondons dans un délai de 30 jours conformément à l'art. 12 du RGPD.
        </p>
      </Section>

      <Section title="11. Sous-traitants tiers">
        <p>FitMesh Sync fait appel aux sous-traitants suivants:</p>
        <List items={[
          ["Health Connect (Google LLC)", "source de données de santé Android, lues localement, non communiquées par nous à Google"],
          ["Samsung Health Data SDK (Samsung Electronics)", "source de données Galaxy Watch, lues localement"],
          ["Huawei Health Service Kit (Huawei Device Co., Ltd.)", "source de données Huawei Health sur Android (lecture seule : step.read, activityrecord.read, heartrate.read, sleep.read), lues localement sur l'appareil, non transmises à Huawei par nous"],
          ["Supabase Inc.", "PostgreSQL géré + Auth (Francfort, DE), DPA signé"],
          ["Vercel Inc.", "hébergement API serverless (États-Unis, edge global), DPA signé + CCT"],
          ["Resend, Inc.", "envoi d'e-mails transactionnels (États-Unis), DPA + CCT"],
          ["Google LLC (Firebase Cloud Messaging)", "transport des notifications push (États-Unis), DPA + CCT + DPF"],
          ["Google LLC (Firebase Crashlytics)", "diagnostic des plantages de l'application (États-Unis), DPA + CCT + DPF"],
          ["Google LLC (Google Sign-In, optionnel)", "authentification OAuth (États-Unis), DPA + CCT + DPF"],
          ["Google LLC (Google Play Billing)", "gestion des achats intégrés, soumis aux Conditions d'utilisation de Google Play"],
          ["Google Analytics 4 (site web uniquement, opt-in)", "statistiques d'utilisation du site, collectées uniquement après consentement explicite dans le bandeau des cookies ; le choix peut être modifié via « Paramètres des cookies »"],
          PRIVACY_POLAR.fr.s11,
        ]} />
        <p>
          Plus de détails sur les cookies du site web dans notre{" "}
          <a href="/fr/cookies" className="text-brand-aqua hover:text-brand-blue underline underline-offset-4">Politique de cookies</a>.
        </p>
      </Section>

      <Section title="12. Modifications">
        <p>
          Nous pouvons mettre à jour cette Politique de confidentialité de temps à autre. Pour les
          modifications importantes, nous vous en informerons par e-mail ou via un avis dans
          l'application avant la prochaine synchronisation. La date de dernière mise à jour est
          indiquée en haut de cette page.
        </p>
      </Section>

      <Section title="13. Mineurs">
        <p>
          FitMesh Sync n'est pas destiné aux utilisateurs de moins de 16 ans (seuil prévu à
          l'art. 8 du RGPD pour le consentement numérique en Italie). Nous ne collectons pas
          sciemment de données personnelles de mineurs de moins de 16 ans sans le consentement
          du titulaire de l'autorité parentale.
        </p>
      </Section>

      <Section title="14. Réclamations auprès de l'autorité de contrôle">
        <p>
          Si vous estimez que le traitement de vos données enfreint le RGPD, vous pouvez
          introduire une réclamation auprès de l'autorité nationale de protection des données
          compétente. Pour les résidents en Italie, il s'agit du Garante per la Protezione dei
          Dati Personali:{" "}
          <a className="text-brand-aqua hover:text-brand-blue underline underline-offset-4" href="https://www.garanteprivacy.it/" target="_blank" rel="noopener">
            garanteprivacy.it
          </a>
          . Si vous résidez dans un autre État membre de l'UE, vous pouvez vous adresser à votre
          autorité nationale compétente.
        </p>
      </Section>

      <Section title="15. Contact">
        <div className="rounded-[14px] border border-divider bg-bg-card/60 p-6">
          <ul className="space-y-1.5 text-sm">
            <li><span className="text-text-muted">Confidentialité:</span> <a className="text-brand-aqua hover:text-brand-blue" href="mailto:privacy@fitmesh.fit">privacy@fitmesh.fit</a></li>
            <li><span className="text-text-muted">Support:</span> <a className="text-brand-aqua hover:text-brand-blue" href="mailto:support@fitmesh.fit">support@fitmesh.fit</a></li>
            <li><span className="text-text-muted">Général:</span> <a className="text-brand-aqua hover:text-brand-blue" href="mailto:hello@fitmesh.fit">hello@fitmesh.fit</a></li>
            <li><span className="text-text-muted">Site web:</span> <a className="text-brand-aqua hover:text-brand-blue" href="https://www.fitmesh.fit">www.fitmesh.fit</a></li>
          </ul>
        </div>
      </Section>
    </>
  );
}
