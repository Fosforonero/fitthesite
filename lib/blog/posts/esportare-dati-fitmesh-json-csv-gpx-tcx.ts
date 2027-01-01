/**
 * Esportare i dati da FitMesh (piano traffico 31/12/2026, pagina 8).
 * Fonte: features/settings (data_export_service, workout_export), app 3.13.1+202.
 * Nessuna frase sull'esportazione dopo la prova: la vieta docs/blog-style-guide.md.
 */
import type { BlogPost } from "../types";

export const post: BlogPost = {
  slug: "esportare-dati-fitmesh-json-csv-gpx-tcx",
  category: "guides",
  publishedAt: "2026-12-31",
  updatedAt: "2026-12-31",
  ldType: "BlogPosting",
  readMinutes: 4,
  hero: {
    kicker: { it: "Guida", en: "Guide" },
    title: {
      it: "Esportare i dati salute in JSON, CSV, GPX e TCX",
      en: "How to export health data to JSON, CSV, GPX and TCX",
    },
    subtitle: {
      it: "Come salvare in un file le letture e gli allenamenti presenti in FitMesh Sync, quale formato scegliere e cosa non è incluso.",
      en: "How to save the readings and workouts in FitMesh Sync to a file, which format to pick and what isn't included.",
    },
  },
  seoTitle: {
    it: "Esportare dati salute: JSON, CSV, GPX, TCX",
    en: "Export Health Data to JSON, CSV, GPX, TCX",
  },
  metaDescription: {
    it: "Esporta da FitMesh Sync le letture in JSON o CSV e gli allenamenti in GPX o TCX. Quale formato scegliere, cosa richiede Pro e quali dati restano fuori.",
    en: "Export readings from FitMesh Sync to JSON or CSV and workouts to GPX or TCX. Which format to choose, what needs Pro and which data is left out.",
  },
  primaryKeyword: { it: "esportare dati salute json gpx tcx", en: "export health data json gpx tcx" },
  secondaryKeywords: {
    it: ["esportare allenamenti gpx", "differenza gpx tcx", "esportare dati anello smart", "esportare passi csv"],
    en: ["export workouts gpx", "gpx vs tcx", "export smart ring data", "export steps csv"],
  },
  coverAlt: {
    it: "Illustrazione di dati di salute che confluiscono in un file",
    en: "Illustration of health data flowing into a file",
  },
  body: [
    {
      type: "paragraph",
      text: {
        it: "In FitMesh Sync esporti le letture di salute in JSON o CSV e gli allenamenti in GPX o TCX, dalla schermata **Impostazioni e account**. L'app crea un file che puoi salvare o condividere.",
        en: "In FitMesh Sync you export health readings to JSON or CSV and workouts to GPX or TCX, from the **Settings and account** screen. The app creates a file you can save or share.",
      },
    },
    {
      type: "paragraph",
      text: {
        it: "Il JSON con tutto lo storico non richiede Pro. Per il CSV, i periodi a scelta e i file degli allenamenti serve FitMesh Pro, incluso nei 14 giorni di prova.",
        en: "The full-history JSON doesn't require Pro. CSV, custom periods and workout files need FitMesh Pro, which is included in the 14-day trial.",
      },
    },
    {
      type: "heading",
      level: 2,
      text: { it: "Quale formato scegliere", en: "Which format to choose" },
    },
    {
      type: "table",
      headers: { it: ["Formato", "Contiene", "Usalo per"], en: ["Format", "Contains", "Use it for"] },
      rows: [
        {
          it: ["JSON", "Letture, fasi del sonno e dati nel corso della giornata", "Conservare la copia più completa"],
          en: ["JSON", "Readings, sleep stages and within-day data", "Keeping the most complete copy"],
        },
        {
          it: ["CSV", "Una tabella con meno colonne del JSON", "Aprire i dati in un foglio di calcolo"],
          en: ["CSV", "A table with fewer columns than the JSON", "Opening the data in a spreadsheet"],
        },
        {
          it: ["GPX", "Il percorso dell'allenamento", "Rivedere una corsa o un giro su una mappa"],
          en: ["GPX", "The workout route", "Viewing a run or ride on a map"],
        },
        {
          it: ["TCX", "L'allenamento con battito e cadenza, se presenti", "Attività al chiuso o senza GPS"],
          en: ["TCX", "The workout with heart rate and cadence, if present", "Indoor activities or workouts without GPS"],
        },
      ],
    },
    {
      type: "paragraph",
      text: {
        it: "Un file GPX senza punti GPS non contiene un percorso. Succede se l'allenamento è al chiuso o se la fonte non ha condiviso la posizione con FitMesh. In quel caso scegli TCX.",
        en: "A GPX file without GPS points has no route in it. This happens if the workout was indoors or the source didn't share its location data with FitMesh. In that case, choose TCX.",
      },
    },
    {
      type: "heading",
      level: 2,
      text: { it: "Come esportare le letture di salute", en: "How to export health readings" },
    },
    {
      type: "list",
      ordered: true,
      items: {
        it: [
          "Apri **Impostazioni e account** e tocca **Esporta i miei dati**.",
          "Scegli JSON o CSV.",
          "Scegli il periodo: 7, 30 o 90 giorni, ultimo anno o tutto lo storico.",
          "Tocca **Esporta** e salva il file dove preferisci.",
        ],
        en: [
          "Open **Settings and account** and tap **Export my data**.",
          "Choose JSON or CSV.",
          "Choose the period: 7, 30 or 90 days, last year or all history.",
          "Tap **Export** and save the file where you like.",
        ],
      },
    },
    {
      type: "heading",
      level: 2,
      text: { it: "Come esportare gli allenamenti", en: "How to export workouts" },
    },
    {
      type: "paragraph",
      text: {
        it: "Nella stessa schermata tocca **Esporta workout (GPX/TCX)**, scegli il formato e quanti allenamenti includere. [GPX](https://www.topografix.com/gpx.asp) e [TCX](https://www8.garmin.com/xmlschemas/TrainingCenterDatabasev2.xsd) hanno specifiche pubbliche e sono comuni tra le app di allenamento, ma ogni servizio decide che cosa importare: controlla la sua pagina di aiuto.",
        en: "On the same screen, tap **Export workouts (GPX/TCX)**, then choose the format and how many workouts to include. [GPX](https://www.topografix.com/gpx.asp) and [TCX](https://www8.garmin.com/xmlschemas/TrainingCenterDatabasev2.xsd) have public specifications and are common among training apps, but each service decides what it imports: check its help page.",
      },
    },
    {
      type: "heading",
      level: 2,
      text: { it: "Cosa non trovi nel file", en: "What isn't in the file" },
    },
    {
      type: "paragraph",
      text: {
        it: "Il file delle letture contiene quelle salvate sul telefono per l'account in uso. Non include le serie orarie di temperatura, HRV, SpO₂ e frequenza respiratoria, né i dati presenti solo sul server. Per chiedere quei dati scrivi a privacy@fitmesh.fit dall'email del tuo account.",
        en: "The readings file contains what is saved on the phone for the current account. It doesn't include the hourly series for temperature, HRV, SpO₂ and breathing rate, or data held only on the server. To request that data, write to privacy@fitmesh.fit from your account email.",
      },
    },
    {
      type: "callout",
      variant: "tip",
      title: { it: "Conserva il file con attenzione", en: "Keep the file safe" },
      body: {
        it: "Dentro ci sono dati sulla tua salute, leggibili da chiunque apra il file. Prima di condividerlo controlla a chi lo mandi.",
        en: "It holds data about your health, readable by anyone who opens it. Before sharing it, check who you're sending it to.",
      },
    },
    {
      type: "paragraph",
      text: {
        it: "Vuoi esportare da un'altra app? Ci sono guide per [Garmin](/it/blog/esportare-dati-garmin), [Fitbit](/it/blog/esportare-dati-fitbit-google) e [Apple Salute](/it/blog/how-to-export-apple-health-data).",
        en: "Exporting from another app? There are guides for [Garmin](/en/blog/esportare-dati-garmin), [Fitbit](/en/blog/esportare-dati-fitbit-google) and [Apple Health](/en/blog/how-to-export-apple-health-data).",
      },
    },
    {
      type: "fitmesh-editorial-cta",
      contentCluster: "general",
      placement: "after_solution",
      title: { it: "Prova l'esportazione con i tuoi dati", en: "Try exporting your own data" },
      body: {
        it: "Collega una fonte, sincronizza e apri il file per vedere se contiene quello che ti serve.",
        en: "Connect a source, sync, and open the file to see if it has what you need.",
      },
      benefits: {
        it: ["JSON e CSV per le letture", "GPX e TCX per gli allenamenti", "14 giorni di prova senza addebiti"],
        en: ["JSON and CSV for readings", "GPX and TCX for workouts", "14-day trial with no charge"],
      },
      secondaryHref: { it: "/it/pricing", en: "/en/pricing" },
      secondaryLabel: { it: "Vedi i prezzi", en: "See pricing" },
    },
  ],
  faq: [
    {
      q: { it: "Meglio GPX o TCX?", en: "Is GPX or TCX better?" },
      a: {
        it: "GPX se ti interessa il percorso, TCX se vuoi battito e cadenza o se l'allenamento non ha il GPS.",
        en: "GPX if you care about the route, TCX if you want heart rate and cadence or the workout has no GPS.",
      },
    },
    {
      q: { it: "Posso esportare i dati di un anello Colmi?", en: "Can I export data from a Colmi ring?" },
      a: {
        it: "Sì. Le letture dell'anello salvate in FitMesh entrano nel file, con i limiti sulle serie orarie descritti sopra. Per il collegamento c'è la [guida agli anelli Colmi](/it/blog/colmi-ring-fitmesh).",
        en: "Yes. Ring readings saved in FitMesh go into the file, with the limits on hourly series described above. To connect one, see the [Colmi ring guide](/en/blog/colmi-ring-fitmesh).",
      },
    },
    {
      q: { it: "Esportare cancella i dati dall'app?", en: "Does exporting delete data from the app?" },
      a: {
        it: "No. L'esportazione crea una copia e lascia i dati dove sono.",
        en: "No. Exporting creates a copy and leaves the data where it is.",
      },
    },
    {
      q: { it: "La prova si rinnova o viene addebitata?", en: "Does the trial renew or get charged?" },
      a: {
        it: "No. Dura 14 giorni e non attiva un acquisto. Le opzioni per continuare sono nella pagina [Prezzi](/it/pricing).",
        en: "No. It lasts 14 days and doesn't start a purchase. The options for continuing are on the [Pricing](/en/pricing) page.",
      },
    },
  ],
  related: ["esportare-dati-garmin", "how-to-export-apple-health-data", "app-anello-smart-senza-abbonamento", "colmi-ring-fitmesh"],
  brandsMentioned: ["Garmin", "Fitbit", "Apple", "Colmi"],
};
