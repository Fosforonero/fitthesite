/**
 * Riscritto il 31/12/2026 in it/en. Fonti: app v3.12.1+199 e v3.13.1+202
 * (settingsWriteAppleHealthDesc, consenso_cloud_salute, sincronizzazione).
 * Dalla 3.12.0 le letture restano sul telefono: niente dashboard condivisa via cloud.
 */
import type { BlogPost } from "../types";

export const post: BlogPost = {
  slug: "fitmesh-arriva-su-iphone",
  category: "ecosystem",
  publishedAt: "2026-06-12",
  updatedAt: "2026-12-31",
  readMinutes: 4,
  tldr: {
    it: [
      "FitMesh Sync per iPhone legge Apple Salute e, via Bluetooth, gli anelli Colmi compatibili.",
      "Puoi usare lo stesso account su Android e iPhone, ma l'account da solo non copia le letture da un telefono all'altro.",
      "Dalla versione 3.13.1, con Pro attivo, due telefoni si sincronizzano attraverso il tuo spazio, per esempio Google Drive. Su iPhone la 3.13.1 arriva dopo l'approvazione di Apple."
    ],
    en: [
      "FitMesh Sync for iPhone reads Apple Health and, over Bluetooth, compatible Colmi rings.",
      "You can use the same account on Android and iPhone, but the account alone doesn't copy readings from one phone to the other.",
      "From version 3.13.1, with Pro active, two phones sync through your own storage, such as Google Drive. On iPhone, 3.13.1 arrives after Apple's approval."
    ]
  },
  primaryKeyword: {
    it: "fitmesh sync iphone",
    en: "fitmesh sync iphone"
  },
  secondaryKeywords: {
    it: [
      "fitmesh ios app store",
      "fitmesh android e iphone",
      "app dati apple salute",
      "anello colmi iphone"
    ],
    en: [
      "fitmesh ios app store",
      "fitmesh android and iphone",
      "apple health data app",
      "colmi ring iphone"
    ]
  },
  metaDescription: {
    it: "FitMesh Sync per iPhone legge Apple Salute e gli anelli Colmi. Che cosa succede ai dati se usi anche un telefono Android con lo stesso account.",
    en: "FitMesh Sync for iPhone reads Apple Health and Colmi rings. What happens to your data if you also use an Android phone with the same account."
  },
  hero: {
    kicker: {
      it: "Annuncio",
      en: "Announcement"
    },
    title: {
      it: "FitMesh Sync arriva su iPhone",
      en: "FitMesh Sync comes to iPhone"
    },
    subtitle: {
      it: "Che cosa legge l'app per iPhone, dove restano i dati e come usarla insieme a un telefono Android.",
      en: "What the iPhone app reads, where your data stays and how to use it alongside an Android phone."
    }
  },
  body: [
    {
      type: "paragraph",
      text: {
        it: "FitMesh Sync è su App Store dal 29 giugno 2026, anche nei Paesi dell'Unione Europea. Questo articolo è stato aggiornato il 31 dicembre 2026, perché da allora è cambiato il modo in cui l'app conserva i dati.",
        en: "FitMesh Sync has been on the App Store since June 29, 2026, including in European Union countries. This article was updated on December 31, 2026, because the way the app stores data has changed since then."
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
        it: "Che cosa legge su iPhone",
        en: "What it reads on iPhone"
      }
    },
    {
      type: "list",
      items: {
        it: [
          "**Apple Salute**: passi, battito, sonno, calorie, distanza e le altre misure che autorizzi. FitMesh riceve solo quello che iPhone, Apple Watch o l'app del tuo dispositivo scrivono lì.",
          "**Anelli Colmi compatibili**: l'app si collega via Bluetooth, senza l'app del produttore. I dettagli sono nella [guida agli anelli Colmi](/it/blog/colmi-ring-fitmesh)."
        ],
        en: [
          "**Apple Health**: steps, heart rate, sleep, calories, distance and the other readings you allow. FitMesh only gets what your iPhone, Apple Watch or your device's app writes there.",
          "**Compatible Colmi rings**: the app connects over Bluetooth, without the manufacturer's app. Details are in the [Colmi ring guide](/en/blog/colmi-ring-fitmesh)."
        ]
      }
    },
    {
      type: "heading",
      level: 2,
      text: {
        it: "Usare lo stesso account su Android e iPhone",
        en: "Using the same account on Android and iPhone"
      }
    },
    {
      type: "paragraph",
      text: {
        it: "Un solo account funziona su entrambi i telefoni. Dalla versione 3.12.0, però, le nuove letture restano sul telefono che le ha raccolte: accedere con lo stesso account non basta per vedere gli stessi dati su tutti e due.",
        en: "One account works on both phones. Since version 3.12.0, though, new readings stay on the phone that collected them: signing in with the same account isn't enough to see the same data on both."
      }
    },
    {
      type: "paragraph",
      text: {
        it: "Per unirli serve la sincronizzazione fra telefoni, che passa da uno spazio tuo, per esempio Google Drive. Richiede Pro attivo e la 3.13.0 o una versione successiva su Android; su iPhone arriva con la 3.13.1, dopo l'approvazione di Apple. Le copie sono cifrate e FitMesh non le riceve. I passaggi sono nell'[articolo sulla 3.13.0](/it/blog/fitmesh-sync-3-13-0).",
        en: "To bring them together you need phone-to-phone sync, which goes through your own storage, such as Google Drive. It requires active Pro and version 3.13.0 or later on Android; on iPhone it arrives with 3.13.1, after Apple's approval. The copies are encrypted and FitMesh doesn't receive them. The steps are in the [3.13.0 article](/en/blog/fitmesh-sync-3-13-0)."
      }
    },
    {
      type: "heading",
      level: 2,
      text: {
        it: "Che cosa può scrivere in Apple Salute",
        en: "What it can write to Apple Health"
      }
    },
    {
      type: "paragraph",
      text: {
        it: "La scrittura in Apple Salute è facoltativa e parte spenta. Con la 3.13.1 riguarda i dati di oggi di un anello collegato direttamente a FitMesh (passi, distanza, calorie attive, battito a riposo e ossigeno nel sangue) e gli allenamenti registrati con FitMesh.",
        en: "Writing to Apple Health is optional and off by default. With 3.13.1 it covers today's readings from a ring connected directly to FitMesh (steps, distance, active calories, resting heart rate and blood oxygen) and workouts recorded with FitMesh."
      }
    },
    {
      type: "paragraph",
      text: {
        it: "I dati di Health Connect e degli orologi Android non vengono scritti in Apple Salute. Se sincronizzi i due telefoni, li vedi in FitMesh sull'iPhone, non nell'app Salute.",
        en: "Data from Health Connect and Android watches isn't written to Apple Health. If you sync the two phones, you see it in FitMesh on the iPhone, not in the Health app."
      }
    },
    {
      type: "heading",
      level: 2,
      text: {
        it: "Come iniziare",
        en: "How to get started"
      }
    },
    {
      type: "list",
      ordered: true,
      items: {
        it: [
          "Installa FitMesh Sync da App Store.",
          "Accedi con Google o Apple. Se usi già FitMesh su Android, scegli lo stesso account.",
          "Consenti la lettura di Apple Salute per i dati che ti interessano.",
          "Se hai un anello Colmi, collegalo dall'app."
        ],
        en: [
          "Install FitMesh Sync from the App Store.",
          "Sign in with Google or Apple. If you already use FitMesh on Android, choose the same account.",
          "Allow access to Apple Health for the data you want.",
          "If you have a Colmi ring, connect it from the app."
        ]
      }
    }
  ],
  faq: [
    {
      q: {
        it: "Devo creare un nuovo account per iPhone?",
        en: "Do I need a new account for iPhone?"
      },
      a: {
        it: "No. Usa lo stesso account Google o Apple che hai su Android. L'account è unico, mentre le letture restano sul telefono che le ha raccolte.",
        en: "No. Use the same Google or Apple account you have on Android. The account is shared, while readings stay on the phone that collected them."
      }
    },
    {
      q: {
        it: "Vedo su iPhone i dati del mio orologio Android?",
        en: "Can I see my Android watch data on iPhone?"
      },
      a: {
        it: "Sì, dentro FitMesh, se sincronizzi i due telefoni con Pro attivo. Su iPhone serve la versione 3.13.1, che arriva dopo l'approvazione di Apple. I dati di HUAWEI Health sono esclusi dalla sincronizzazione.",
        en: "Yes, inside FitMesh, if you sync the two phones with Pro active. On iPhone you need version 3.13.1, which arrives after Apple's approval. HUAWEI Health data is left out of the sync."
      }
    },
    {
      q: {
        it: "FitMesh copia i dati di Galaxy Watch in Apple Salute?",
        en: "Does FitMesh copy Galaxy Watch data to Apple Health?"
      },
      a: {
        it: "No. In Apple Salute può scrivere i dati di un anello collegato direttamente a FitMesh e gli allenamenti registrati con l'app, non quelli di Health Connect o di un orologio Android.",
        en: "No. It can write readings from a ring connected directly to FitMesh and workouts recorded in the app to Apple Health, but not data from Health Connect or an Android watch."
      }
    }
  ],
  related: [
    "how-to-export-apple-health-data",
    "colmi-ring-fitmesh",
    "fitmesh-sync-3-13-0"
  ],
  brandsMentioned: [
    "Apple",
    "Google",
    "Samsung"
  ],
  ldType: "BlogPosting"
};
