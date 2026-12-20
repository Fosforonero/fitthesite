import type { Locale } from "@/lib/i18n";

export const PRICING_LOCALES = ["it", "en", "de", "ja", "es", "fr", "ko"] as const;
export type PricingLocale = (typeof PRICING_LOCALES)[number];

export function isPricingLocale(lc: string): lc is PricingLocale {
  return (PRICING_LOCALES as readonly string[]).includes(lc);
}

/** Risolve una locale del sito alla pagina `/pricing` indicizzabile senza redirect. */
export function resolvePricingLocale(lc: Locale): PricingLocale {
  return isPricingLocale(lc) ? lc : "en";
}

/** Label di navigazione per tutte e 15 le locale del sito. */
export const PRICING_NAV_LABEL: Record<Locale, string> = {
  it: "Prezzi",
  en: "Pricing",
  es: "Precios",
  de: "Preise",
  pt: "Preços",
  fr: "Tarifs",
  pl: "Cennik",
  tr: "Fiyatlandırma",
  nl: "Prijzen",
  ja: "料金",
  ko: "요금",
  sv: "Priser",
  da: "Priser",
  no: "Priser",
  fi: "Hinnoittelu",
};

export interface PricingFaq {
  q: string;
  a: string;
}

export interface PricingStep {
  step: string;
  title: string;
  body: string;
}

export interface PricingComparisonRow {
  label: string;
  trial: string;
  sub6m: string;
  lifetime: string;
}

export interface PricingPageCopy {
  metaTitle: string;
  metaDescription: string;
  breadcrumb: string;
  badge: string;
  h1: string;
  subtitle: string;
  intro: string;
  plansHeadingSr: string;
  androidBadge: string;
  androidStore: string;
  androidHeading: string;
  androidSub: string;
  androidRateLabel: string;
  androidRateValue: string;
  androidRateNote: string;
  androidFeatures: string[];
  androidSupportLink: string;
  iosBadge: string;
  iosStore: string;
  iosHeading: string;
  iosSub: string;
  iosRateLabel: string;
  iosRateValue: string;
  iosRateNote: string;
  iosFeatures: string[];
  iosSupportLink: string;
  taxNote: string;
  howItWorksHeading: string;
  howItWorksSub: string;
  howItWorksSteps: PricingStep[];
  comparisonHeading: string;
  comparisonHeaders: [string, string, string, string];
  comparisonRows: PricingComparisonRow[];
  includedHeading: string;
  noLockInTitle: string;
  noLockInBody: string;
  privacyTitle: string;
  privacyBody: string;
  faqsHeading: string;
  faqs: PricingFaq[];
  bottomCtaHeading: string;
  bottomCtaBody: string;
  bottomCtaSecondary: string;
  footerPrompt: string;
  footerSupport: string;
  footerFirstSync: string;
}

