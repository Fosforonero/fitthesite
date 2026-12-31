/**
 * Riscritto il 31/12/2026 in it/en. Fonti: app v3.12.1+199 e v3.13.1+202
 * (settingsWriteAppleHealthDesc, consenso_cloud_salute, sincronizzazione).
 * Dalla 3.12.0 le letture restano sul telefono: niente dashboard condivisa via cloud.
 */
import type { BlogPost } from "../types";

export const post: BlogPost = {
  slug: "novita-fitmesh-su-app-store",
  category: "news",
  publishedAt: "2026-06-29",
  updatedAt: "2026-12-31",
  ldType: "BlogPosting",
  readMinutes: 2,
  primaryKeyword: {
    it: "fitmesh sync app store",
    en: "fitmesh sync app store"
  },
  secondaryKeywords: {
    it: [
      "fitmesh sync iphone",
      "fitmesh sync ios disponibile",
      "app apple salute"
    ],
    en: [
      "fitmesh sync iphone",
      "fitmesh sync ios available",
      "apple health app"
    ]
  },
  metaDescription: {
    it: "FitMesh Sync è su App Store dal 29 giugno 2026. Legge Apple Salute e gli anelli Colmi compatibili, con 14 giorni di prova.",
    en: "FitMesh Sync has been on the App Store since June 29, 2026. It reads Apple Health and compatible Colmi rings, with a 14-day trial."
  },
  tldr: {
    it: [
      "FitMesh Sync è su App Store, anche nei Paesi dell'Unione Europea.",
      "Legge Apple Salute e, via Bluetooth, gli anelli Colmi compatibili.",
      "L'account è lo stesso di Android, ma le letture restano sul telefono che le ha raccolte."
    ],
    en: [
      "FitMesh Sync is on the App Store, including in European Union countries.",
      "It reads Apple Health and, over Bluetooth, compatible Colmi rings.",
      "The account is the same as on Android, but readings stay on the phone that collected them."
    ]
  },
  hero: {
    kicker: {
      it: "Novità",
      en: "News"
    },
    title: {
      it: "FitMesh Sync è ora su App Store",
      en: "FitMesh Sync is now on the App Store"
    },
    subtitle: {
      it: "L'app per iPhone legge Apple Salute e gli anelli Colmi compatibili. Si scarica gratis e include 14 giorni di prova.",
      en: "The iPhone app reads Apple Health and compatible Colmi rings. It's free to download and includes a 14-day trial."
    }
  },
  body: [
    {
      type: "paragraph",
      text: {
        it: "Dal 29 giugno 2026 FitMesh Sync è disponibile anche per iPhone, compresi i Paesi dell'Unione Europea.",
        en: "Since June 29, 2026, FitMesh Sync has also been available for iPhone, including in European Union countries."
      }
    },
    {
      type: "cta",
      title: {
        it: "FitMesh Sync per iPhone",
        en: "FitMesh Sync for iPhone"
      },
      body: {
        it: "L'app si scarica gratis e include 14 giorni di prova.",
        en: "The app is free to download and includes a 14-day trial."
      },
      ctaLabel: {
        it: "Apri su App Store →",
        en: "Open on the App Store →"
      },
      ctaHref: {
        it: "https://apps.apple.com/app/fitmesh-sync/id6779751708",
        en: "https://apps.apple.com/app/fitmesh-sync/id6779751708"
      }
    },
    {
      type: "heading",
      level: 2,
      text: {
        it: "Cosa trovi nella versione per iPhone",
        en: "What you get on iPhone"
      }
    },
    {
      type: "list",
      items: {
        it: [
          "**Apple Salute**: con il tuo permesso FitMesh legge le misure che iPhone, Apple Watch e le altre app scrivono lì.",
          "**Anelli Colmi**: l'app legge via Bluetooth i modelli compatibili, come su Android.",
          "**Stesso account di Android**: accedi con Google o Apple. Le letture restano sul telefono che le ha raccolte.",
          "**Privacy**: FitMesh non vende i tuoi dati."
        ],
        en: [
          "**Apple Health**: with your permission, FitMesh reads what your iPhone, Apple Watch and other apps write there.",
          "**Colmi rings**: the app reads compatible models over Bluetooth, as on Android.",
          "**Same account as Android**: sign in with Google or Apple. Readings stay on the phone that collected them.",
          "**Privacy**: FitMesh doesn't sell your data."
        ]
      }
    },
    {
      type: "paragraph",
      text: {
        it: "Se usi anche un telefono Android, [qui trovi come unire i dati dei due telefoni](/it/blog/fitmesh-arriva-su-iphone).",
        en: "If you also use an Android phone, [here's how to bring data from both phones together](/en/blog/fitmesh-arriva-su-iphone)."
      }
    }
  ],
  related: [
    "fitmesh-arriva-su-iphone",
    "fitmesh-sync-disponibile-google-play"
  ],
  brandsMentioned: [
    "Apple"
  ]
};