export const PRICING_PAGE_COPY: Record<PricingLocale, PricingPageCopy> = {
  it: {
    metaTitle: "Prezzi FitMesh: acquisto unico e abbonamento",
    metaDescription:
      "FitMesh: prova gratuita di 14 giorni, poi acquisto unico a vita su iPhone e Android. Su Android anche abbonamento semestrale. Prezzi negli store.",
    breadcrumb: "Prezzi",
    badge: "Trasparenza Commerciale",
    h1: "Prezzi di FitMesh",
    subtitle: "L'app si scarica gratis",
    intro:
      "Inizia con 14 giorni di prova Pro per sincronizzare i tuoi dati salute e fitness. Nessun addebito durante la prova. La prova riguarda solo l'app. Per continuare a sincronizzare scegli l'opzione più adatta al tuo telefono sullo store ufficiale.",
    plansHeadingSr: "Opzioni di acquisto per piattaforma",
    androidBadge: "Android",
    androidStore: "Google Play",
    androidHeading: "FitMesh Pro per Android",
    androidSub: "Acquisto unico a vita oppure abbonamento semestrale flessibile.",
    androidRateLabel: "Tariffe e Valuta",
    androidRateValue: "Prezzo indicato da Google Play",
    androidRateNote:
      "Visualizzato nell'app prima della conferma, nella valuta locale del tuo paese.",
    androidFeatures: [
      "14 giorni di prova Pro inclusi",
      "Scelta tra acquisto a vita o abbonamento semestrale",
      "Sincronizzazione tramite Connessione Salute (Health Connect)",
      "Disdici quando vuoi da Google Play.",
    ],
    androidSupportLink: "Consulta la guida di configurazione Health Connect →",
    iosBadge: "iPhone (iOS)",
    iosStore: "App Store",
    iosHeading: "FitMesh Pro per iPhone",
    iosSub: "Solo acquisto unico a vita. Nessun abbonamento ricorrente.",
    iosRateLabel: "Tariffe e Valuta",
    iosRateValue: "Prezzo indicato da Apple App Store",
    iosRateNote:
      "Visualizzato nell'app prima della conferma, nella valuta locale del tuo account Apple.",
    iosFeatures: [
      "14 giorni di prova Pro inclusi",
      "Sblocco a vita con acquisto una tantum (nessun rinnovo)",
      "Sincronizzazione tramite Apple Salute (HealthKit)",
      "Nessun abbonamento da gestire o disdire",
    ],
    iosSupportLink: "Inizia con la guida al primo sync →",
    taxNote:
      "Il prezzo finale, con le imposte applicabili, è quello mostrato dallo store.",
    howItWorksHeading: "Come funziona la prova di 14 giorni",
    howItWorksSub:
      "Tre passaggi chiari per provare FitMesh Sync con i tuoi dispositivi reali prima di scegliere.",
    howItWorksSteps: [
      {
        step: "01",
        title: "Scarica gratis",
        body: "Installa FitMesh Sync da Google Play o App Store e collega le fonti compatibili dal tuo telefono.",
      },
      {
        step: "02",
        title: "Prova Pro per 14 giorni",
        body: "Esplora la dashboard mobile multifonte senza alcun addebito durante il periodo di prova. La prova riguarda solo l'app.",
      },
      {
        step: "03",
        title: "Scegli sullo store",
        body: "Alla scadenza decidi se sbloccare l'acquisto unico a vita (Android e iPhone) o l'abbonamento semestrale (solo Android).",
      },
    ],
    comparisonHeading: "Confronto rapido tra le opzioni",
    comparisonHeaders: [
      "Caratteristica",
      "Prova 14 giorni",
      "Abbonamento 6 mesi",
      "Acquisto a vita",
    ],
    comparisonRows: [
      {
        label: "Fatturazione",
        trial: "Nessun addebito",
        sub6m: "Rinnovo semestrale via Google Play",
        lifetime: "Pagamento unico nello store",
      },
      {
        label: "Piattaforma",
        trial: "Android e iPhone",
        sub6m: "Solo Android",
        lifetime: "Android e iPhone",
      },
      {
        label: "Gestione e disdetta",
        trial: "La sincronizzazione si ferma al giorno 15",
        sub6m: "Disdici quando vuoi da Google Play",
        lifetime: "Nessun rinnovo da gestire",
      },
      {
        label: "Fonti dati supportate",
        trial: "Health Connect / Apple Salute + anelli Colmi via Bluetooth",
        sub6m: "Health Connect + anelli Colmi via Bluetooth",
        lifetime: "Health Connect / Apple Salute + anelli Colmi via Bluetooth",
      },
      {
        label: "Pubblicità e vendita dati",
        trial: "Nessuna",
        sub6m: "Nessuna",
        lifetime: "Nessuna",
      },
    ],
    includedHeading: "Cosa è incluso",
    noLockInTitle: "Nessun vincolo a fine prova",
    noLockInBody:
      "Al termine dei 14 giorni la sincronizzazione si ferma finché non scegli un'opzione, senza alcun addebito a sorpresa. I dati già sincronizzati restano nel tuo account. Anche a prova scaduta, dall'app puoi uscire dall'account o avviarne la cancellazione (Impostazioni > Cancella account, oppure dalla schermata di sblocco). La cancellazione non richiede un acquisto.",
    privacyTitle: "Applicazione mobile e privacy",
    privacyBody:
      "I dati sanitari risiedono nell'archivio salute locale del dispositivo (Connessione Salute o Apple Salute). L'app sincronizza con il tuo account FitMesh solo le metriche che hai scelto di collegare. Non vendiamo i tuoi dati sanitari e non inseriamo annunci pubblicitari o tracker commerciali.",
    faqsHeading: "Domande frequenti sui prezzi",
    faqs: [
      {
        q: "Posso provare FitMesh prima di pagare?",
        a: "Sì. Scaricare l'app è gratuito e include 14 giorni di prova Pro: per continuare a sincronizzare dopo la prova serve l'acquisto a vita (su Android puoi scegliere anche l'abbonamento semestrale). Nessun addebito durante la prova. La prova riguarda solo l'app.",
      },
      {
        q: "Cosa succede quando finiscono i 14 giorni di prova?",
        a: "Al termine della prova gratuita la sincronizzazione si ferma finché non scegli un'opzione. I dati già sincronizzati restano nel tuo account. Anche a prova scaduta, dall'app puoi uscire dall'account o avviarne la cancellazione (Impostazioni > Cancella account, oppure dalla schermata di sblocco). La cancellazione non richiede un acquisto.",
      },
      {
        q: "Quali opzioni di acquisto ci sono su iPhone?",
        a: "Su iPhone è disponibile esclusivamente l'acquisto unico a vita (Lifetime) tramite Apple App Store. Non esiste alcun abbonamento ricorrente per iPhone.",
      },
      {
        q: "Quali opzioni di acquisto ci sono su Android?",
        a: "Su Android puoi scegliere tra l'acquisto unico a vita (Lifetime) oppure l'abbonamento semestrale (6 mesi con rinnovo automatico), entrambi gestiti in modo sicuro tramite Google Play.",
      },
      {
        q: "Perché il prezzo esatto è quello mostrato dallo store?",
        a: "FitMesh distribuisce l'app a livello globale tramite Google Play e Apple App Store. I prezzi effettivi, le imposte locali e la conversione valutaria sono calcolati direttamente dallo store del tuo paese e visualizzati in totale trasparenza prima della conferma.",
      },
      {
        q: "Chi ha ricevuto lo stato Founder deve pagare?",
        a: "No. Agli account a cui è stato effettivamente assegnato il beneficio Founder durante la fase iniziale viene mantenuto l'accesso a vita a FitMesh Pro senza costi aggiuntivi. Il programma Founder è chiuso e non è offerto a nuovi utenti.",
      },
    ],
    bottomCtaHeading: "Pronto a provare FitMesh Pro?",
    bottomCtaBody:
      "Scarica l'app sul tuo telefono e testa la sincronizzazione con i tuoi wearable per 14 giorni senza addebiti durante la prova.",
    bottomCtaSecondary: "Scopri come funziona la prova di 14 giorni →",
    footerPrompt: "Hai altre domande sulla configurazione o sui pagamenti?",
    footerSupport: "Centro Supporto",
    footerFirstSync: "Guida Primo Sync",
  },

  en: {
    metaTitle: "FitMesh Pricing: One-Time Purchase and Subscription",
    metaDescription:
      "FitMesh: 14-day free trial, then a one-time lifetime purchase on iPhone and Android. Android also offers a 6-month subscription. See store prices.",
    breadcrumb: "Pricing",
    badge: "Transparent Pricing",
    h1: "FitMesh pricing",
    subtitle: "The app is free to download",
    intro:
      "Start with a 14-day Pro trial to sync your health and fitness data. You won't be charged during the trial. The trial covers the app only. To continue syncing after the trial, choose the option that fits your phone best on the official store.",
    plansHeadingSr: "Purchase options by platform",
    androidBadge: "Android",
    androidStore: "Google Play",
    androidHeading: "FitMesh Pro for Android",
    androidSub: "One-time lifetime purchase or flexible 6-month subscription.",
    androidRateLabel: "Rates and Currency",
    androidRateValue: "Price set by Google Play",
    androidRateNote:
      "Displayed in the app before confirmation, in your country's local currency.",
    androidFeatures: [
      "14-day Pro trial included",
      "Choice between lifetime unlock or 6-month subscription",
      "Sync via Health Connect",
      "Cancel anytime in Google Play.",
    ],
    androidSupportLink: "View the Health Connect setup guide →",
    iosBadge: "iPhone (iOS)",
    iosStore: "App Store",
    iosHeading: "FitMesh Pro for iPhone",
    iosSub: "One-time lifetime purchase only. No recurring subscription.",
    iosRateLabel: "Rates and Currency",
    iosRateValue: "Price set by Apple App Store",
    iosRateNote:
      "Displayed in the app before confirmation, in your Apple account local currency.",
    iosFeatures: [
      "14-day Pro trial included",
      "Lifetime unlock with single payment (no recurring fee)",
      "Synchronization with Apple Health (HealthKit)",
      "No subscription to manage or cancel",
    ],
    iosSupportLink: "Get started with the first sync guide →",
    taxNote:
      "The final price, with any applicable taxes, is the one shown by the store.",
    howItWorksHeading: "How the 14-day trial works",
    howItWorksSub:
      "Three clear steps to test FitMesh Sync with your real devices before deciding.",
    howItWorksSteps: [
      {
        step: "01",
        title: "Download free",
        body: "Install FitMesh Sync from Google Play or the App Store and connect compatible sources on your phone.",
      },
      {
        step: "02",
        title: "Try Pro for 14 days",
        body: "Explore the multi-source mobile dashboard with no charge during the trial period. The trial covers the app only.",
      },
      {
        step: "03",
        title: "Choose on your store",
        body: "When the trial ends, pick the one-time lifetime unlock (Android and iPhone) or the 6-month subscription (Android only).",
      },
    ],
    comparisonHeading: "Quick option comparison",
    comparisonHeaders: [
      "Feature",
      "14-day trial",
      "6-month subscription",
      "Lifetime purchase",
    ],
    comparisonRows: [
      {
        label: "Billing",
        trial: "No charge",
        sub6m: "Renews every 6 months via Google Play",
        lifetime: "Single payment in the store",
      },
      {
        label: "Platform",
        trial: "Android and iPhone",
        sub6m: "Android only",
        lifetime: "Android and iPhone",
      },
      {
        label: "Management & cancel",
        trial: "Syncing pauses on day 15",
        sub6m: "Cancel anytime in Google Play",
        lifetime: "No renewal to manage",
      },
      {
        label: "Supported sources",
        trial: "Health Connect / Apple Health + Colmi rings over Bluetooth",
        sub6m: "Health Connect + Colmi rings over Bluetooth",
        lifetime: "Health Connect / Apple Health + Colmi rings over Bluetooth",
      },
      {
        label: "Ads and data sales",
        trial: "None",
        sub6m: "None",
        lifetime: "None",
      },
    ],
    includedHeading: "What's included",
    noLockInTitle: "No lock-in after trial",
    noLockInBody:
      "When the 14 days end, syncing pauses until you choose an option, with no surprise charges. Data already synced stays in your account. Even after the trial ends, the app lets you sign out or start deleting your account. Deletion does not require a purchase.",
    privacyTitle: "Mobile application and privacy",
    privacyBody:
      "Health data resides in your device's local health storage (Health Connect or Apple Health). The app syncs to your FitMesh account only the metrics you choose to connect. We never sell your health metrics and include zero ads or commercial trackers.",
    faqsHeading: "Frequently Asked Questions",
    faqs: [
      {
        q: "Can I try FitMesh before purchasing?",
        a: "Yes. Downloading the app is free and includes a 14-day Pro trial: continuing to sync after the trial requires a lifetime purchase (on Android you can also choose the 6-month subscription). You won't be charged during the trial. The trial covers the app only.",
      },
      {
        q: "What happens when the 14-day trial ends?",
        a: "When the free trial ends, syncing pauses until you choose an option. Data already synced stays in your account. Even after the trial ends, the app lets you sign out or start deleting your account. Deletion does not require a purchase.",
      },
      {
        q: "What purchase options are available on iPhone?",
        a: "On iPhone, FitMesh Pro is available exclusively as a one-time lifetime purchase via Apple App Store. There is no recurring subscription on iOS.",
      },
      {
        q: "What purchase options are available on Android?",
        a: "On Android, you can choose between a one-time lifetime purchase or a 6-month auto-renewing subscription, both securely processed by Google Play.",
      },
      {
        q: "Why are exact prices determined by your local store?",
        a: "FitMesh is available globally through Google Play and Apple App Store. Local taxes, regional currency conversion, and applicable tier pricing are applied directly by your platform store in your country before purchase confirmation.",
      },
      {
        q: "Do accounts with Founder status need to pay?",
        a: "No. Accounts to which the Founder benefit was actually granted during the early phase retain their lifetime FitMesh Pro access at no extra charge. The Founder program is closed and is not available for new users.",
      },
    ],
    bottomCtaHeading: "Ready to try FitMesh Pro?",
    bottomCtaBody:
      "Download the app on your phone and test syncing with your wearables for 14 days with no charge during the trial.",
    bottomCtaSecondary: "See how the 14-day trial works →",
    footerPrompt: "Have more questions about setup or payments?",
    footerSupport: "Support Center",
    footerFirstSync: "First Sync Guide",
  },

  de: {
    metaTitle: "FitMesh Preise: Einmalkauf und Abo",
    metaDescription:
      "FitMesh: 14 Tage kostenlos testen, danach Einmalkauf auf iPhone und Android. Auf Android zusätzlich 6-Monats-Abo. Preise direkt im Store.",
    breadcrumb: "Preise",
    badge: "Transparente Preise",
    h1: "FitMesh Preise",
    subtitle: "Die App lässt sich kostenlos herunterladen",
    intro:
      "Starte mit einer 14-tägigen Pro-Testphase, um deine Gesundheits- und Fitnessdaten zu synchronisieren. Während der Testphase fällt keine Gebühr an. Die Testphase gilt nur für die App. Danach wählst du im offiziellen Store die passende Option für dein Smartphone.",
    plansHeadingSr: "Kaufoptionen nach Plattform",
    androidBadge: "Android",
    androidStore: "Google Play",
    androidHeading: "FitMesh Pro für Android",
    androidSub: "Lebenslanger Einmalkauf oder flexibles 6-Monats-Abo.",
    androidRateLabel: "Preise und Währung",
    androidRateValue: "Preis laut Google Play",
    androidRateNote:
      "Wird in der App vor der Bestätigung in der Landeswährung deines Kontos angezeigt.",
    androidFeatures: [
      "14 Tage Pro-Testphase inklusive",
      "Wahl zwischen Einmalkauf oder 6-Monats-Abo",
      "Synchronisation über Health Connect",
      "Jederzeit bei Google Play kündbar.",
    ],
    androidSupportLink: "Health Connect Einrichtungsanleitung ansehen (EN) →",
    iosBadge: "iPhone (iOS)",
    iosStore: "App Store",
    iosHeading: "FitMesh Pro für iPhone",
    iosSub: "Nur einmaliger Kauf auf Lebenszeit. Kein laufendes Abo.",
    iosRateLabel: "Preise und Währung",
    iosRateValue: "Preis laut Apple App Store",
    iosRateNote:
      "Wird in der App vor der Bestätigung in der Währung deines Apple-Kontos angezeigt.",
    iosFeatures: [
      "14 Tage Pro-Testphase inklusive",
      "Lebenslange Freischaltung per Einmalzahlung (keine Verlängerung)",
      "Synchronisation über Apple Health (HealthKit)",
      "Kein Abo zu verwalten oder zu kündigen",
    ],
    iosSupportLink: "Mit der Anleitung für den ersten Sync starten (EN) →",
    taxNote:
      "Der endgültige Preis inklusive anfallender Steuern entspricht der Anzeige im Store.",
    howItWorksHeading: "So funktioniert die 14-tägige Testphase",
    howItWorksSub:
      "Drei klare Schritte, um FitMesh Sync mit deinen eigenen Geräten in Ruhe zu prüfen.",
    howItWorksSteps: [
      {
        step: "01",
        title: "Kostenlos laden",
        body: "Installiere FitMesh Sync aus Google Play oder dem App Store und verbinde kompatible Datenquellen auf deinem Handy.",
      },
      {
        step: "02",
        title: "14 Tage Pro testen",
        body: "Nutze das mobile Dashboard ohne Belastung während der Testphase. Die Testphase gilt nur für die App.",
      },
      {
        step: "03",
        title: "Im Store wählen",
        body: "Nach Ablauf entscheidest du dich für den Einmalkauf (Android und iPhone) oder das 6-Monats-Abo (nur Android).",
      },
    ],
    comparisonHeading: "Optionen im schnellen Vergleich",
    comparisonHeaders: [
      "Merkmal",
      "14-Tage-Test",
      "6-Monats-Abo",
      "Einmalkauf",
    ],
    comparisonRows: [
      {
        label: "Abrechnung",
        trial: "Keine Abbuchung",
        sub6m: "Verlängert sich alle 6 Monate über Google Play",
        lifetime: "Einmalzahlung im Store",
      },
      {
        label: "Plattform",
        trial: "Android und iPhone",
        sub6m: "Nur Android",
        lifetime: "Android und iPhone",
      },
      {
        label: "Verwaltung & Kündigung",
        trial: "Sync pausiert ab Tag 15",
        sub6m: "Jederzeit bei Google Play kündbar",
        lifetime: "Keine Verlängerung nötig",
      },
      {
        label: "Unterstützte Quellen",
        trial: "Health Connect / Apple Health + Colmi-Ringe per Bluetooth",
        sub6m: "Health Connect + Colmi-Ringe per Bluetooth",
        lifetime: "Health Connect / Apple Health + Colmi-Ringe per Bluetooth",
      },
      {
        label: "Werbung & Datenverkauf",
        trial: "Keine",
        sub6m: "Keine",
        lifetime: "Keine",
      },
    ],
    includedHeading: "Das ist enthalten",
    noLockInTitle: "Keine Bindung nach der Testphase",
    noLockInBody:
      "Nach 14 Tagen pausiert die Synchronisation, bis du eine Option wählst. Es gibt keine überraschenden Abbuchungen. Bereits synchronisierte Daten bleiben in deinem Konto. Auch nach Ende der Testphase kannst du dich abmelden oder die Kontolöschung starten. Für die Löschung ist kein Kauf erforderlich.",
    privacyTitle: "Mobile App und Datenschutz",
    privacyBody:
      "Gesundheitsdaten liegen im lokalen Gesundheitsspeicher deines Geräts (Health Connect oder Apple Health). Die App synchronisiert nur die Messwerte mit deinem FitMesh-Konto, die du aktiv verknüpfst. Wir verkaufen keine Gesundheitsdaten und verzichten auf Werbung und kommerzielle Tracker.",
    faqsHeading: "Häufig gestellte Fragen zu den Preisen",
    faqs: [
      {
        q: "Kann ich FitMesh vor dem Kauf testen?",
        a: "Ja. Der Download ist kostenlos und enthält 14 Tage Pro-Testphase. Für die weitere Synchronisation ist danach der Einmalkauf nötig (auf Android wahlweise auch das 6-Monats-Abo). Während der Testphase wird nichts abgebucht. Die Testphase gilt nur für die App.",
      },
      {
        q: "Was passiert nach Ablauf der 14 Tage?",
        a: "Nach Ende der Testphase pausiert die Synchronisation, bis du eine Option wählst. Bereits synchronisierte Daten bleiben in deinem Konto. Du kannst dich weiterhin abmelden oder die Kontolöschung starten, ohne etwas kaufen zu müssen.",
      },
      {
        q: "Welche Kaufoptionen gibt es auf dem iPhone?",
        a: "Auf dem iPhone gibt es ausschließlich den Einmalkauf auf Lebenszeit über den Apple App Store. Es gibt kein laufendes Abo auf iOS.",
      },
      {
        q: "Welche Kaufoptionen gibt es auf Android?",
        a: "Auf Android wählst du zwischen dem Einmalkauf auf Lebenszeit und einem sich alle 6 Monate verlängernden Abo über Google Play.",
      },
      {
        q: "Warum gelten die Preise aus meinem Store?",
        a: "FitMesh wird weltweit über Google Play und den Apple App Store vertrieben. Steuern, Währungsumrechnung und regionale Preisstufen werden direkt vom Store vor dem Kauf angezeigt.",
      },
      {
        q: "Müssen Konten mit Founder-Status bezahlen?",
        a: "Nein. Konten, denen der Founder-Vorteil in der Startphase tatsächlich zugewiesen wurde, behalten ihren lebenslangen Zugang zu FitMesh Pro ohne Zusatzkosten. Das Founder-Programm ist geschlossen und steht für neue Konten nicht mehr offen.",
      },
    ],
    bottomCtaHeading: "Bereit, FitMesh Pro zu testen?",
    bottomCtaBody:
      "Lade die App auf dein Smartphone und teste die Synchronisation mit deinen Wearables 14 Tage lang ohne Abbuchung während der Testphase.",
    bottomCtaSecondary: "Details zur 14-Tage-Testphase ansehen →",
    footerPrompt: "Noch Fragen zur Einrichtung oder Zahlung?",
    footerSupport: "Support-Center",
    footerFirstSync: "Erster-Sync-Anleitung (EN)",
  },

  ja: {
    metaTitle: "FitMeshの料金: 買い切りとサブスクリプション",
    metaDescription:
      "FitMeshは14日間無料でProをお試し可能。終了後はiPhoneとAndroidで買い切り、Androidでは6か月プランも選べます。価格は各ストアに表示されます。",
    breadcrumb: "料金",
    badge: "透明な料金体系",
    h1: "FitMeshの料金",
    subtitle: "アプリは無料でダウンロードできます",
    intro:
      "14日間のProトライアルで、健康・フィットネスデータの同期をお試しいただけます。試用期間中の課金はありません。試用はアプリのみが対象です。期間終了後に同期を続けるには、公式ストアでお使いの端末に合ったプランをお選びください。",
    plansHeadingSr: "プラットフォーム別の購入オプション",
    androidBadge: "Android",
    androidStore: "Google Play",
    androidHeading: "Android向け FitMesh Pro",
    androidSub: "買い切りのライフタイム版、または柔軟な6か月定期購入。",
    androidRateLabel: "料金と通貨",
    androidRateValue: "Google Playに表示される価格",
    androidRateNote:
      "確認前にアプリ内で、お住まいの国の現地通貨で表示されます。",
    androidFeatures: [
      "14日間のProトライアル付き",
      "買い切りまたは6か月定期購入から選択",
      "ヘルスコネクト経由で同期",
      "Google Playからいつでも解約できます。",
    ],
    androidSupportLink: "ヘルスコネクト設定ガイドを見る (EN) →",
    iosBadge: "iPhone (iOS)",
    iosStore: "App Store",
    iosHeading: "iPhone向け FitMesh Pro",
    iosSub: "買い切りのライフタイム版のみ。継続課金はありません。",
    iosRateLabel: "料金と通貨",
    iosRateValue: "Apple App Storeに表示される価格",
    iosRateNote:
      "確認前にアプリ内で、Appleアカウントの通貨で表示されます。",
    iosFeatures: [
      "14日間のProトライアル付き",
      "1回払いのライフタイム解除（自動更新なし）",
      "Appleヘルスケア（HealthKit）と同期",
      "解約や管理が必要なサブスクなし",
    ],
    iosSupportLink: "初回同期ガイドから始める (EN) →",
    taxNote:
      "適用される税金を含む最終価格は、各ストアに表示される金額です。",
    howItWorksHeading: "14日間トライアルの流れ",
    howItWorksSub:
      "購入を決める前に、お使いのデバイスで同期を試せる3ステップです。",
    howItWorksSteps: [
      {
        step: "01",
        title: "無料でダウンロード",
        body: "Google PlayまたはApp StoreからFitMesh Syncをインストールし、対応するデータソースを接続します。",
      },
      {
        step: "02",
        title: "14日間Proを体験",
        body: "試用期間中の課金なしで、複数ソース対応のモバイルダッシュボードをお試しいただけます。試用対象はアプリのみです。",
      },
      {
        step: "03",
        title: "ストアでプラン選択",
        body: "終了後は、買い切り（Android・iPhone）または6か月定期購入（Androidのみ）からお選びください。",
      },
    ],
    comparisonHeading: "プランの比較",
    comparisonHeaders: [
      "項目",
      "14日間トライアル",
      "6か月定期購入",
      "買い切り",
    ],
    comparisonRows: [
      {
        label: "課金方法",
        trial: "課金なし",
        sub6m: "Google Play経由で6か月ごとに自動更新",
        lifetime: "ストアで1回払い",
      },
      {
        label: "対応OS",
        trial: "Android・iPhone",
        sub6m: "Androidのみ",
        lifetime: "Android・iPhone",
      },
      {
        label: "管理と解約",
        trial: "15日目に同期を一時停止",
        sub6m: "Google Playからいつでも解約可能",
        lifetime: "更新手続きは不要",
      },
      {
        label: "対応データソース",
        trial: "ヘルスコネクト / Appleヘルスケア + Colmiリング（Bluetooth）",
        sub6m: "ヘルスコネクト + Colmiリング（Bluetooth）",
        lifetime: "ヘルスコネクト / Appleヘルスケア + Colmiリング（Bluetooth）",
      },
      {
        label: "広告・データ販売",
        trial: "なし",
        sub6m: "なし",
        lifetime: "なし",
      },
    ],
    includedHeading: "含まれる内容",
    noLockInTitle: "試用終了後の縛りなし",
    noLockInBody:
      "14日間の終了後は、プランを選択するまで同期が一時停止されます。予期しない課金はありません。同期済みのデータはアカウントに保持されます。試用終了後もアプリからログアウトやアカウント削除の手続きを開始でき、削除に購入は不要です。",
    privacyTitle: "モバイルアプリとプライバシー",
    privacyBody:
      "健康データは端末のローカル健康ストレージ（ヘルスコネクトまたはAppleヘルスケア）に保存されます。FitMeshアカウントと同期するのは、ご自身で接続を選んだ指標だけです。健康データの販売や広告、商用トラッカーは一切ありません。",
    faqsHeading: "料金に関するよくある質問",
    faqs: [
      {
        q: "購入前にFitMeshを試せますか？",
        a: "はい。ダウンロードは無料で、14日間のProトライアルが付いています。終了後に同期を続けるには買い切り（Androidでは6か月定期購入も選択可）が必要です。試用期間中の課金はありません。試用はアプリのみが対象です。",
      },
      {
        q: "14日間のトライアルが終わるとどうなりますか？",
        a: "プランを選ぶまで同期が一時停止されます。同期済みのデータはアカウントに残り、購入しなくてもアプリからログアウトやアカウント削除を開始できます。",
      },
      {
        q: "iPhoneではどの購入方法がありますか？",
        a: "iPhoneではApple App Storeを通じた買い切り（ライフタイム）のみです。iOS向けの継続サブスクリプションはありません。",
      },
      {
        q: "Androidではどの購入方法がありますか？",
        a: "AndroidではGoogle Play経由で、買い切り（ライフタイム）または6か月ごとの自動更新サブスクリプションを選べます。",
      },
      {
        q: "正確な価格がストア表示になるのはなぜですか？",
        a: "FitMeshはGoogle PlayとApple App Storeで世界中に配信しているため、税金や通貨換算、地域別の価格帯は各ストアが確認前に直接表示します。",
      },
      {
        q: "Founderステータスを持つアカウントは支払いが必要ですか？",
        a: "いいえ。初期フェーズで実際にFounder特典が付与されたアカウントは、追加料金なしでFitMesh Proを永久に利用できます。Founderプログラムは終了しており、新規受付は行っていません。",
      },
    ],
    bottomCtaHeading: "FitMesh Proを試してみませんか？",
    bottomCtaBody:
      "アプリをダウンロードし、試用期間中の課金なしで14日間ウェアラブル同期をお試しください。",
    bottomCtaSecondary: "14日間トライアルの仕組みを見る →",
    footerPrompt: "設定や支払いについてご不明点がありますか？",
    footerSupport: "サポートセンター",
    footerFirstSync: "初回同期ガイド (EN)",
  },

  es: {
    metaTitle: "Precios de FitMesh: compra única y suscripción",
    metaDescription:
      "FitMesh: prueba gratis de 14 días, luego compra única de por vida en iPhone y Android. En Android también suscripción de 6 meses. Precios en tienda.",
    breadcrumb: "Precios",
    badge: "Transparencia Comercial",
    h1: "Precios de FitMesh",
    subtitle: "La app se descarga gratis",
    intro:
      "Empieza con una prueba Pro de 14 días para sincronizar tus datos de salud y fitness. Sin cobros durante la prueba. La prueba solo cubre la app. Para seguir sincronizando después, elige la opción que mejor se adapte a tu móvil en la tienda oficial.",
    plansHeadingSr: "Opciones de compra por plataforma",
    androidBadge: "Android",
    androidStore: "Google Play",
    androidHeading: "FitMesh Pro para Android",
    androidSub: "Compra única de por vida o suscripción semestral flexible.",
    androidRateLabel: "Tarifas y moneda",
    androidRateValue: "Precio indicado por Google Play",
    androidRateNote:
      "Se muestra en la app antes de confirmar, en la moneda local de tu país.",
    androidFeatures: [
      "14 días de prueba Pro incluidos",
      "Elige entre compra de por vida o suscripción de 6 meses",
      "Sincronización mediante Health Connect",
      "Cancela cuando quieras desde Google Play.",
    ],
    androidSupportLink: "Ver la guía de configuración de Health Connect (EN) →",
    iosBadge: "iPhone (iOS)",
    iosStore: "App Store",
    iosHeading: "FitMesh Pro para iPhone",
    iosSub: "Solo compra única de por vida. Sin suscripción recurrente.",
    iosRateLabel: "Tarifas y moneda",
    iosRateValue: "Precio indicado por Apple App Store",
    iosRateNote:
      "Se muestra en la app antes de confirmar, en la moneda de tu cuenta Apple.",
    iosFeatures: [
      "14 días de prueba Pro incluidos",
      "Desbloqueo de por vida con pago único (sin renovaciones)",
      "Sincronización mediante Apple Salud (HealthKit)",
      "Sin suscripciones que gestionar o cancelar",
    ],
    iosSupportLink: "Empezar con la guía del primer sync (EN) →",
    taxNote:
      "El precio final, con los impuestos aplicables, es el mostrado por la tienda.",
    howItWorksHeading: "Cómo funciona la prueba de 14 días",
    howItWorksSub:
      "Tres pasos claros para probar FitMesh Sync con tus dispositivos reales antes de decidir.",
    howItWorksSteps: [
      {
        step: "01",
        title: "Descarga gratis",
        body: "Instala FitMesh Sync desde Google Play o App Store y conecta las fuentes compatibles de tu teléfono.",
      },
      {
        step: "02",
        title: "Prueba Pro 14 días",
        body: "Explora el panel móvil multifuente sin cobros durante la prueba. La prueba solo cubre la app.",
      },
      {
        step: "03",
        title: "Elige en la tienda",
        body: "Al terminar, decide entre compra única de por vida (Android e iPhone) o suscripción de 6 meses (solo Android).",
      },
    ],
    comparisonHeading: "Comparación rápida de opciones",
    comparisonHeaders: [
      "Característica",
      "Prueba 14 días",
      "Suscripción 6 meses",
      "Compra de por vida",
    ],
    comparisonRows: [
      {
        label: "Facturación",
        trial: "Sin cargo",
        sub6m: "Renovación cada 6 meses en Google Play",
        lifetime: "Pago único en la tienda",
      },
      {
        label: "Plataforma",
        trial: "Android e iPhone",
        sub6m: "Solo Android",
        lifetime: "Android e iPhone",
      },
      {
        label: "Gestión y cancelación",
        trial: "La sincronización se pausa el día 15",
        sub6m: "Cancela cuando quieras en Google Play",
        lifetime: "Sin renovaciones que gestionar",
      },
      {
        label: "Fuentes compatibles",
        trial: "Health Connect / Apple Salud + anillos Colmi vía Bluetooth",
        sub6m: "Health Connect + anillos Colmi vía Bluetooth",
        lifetime: "Health Connect / Apple Salud + anillos Colmi vía Bluetooth",
      },
      {
        label: "Anuncios y venta de datos",
        trial: "Ninguno",
        sub6m: "Ninguno",
        lifetime: "Ninguno",
      },
    ],
    includedHeading: "Qué incluye",
    noLockInTitle: "Sin compromiso tras la prueba",
    noLockInBody:
      "Al terminar los 14 días la sincronización se pausa hasta que elijas una opción, sin cargos sorpresa. Los datos ya sincronizados permanecen en tu cuenta. Incluso tras caducar la prueba puedes cerrar sesión o iniciar la eliminación de tu cuenta desde la app sin necesidad de comprar.",
    privacyTitle: "Aplicación móvil y privacidad",
    privacyBody:
      "Los datos de salud residen en el almacenamiento local del dispositivo (Health Connect o Apple Salud). La app sincroniza con tu cuenta FitMesh solo las métricas que decidas conectar. No vendemos tus datos de salud ni incluimos anuncios ni rastreadores comerciales.",
    faqsHeading: "Preguntas frecuentes sobre precios",
    faqs: [
      {
        q: "¿Puedo probar FitMesh antes de pagar?",
        a: "Sí. Descargar la app es gratis e incluye 14 días de prueba Pro: para seguir sincronizando después se requiere la compra de por vida (en Android también puedes elegir la suscripción de 6 meses). No hay cobros durante la prueba. La prueba solo cubre la app.",
      },
      {
        q: "¿Qué ocurre al terminar los 14 días de prueba?",
        a: "La sincronización se pausa hasta que elijas una opción. Los datos ya sincronizados siguen en tu cuenta y puedes cerrar sesión o iniciar la eliminación de tu cuenta sin necesidad de compra.",
      },
      {
        q: "¿Qué opciones de compra hay en iPhone?",
        a: "En iPhone solo está disponible la compra única de por vida (Lifetime) mediante Apple App Store. No hay suscripción recurrente en iOS.",
      },
      {
        q: "¿Qué opciones de compra hay en Android?",
        a: "En Android puedes elegir entre compra única de por vida o suscripción de 6 meses con renovación automática, ambas gestionadas por Google Play.",
      },
      {
        q: "¿Por qué el precio exacto es el de la tienda?",
        a: "FitMesh se distribuye mediante Google Play y Apple App Store. Los impuestos locales, la conversión de divisa y los precios finales los calcula la tienda antes de confirmar.",
      },
      {
        q: "¿Las cuentas con estado Founder tienen que pagar?",
        a: "No. Las cuentas a las que se concedió efectivamente el beneficio Founder en la fase inicial conservan el acceso de por vida a FitMesh Pro sin coste adicional. El programa Founder está cerrado para nuevos usuarios.",
      },
    ],
    bottomCtaHeading: "¿Listo para probar FitMesh Pro?",
    bottomCtaBody:
      "Descarga la app y prueba la sincronización con tus dispositivos durante 14 días sin cobros durante la prueba.",
    bottomCtaSecondary: "Ver cómo funciona la prueba de 14 días →",
    footerPrompt: "¿Más preguntas sobre configuración o pagos?",
    footerSupport: "Centro de soporte",
    footerFirstSync: "Guía del primer sync (EN)",
  },

  fr: {
    metaTitle: "Tarifs FitMesh : achat unique et abonnement",
    metaDescription:
      "FitMesh : essai gratuit de 14 jours, puis achat unique à vie sur iPhone et Android. Sur Android, abonnement de 6 mois aussi disponible.",
    breadcrumb: "Tarifs",
    badge: "Transparence Tarifaire",
    h1: "Tarifs de FitMesh",
    subtitle: "L'application se télécharge gratuitement",
    intro:
      "Commencez par un essai Pro de 14 jours pour synchroniser vos données de santé et de fitness. Aucun débit pendant l'essai. L'essai couvre uniquement l'application. Pour continuer ensuite, choisissez l'option adaptée à votre téléphone sur le store officiel.",
    plansHeadingSr: "Options d'achat par plateforme",
    androidBadge: "Android",
    androidStore: "Google Play",
    androidHeading: "FitMesh Pro pour Android",
    androidSub: "Achat unique à vie ou abonnement semestriel flexible.",
    androidRateLabel: "Tarifs et devise",
    androidRateValue: "Prix indiqué par Google Play",
    androidRateNote:
      "Affiché dans l'application avant confirmation, dans la devise locale de votre pays.",
    androidFeatures: [
      "14 jours d'essai Pro inclus",
      "Choix entre achat à vie ou abonnement de 6 mois",
      "Synchronisation via Health Connect",
      "Résiliez à tout moment depuis Google Play.",
    ],
    androidSupportLink: "Consulter le guide Health Connect (EN) →",
    iosBadge: "iPhone (iOS)",
    iosStore: "App Store",
    iosHeading: "FitMesh Pro pour iPhone",
    iosSub: "Achat unique à vie uniquement. Aucun abonnement récurrent.",
    iosRateLabel: "Tarifs et devise",
    iosRateValue: "Prix indiqué par l'Apple App Store",
    iosRateNote:
      "Affiché dans l'application avant confirmation, dans la devise de votre compte Apple.",
    iosFeatures: [
      "14 jours d'essai Pro inclus",
      "Déblocage à vie en un seul paiement (sans renouvellement)",
      "Synchronisation via Apple Santé (HealthKit)",
      "Aucun abonnement à gérer ni à résilier",
    ],
    iosSupportLink: "Démarrer avec le guide de première synchro (EN) →",
    taxNote:
      "Le prix final, taxes comprises, est celui affiché par le store.",
    howItWorksHeading: "Comment fonctionne l'essai de 14 jours",
    howItWorksSub:
      "Trois étapes simples pour tester FitMesh Sync avec vos appareils avant de décider.",
    howItWorksSteps: [
      {
        step: "01",
        title: "Télécharger gratuitement",
        body: "Installez FitMesh Sync depuis Google Play ou l'App Store et connectez vos sources compatibles.",
      },
      {
        step: "02",
        title: "Essayer Pro 14 jours",
        body: "Découvrez le tableau de bord mobile multi-sources sans débit pendant l'essai. L'essai couvre uniquement l'application.",
      },
      {
        step: "03",
        title: "Choisir sur le store",
        body: "À l'issue de l'essai, optez pour l'achat unique à vie (Android et iPhone) ou l'abonnement de 6 mois (Android uniquement).",
      },
    ],
    comparisonHeading: "Comparaison rapide des options",
    comparisonHeaders: [
      "Caractéristique",
      "Essai 14 jours",
      "Abonnement 6 mois",
      "Achat à vie",
    ],
    comparisonRows: [
      {
        label: "Facturation",
        trial: "Aucun débit",
        sub6m: "Renouvellement tous les 6 mois via Google Play",
        lifetime: "Paiement unique sur le store",
      },
      {
        label: "Plateforme",
        trial: "Android et iPhone",
        sub6m: "Android uniquement",
        lifetime: "Android et iPhone",
      },
      {
        label: "Gestion et résiliation",
        trial: "La synchronisation se met en pause au jour 15",
        sub6m: "Résiliez à tout moment dans Google Play",
        lifetime: "Aucun renouvellement à gérer",
      },
      {
        label: "Sources prises en charge",
        trial: "Health Connect / Apple Santé + bagues Colmi en Bluetooth",
        sub6m: "Health Connect + bagues Colmi en Bluetooth",
        lifetime: "Health Connect / Apple Santé + bagues Colmi en Bluetooth",
      },
      {
        label: "Publicités et vente de données",
        trial: "Aucune",
        sub6m: "Aucune",
        lifetime: "Aucune",
      },
    ],
    includedHeading: "Ce qui est inclus",
    noLockInTitle: "Aucun engagement après l'essai",
    noLockInBody:
      "Au bout de 14 jours, la synchronisation s'arrête jusqu'à votre choix, sans prélèvement surprise. Les données déjà synchronisées restent dans votre compte. Même après l'essai, vous pouvez vous déconnecter ou demander la suppression de votre compte depuis l'app sans achat requis.",
    privacyTitle: "Application mobile et confidentialité",
    privacyBody:
      "Les données de santé résident dans le stockage local de votre appareil (Health Connect ou Apple Santé). L'application synchronise vers votre compte FitMesh uniquement les métriques choisies. Nous ne vendons pas vos données de santé et n'affichons aucune publicité ni traceur commercial.",
    faqsHeading: "Questions fréquentes sur les tarifs",
    faqs: [
      {
        q: "Puis-je essayer FitMesh avant de payer ?",
        a: "Oui. Le téléchargement est gratuit avec 14 jours d'essai Pro : pour continuer ensuite, il faut l'achat à vie (sur Android, l'abonnement de 6 mois est aussi disponible). Aucun débit pendant l'essai. L'essai couvre uniquement l'application.",
      },
      {
        q: "Que se passe-t-il à la fin des 14 jours d'essai ?",
        a: "La synchronisation se met en pause jusqu'à ce que vous choisissiez une option. Vos données déjà synchronisées restent dans votre compte et vous pouvez vous déconnecter ou lancer la suppression du compte sans acheter.",
      },
      {
        q: "Quelles options d'achat existent sur iPhone ?",
        a: "Sur iPhone, seul l'achat unique à vie (Lifetime) via l'Apple App Store est proposé. Il n'existe aucun abonnement récurrent sur iOS.",
      },
      {
        q: "Quelles options d'achat existent sur Android ?",
        a: "Sur Android, vous choisissez entre l'achat unique à vie et l'abonnement de 6 mois renouvelable automatiquement, gérés par Google Play.",
      },
      {
        q: "Pourquoi le prix exact est-il celui affiché par le store ?",
        a: "FitMesh est distribué via Google Play et l'Apple App Store. Les taxes locales, la conversion de devise et le montant final sont calculés directement par le store avant confirmation.",
      },
      {
        q: "Les comptes disposant du statut Founder doivent-ils payer ?",
        a: "Non. Les comptes auxquels l'avantage Founder a effectivement été attribué au lancement conservent leur accès à vie à FitMesh Pro sans frais supplémentaires. Le programme Founder est fermé aux nouveaux utilisateurs.",
      },
    ],
    bottomCtaHeading: "Prêt à essayer FitMesh Pro ?",
    bottomCtaBody:
      "Téléchargez l'application et testez la synchronisation avec vos appareils pendant 14 jours sans débit pendant l'essai.",
    bottomCtaSecondary: "Voir le détail de l'essai de 14 jours →",
    footerPrompt: "D'autres questions sur la configuration ou les paiements ?",
    footerSupport: "Centre d'aide",
    footerFirstSync: "Guide première synchro (EN)",
  },

  ko: {
    metaTitle: "FitMesh 요금: 평생 구매 및 구독 안내",
    metaDescription:
      "FitMesh는 14일 무료 Pro 체험 후 iPhone과 Android에서 평생 구매가 가능합니다. Android에서는 6개월 구독도 선택할 수 있습니다.",
    breadcrumb: "요금",
    badge: "투명한 요금 정책",
    h1: "FitMesh 요금",
    subtitle: "앱은 무료로 다운로드할 수 있습니다",
    intro:
      "14일 Pro 체험으로 건강 및 피트니스 데이터 동기화를 시작하세요. 체험 기간 중에는 요금이 청구되지 않습니다. 체험은 앱에만 적용됩니다. 이후 동기화를 계속하려면 공식 스토어에서 기기에 맞는 옵션을 선택하세요.",
    plansHeadingSr: "플랫폼별 구매 옵션",
    androidBadge: "Android",
    androidStore: "Google Play",
    androidHeading: "Android용 FitMesh Pro",
    androidSub: "평생 1회 구매 또는 유연한 6개월 구독.",
    androidRateLabel: "요금 및 통화",
    androidRateValue: "Google Play 표시 가격",
    androidRateNote:
      "결제 확인 전 앱 내에서 거주 국가의 현지 통화로 표시됩니다.",
    androidFeatures: [
      "14일 Pro 체험 포함",
      "평생 구매 또는 6개월 구독 중 선택",
      "헬스 커넥트(Health Connect)로 동기화",
      "Google Play에서 언제든 해지할 수 있습니다.",
    ],
    androidSupportLink: "헬스 커넥트 설정 가이드 보기 (EN) →",
    iosBadge: "iPhone (iOS)",
    iosStore: "App Store",
    iosHeading: "iPhone용 FitMesh Pro",
    iosSub: "평생 1회 구매 전용. 정기 구독 없음.",
    iosRateLabel: "요금 및 통화",
    iosRateValue: "Apple App Store 표시 가격",
    iosRateNote:
      "결제 확인 전 앱 내에서 Apple 계정 통화로 표시됩니다.",
    iosFeatures: [
      "14일 Pro 체험 포함",
      "1회 결제로 평생 이용(자동 갱신 없음)",
      "Apple 건강(HealthKit) 동기화",
      "관리하거나 해지할 정기 구독 없음",
    ],
    iosSupportLink: "첫 동기화 가이드로 시작하기 (EN) →",
    taxNote:
      "적용되는 세금을 포함한 최종 가격은 스토어에 표시되는 금액입니다.",
    howItWorksHeading: "14일 체험 진행 방식",
    howItWorksSub:
      "결정하기 전에 실제 기기로 동기화를 확인하는 3단계입니다.",
    howItWorksSteps: [
      {
        step: "01",
        title: "무료 다운로드",
        body: "Google Play 또는 App Store에서 FitMesh Sync를 설치하고 호환되는 데이터 소스를 연결하세요.",
      },
      {
        step: "02",
        title: "14일 Pro 체험",
        body: "체험 기간 중 결제 없이 멀티 소스 모바일 대시보드를 확인하세요. 체험은 앱에만 적용됩니다.",
      },
      {
        step: "03",
        title: "스토어에서 선택",
        body: "체험이 끝나면 평생 구매(Android 및 iPhone) 또는 6개월 구독(Android 전용) 중 선택하세요.",
      },
    ],
    comparisonHeading: "옵션 한눈에 비교",
    comparisonHeaders: [
      "항목",
      "14일 체험",
      "6개월 구독",
      "평생 구매",
    ],
    comparisonRows: [
      {
        label: "결제 방식",
        trial: "청구 없음",
        sub6m: "Google Play에서 6개월마다 자동 갱신",
        lifetime: "스토어 1회 결제",
      },
      {
        label: "플랫폼",
        trial: "Android 및 iPhone",
        sub6m: "Android 전용",
        lifetime: "Android 및 iPhone",
      },
      {
        label: "관리 및 해지",
        trial: "15일째에 동기화 일시 중지",
        sub6m: "Google Play에서 언제든 해지 가능",
        lifetime: "갱신 관리 불필요",
      },
      {
        label: "지원 데이터 소스",
        trial: "헬스 커넥트 / Apple 건강 + Colmi 링(Bluetooth)",
        sub6m: "헬스 커넥트 + Colmi 링(Bluetooth)",
        lifetime: "헬스 커넥트 / Apple 건강 + Colmi 링(Bluetooth)",
      },
      {
        label: "광고 및 데이터 판매",
        trial: "없음",
        sub6m: "없음",
        lifetime: "없음",
      },
    ],
    includedHeading: "포함 사항",
    noLockInTitle: "체험 종료 후 자동 결제 없음",
    noLockInBody:
      "14일이 지나면 옵션을 선택하기 전까지 동기화가 일시 중지되며, 예상치 못한 청구가 없습니다. 이미 동기화된 데이터는 계정에 유지됩니다. 체험이 만료된 뒤에도 구매 없이 앱에서 로그아웃하거나 계정 삭제를 시작할 수 있습니다.",
    privacyTitle: "모바일 앱과 개인정보 보호",
    privacyBody:
      "건강 데이터는 기기의 로컬 건강 저장소(헬스 커넥트 또는 Apple 건강)에 보관됩니다. 앱은 직접 연결을 선택한 지표만 FitMesh 계정과 동기화합니다. 건강 데이터를 판매하지 않으며 광고나 상업용 추적기를 포함하지 않습니다.",
    faqsHeading: "요금 자주 묻는 질문",
    faqs: [
      {
        q: "결제하기 전에 FitMesh를 체험할 수 있나요?",
        a: "네. 앱 다운로드는 무료이며 14일 Pro 체험이 포함됩니다. 이후 동기화를 계속하려면 평생 구매(Android에서는 6개월 구독도 선택 가능)가 필요합니다. 체험 기간 중에는 요금이 청구되지 않으며, 체험은 앱에만 적용됩니다.",
      },
      {
        q: "14일 체험이 끝나면 어떻게 되나요?",
        a: "옵션을 선택할 때까지 동기화가 일시 중지됩니다. 이미 동기화된 데이터는 계정에 남으며 구매 없이도 앱에서 로그아웃하거나 계정 삭제를 시작할 수 있습니다.",
      },
      {
        q: "iPhone에서는 어떤 구매 옵션이 있나요?",
        a: "iPhone에서는 Apple App Store를 통한 평생 1회 구매만 제공됩니다. iOS에는 정기 구독이 없습니다.",
      },
      {
        q: "Android에서는 어떤 구매 옵션이 있나요?",
        a: "Android에서는 Google Play를 통해 평생 1회 구매 또는 6개월 자동 갱신 구독 중 선택할 수 있습니다.",
      },
      {
        q: "정확한 가격이 스토어 기준으로 표시되는 이유는 무엇인가요?",
        a: "FitMesh는 Google Play와 Apple App Store를 통해 전 세계에 배포되므로 현지 세금과 환율, 최종 가격은 구매 확인 전 스토어가 직접 표시합니다.",
      },
      {
        q: "Founder 상태 계정도 결제해야 하나요?",
        a: "아니요. 초기 단계에서 실제로 Founder 혜택을 부여받은 계정은 추가 비용 없이 FitMesh Pro 평생 이용 권한이 유지됩니다. Founder 프로그램은 종료되어 신규 사용자에게 제공되지 않습니다.",
      },
    ],
    bottomCtaHeading: "FitMesh Pro를 체험해 보세요",
    bottomCtaBody:
      "앱을 다운로드하고 체험 기간 중 청구 없이 14일간 웨어러블 동기화를 확인해 보세요.",
    bottomCtaSecondary: "14일 체험 안내 자세히 보기 →",
    footerPrompt: "설정이나 결제에 대해 더 궁금한 점이 있나요?",
    footerSupport: "지원 센터",
    footerFirstSync: "첫 동기화 가이드 (EN)",
  },
};
