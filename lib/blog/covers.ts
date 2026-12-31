/**
 * Cover dei post del blog: set piccolo e riutilizzabile (illustrazioni text-free
 * warm + accenti brand). Un tipo per argomento, assegnato per slug. Usate come
 * miniatura nell'index, cover nell'header, e `image` nel JSON-LD.
 * File in `public/blog/covers/`.
 */
import type { Locale } from "@/lib/i18n";
import { tl } from "./types";
import type { BlogPost } from "./types";

export type CoverType =
  | "ring"
  | "multidevice"
  | "sync"
  | "sleep"
  | "privacy"
  | "platform"
  | "news"
  | "fitmeshSync311"
  | "fitmeshSync312"
  | "fitmeshSyncBuild194"
  | "compare"
  | "dashboard"
  | "metrics"
  | "sleepEfficiencyMorning"
  | "dailyStepsCityWalk"
  | "troubleshooting"
  | "export"
  | "watch"
  | "healthconnect"
  | "zone2"
  | "circadian"
  | "fitmeshOverview"
  | "samsungTogether"
  | "appleTogether"
  | "pixelWatch"
  | "googleHealthSync"
  | "apiMigration"
  | "stepsChart"
  | "appleHealthConnected"
  | "galaxyWatchSleep"
  | "ringVsWatch"
  | "sleepTrackerComparison"
  | "vo2MaxComparison"
  | "smartRingGuide"
  | "budgetSmartRings"
  | "multipleWatchDuplicates"
  | "huaweiPath"
  | "galaxyWatchTroubleshooting"
  | "ultraAthleteDay"
  | "xiaomiAmazfitExport"
  | "polarHealthConnect"
  | "garminBodyBattery"
  | "hrvClimbing"
  | "androidToIphoneEditorial"
  | "appleHealthExportEditorial"
  | "smartwatchChoiceTrail"
  | "watchDataComparison"
  | "activeOlderAdults"
  | "olderAdultsCityWalk"
  | "fitmeshSync3130";

export const COVER_W = 1200;
export const COVER_H = 675;

/** Esportato per il guardrail `check-p15c-cover-map.ts` (esiste il file? duplicati?). */
export const COVER_FILE: Record<CoverType, string> = {
  ring: "ring.webp",
  multidevice: "wearables.webp",
  sync: "devices.webp",
  compare: "flow.webp",
  sleep: "recovery.webp",
  privacy: "shield.webp",
  platform: "smartphones.webp",
  dashboard: "dashboard.webp",
  metrics: "hearth.webp",
  // SPRINT PM P1.29-IMG-E (2026-09-27, round 5): cover dedicate ai soli due post che
  // hanno superato la fact review (efficienza del sonno, passi più affidabili).
  // File nuovi, nessuna cover condivisa sovrascritta. Dettaglio e post bloccati in
  // docs/seo/p129e-cover-image-ledger.md.
  sleepEfficiencyMorning: "sleep-efficiency-morning.webp",
  dailyStepsCityWalk: "daily-steps-city-walk.webp",
  troubleshooting: "gear.webp",
  export: "data-sync.webp",
  news: "news.webp",
  fitmeshSync311: "fitmesh-sync-3-11-0-cover-v2.webp",
  fitmeshSync312: "fitmesh-sync-3-12-0-cover.webp",
  fitmeshSyncBuild194: "fitmesh-sync-3-12-1-cover.webp",
  // P1.3N-C: cover originale dedicata (watch -> hub dati), NON riusata da
  // altri post. Illustrazione FitMesh generata esternamente (2026-07-21):
  // smartwatch rugged generico, nessun logo Samsung, nessuna copia esatta
  // di un prodotto reale, nessun testo incorporato.
  watch: "galaxy-watch-unpacked.webp",
  // P1.5C Fase 1/2: 3 cover dedicate consegnate da Matteo (2026-08-05),
  // NON riusate da altri post. Ledger completo (SHA-256, dimensioni,
  // esito audit) in docs/seo/p15c-cover-image-ledger.md. Ognuna
  // verificata: 1200x675, nessun logo/testo/watermark incorporato,
  // nessun EXIF/XMP/ICC (verificato via Pillow), nessuna animazione
  // (1 frame), nessuna licenza terze parti visibile. Un 4° file
  // consegnato insieme a questi ("pillar fitmesh.webp") e' risultato
  // BYTE-IDENTICO a zona2.webp (stesso SHA-256) ed e' stato scartato:
  // mai copiato, rinominato, ne' referenziato qui o altrove.
  healthconnect: "health-connect-sync-troubleshooting.webp",
  // SPRINT PM COVER-08 Lotto 2 (07/10/2026): cover dedicata per corsa leggera con due smartwatch
  zone2: "easy-run-two-wearables-20261005.webp",
  // SPRINT PM COVER-08 Lotto 2 (07/10/2026): cover dedicata per risveglio nella luce del mattino e regolarità del sonno
  circadian: "sleep-routine-morning-light-20261005.webp",
  // P1.8S/P1.8S-IMG (2026-08-06): 3 cover consegnate da Matteo, forense +
  // gate visivo/semantico superati (verificate 1200x686 sorgente -> crop
  // centrato 1200x675, no stretch, no alpha/EXIF/XMP, no loghi terzi).
  // Un 4° asset consegnato insieme ("samsung-health-health-connect-flow.webp",
  // destinato a health-connect-vs-samsung-health) e' stato SCARTATO (NO-GO):
  // 2 delle icone nel telefono centrale somigliano troppo da vicino a
  // marchi reali (icona verde ~ Health Connect, icona arancione ~ Strava)
  // — non committato, non modificato alla cieca, cover esistente invariata.
  fitmeshOverview: "how-fitmesh-works.webp",
  samsungTogether: "fitmesh-samsung-health-together.webp",
  appleTogether: "fitmesh-apple-health-together.webp",
  // SPRINT PM COVER-08 Lotto 2 (07/10/2026): cover dedicata per passeggiata nel bosco con smartwatch circolare e telefono
  pixelWatch: "smartwatch-phone-woodland-walk-20261005.webp",
  googleHealthSync: "google-health-multi-source-sync.webp",
  // SPRINT PM COVER-08 Lotto 2 (07/10/2026): cover dedicata per ciclista con smartwatch, due telefoni e taccuino
  apiMigration: "fitness-api-transition-cycling-20261005.webp",
  // P1.9-10 (2026-09-02): cover dedicata consegnata da Matteo per
  // steps-total-vs-hourly-chart, 1200x675 esatti (VP8X, nessun alpha/EXIF/
  // XMP/animazione: byte flags a zero, verificato con xxd), 78.936 byte,
  // nessun testo/logo incorporato. Sostituisce il placeholder "troubleshooting"
  // (gear.webp) assegnato prima che l'asset fosse disponibile.
  stepsChart: "steps-total-vs-hourly-chart.webp",
  // ADDENDUM P1.21-A (11/09/2026): cover dedicata consegnata da Matteo da
  // /Users/matteo/Downloads/fitmesh-apple-health.webp, copiata (non
  // spostata/modificata) con questo nome descrittivo stabile. Verificata:
  // WebP reale, 1200x675 esatti, SHA-256 identico a byte tra sorgente e
  // copia, illustrazione concettuale (telefono con dashboard salute
  // connesso a smartwatch/anello/fascia via linee luminose) — nessun testo,
  // nessun logo Apple, non uno screenshot iOS reale.
  appleHealthConnected: "apple-health-connected-devices.webp",
  // SPRINT P1.26 (24/09/2026): cover dedicata per sonno Galaxy Watch
  // (smartwatch circolare su comodino, display con onde luminose astratte)
  galaxyWatchSleep: "galaxy-watch-sleep-health-connect.webp",
  ringVsWatch: "ring-vs-smartwatch.webp",
  sleepTrackerComparison: "sleep-tracker-comparison.webp",
  vo2MaxComparison: "vo2-max-wearable-comparison.webp",
  smartRingGuide: "smart-ring-complete-guide.webp",
  budgetSmartRings: "budget-smart-rings.webp",
  multipleWatchDuplicates: "multiple-smartwatches-duplicate-data.webp",
  // SPRINT PM P1.29-IMG (2026-09-26): cover dedicate per percorso Huawei Health e troubleshooting Galaxy Watch.
  huaweiPath: "huawei-health-path.webp",
  galaxyWatchTroubleshooting: "galaxy-watch-steps-troubleshooting.webp",
  // 01/10/2026: cover dedicata della guida «Apple Watch, Garmin e Polar: una
  // giornata con FitMesh», consegnata da Matteo (pacchetto fitthesite-image-
  // proposals/2026-10-01-ultra-athlete-guide). Illustrazione, NON uno screenshot
  // dell'app: schermi dei telefoni simbolici. WebP 1200x675, 142098 byte,
  // SHA-256 87df46339b23449e0808feb3c873ed165c8607f96e696374d1aea42407754788
  // (identico tra sorgente e copia), nessun testo ne' logo.
  ultraAthleteDay: "fitmesh-ultra-athlete-multi-device-day.webp",
  // SPRINT PM COVER-08 Lotto 1 (05/10/2026): 2 cover dedicate confermate per export Xiaomi/Amazfit
  // e sync Polar Health Connect (anziani e anello Apple Salute scorporati per BLOCKED_BY_COPY).
  xiaomiAmazfitExport: "smartwatch-export-cycling-pause.webp",
  polarHealthConnect: "polar-lake-swim-wearable.webp",
  // SPRINT PM COVER-LOTTO3-B (08/10/2026): cover dedicata per ciclista in sosta recupero su strada di montagna
  garminBodyBattery: "endurance-cycling-recovery.webp",
  // SPRINT PM COVER-EDITORIAL-06 (17/10/2026): 4 cover dedicate riusate (Lotto B)
  hrvClimbing: "hrv-climbing-recovery-wellness.webp",
  androidToIphoneEditorial: "android-to-iphone-fitness-data-editorial.webp",
  appleHealthExportEditorial: "apple-health-export-wellness-editorial.webp",
  smartwatchChoiceTrail: "smartwatch-data-choice-trail.webp",
  // 19/10/2026: cover dedicata per confronto Apple Watch vs Galaxy Watch
  watchDataComparison: "watch-data-comparison-20261017.webp",
  // 27/10/2026: cover dedicate per i due articoli anziani dopo pubblicazione PR #120
  activeOlderAdults: "active-older-adults-smartwatch.webp",
  olderAdultsCityWalk: "older-adults-city-walk-smartwatch.webp",
  // 29/12/2026: copertina dell'articolo di lancio della 3.13.0.
  fitmeshSync3130: "fitmesh-sync-3-13-0-cover.webp",
};

/**
 * Assegnazione esplicita per slug. P1.5C: ogni post pubblicato ha una entry
 * esplicita qui (nessuno resta sul fallback per-categoria sotto) — vedi
 * `check-p15c-cover-map.ts`, che fallisce se un post pubblicato non ha una
 * entry propria. Il fallback per-categoria resta come rete di sicurezza per
 * post futuri non ancora triagati, non come stato normale.
 */
/** Esportato per il guardrail `check-p15c-cover-map.ts` (ogni post ha una entry propria?). */
export const POST_COVER: Record<string, CoverType> = {
  // P1.8S (2026-08-06): nuovo articolo "perche' usare Samsung Health insieme
  // a FitMesh" — cover dedicata, non riusata dal pillar architetturale
  // health-connect-vs-samsung-health (che resta su "compare").
  "fitmesh-samsung-health-usarli-insieme": "samsungTogether",
  "scrivere-dati-android-su-apple-salute": "platform",
  "da-android-a-iphone-dati-fitness": "androidToIphoneEditorial",
  "anello-orologio-scenari-reali": "ring",
  "novita-fitmesh-su-app-store": "news",
  // P1.8C (2026-08-25): cover dedicata (google-health-multi-source-sync.webp)
  // al posto della generica "sync" (devices.webp, condivisa con 9 altri
  // post). Solo il cover cambia — testo/H1/title/updatedAt di questo post
  // restano invariati per vincolo esplicito dello sprint (post appena
  // riscritto in P1.8B/PR #57).
  "google-health-google-fit": "googleHealthSync",
  // Guida diagnostica "Google Health not syncing": riusa la cover esistente (nessuna immagine nuova, nessun file aggiunto).
  "google-health-not-syncing": "googleHealthSync",
  "huawei-health-health-connect-sincronizzazione": "huaweiPath",
  // SPRINT PM COVER-LOTTO3-B (08/10/2026): cover dedicata (endurance-cycling-recovery.webp)
  // al posto del fallback generico "troubleshooting" (gear.webp).
  "garmin-body-battery-health-connect": "garminBodyBattery",
  "polar-health-connect-sync": "polarHealthConnect",
  "sleep-tracker-comparison-2026": "sleepTrackerComparison",
  "garmin-samsung-health-sync-guide": "sync",
  "galaxy-ring-android-health-connect": "ring",
  "vo2-max-wearable-comparison-2026": "vo2MaxComparison",
  "oura-ring-health-connect-android": "ring",
  "esportare-dati-xiaomi-amazfit": "xiaomiAmazfitExport",
  "sincronizzare-withings": "sync",
  // P1.8C (2026-08-25): cover dedicata (Pixel Watch reale, non lo smartwatch
  // rugged generico di "dashboard") — vedi nota sul gate marchio in COVER_FILE.
  "dati-pixel-watch-dashboard": "pixelWatch",
  "anello-smart-guida-completa": "smartRingGuide",
  // P1.8C (2026-08-25): cover dedicata (google-fit-api-migration.webp) al
  // posto della generica "sync" — il tema del post e' la migrazione API, non
  // un generico "sincronizzazione dispositivi".
  "google-fit-api-dismissione-2026": "apiMigration",
  "novita-fonte-del-dato": "news",
  "fitmesh-sync-disponibile-google-play": "news",
  "anello-vs-smartwatch": "ringVsWatch",
  "migliori-anelli-economici": "budgetSmartRings",
  "tracciare-sonno-anello": "sleep",
  "colmi-r02-setup": "ring",
  "sync-them-all": "multidevice",
  "colmi-ring-fitmesh": "ring",
  "anello-smart-galaxy-watch-dati-insieme": "ringVsWatch",
  "app-anello-smart-senza-abbonamento": "budgetSmartRings",
  "punteggio-recupero-senza-hrv": "metrics",
  "esportare-dati-fitmesh-json-csv-gpx-tcx": "export",
  "fitmesh-arriva-su-iphone": "platform",
  "dati-anello-smart-apple-salute": "appleTogether",
  "novita-anello-colmi-sonno": "sleep",
  "piu-smartwatch-insieme-dati-doppi": "multipleWatchDuplicates",
  "novita-dashboard-multi-device": "dashboard",
  "fitbit-data-not-syncing-android": "troubleshooting",
  "best-health-data-sync-app-android": "compare",
  "smartwatch-estate-2026": "multidevice",
  // P1.5C: prima usava "troubleshooting" (gear.webp, condivisa con altri 3
  // post). Ora cover dedicata: il post ha appena avuto il micro-fix CTR DE
  // (P1.5B Fase A) e merita un'immagine propria invece di quella generica.
  "health-connect-not-syncing": "healthconnect",
  "how-to-export-apple-health-data": "appleHealthExportEditorial",
  "smartwatch-per-anziani-guida": "activeOlderAdults",
  "esportare-dati-garmin": "export",
  "sync-samsung-health-google-fit": "sync",
  "best-smartwatch-for-elderly": "olderAdultsCityWalk",
  "come-funziona-health-connect": "sync",
  "hrv-cose-significato-valori": "hrvClimbing",
  "passi-non-si-sincronizzano-galaxy-watch": "galaxyWatchTroubleshooting",
  "guida-sync-wearable-2026": "sync",
  "scegliere-smartwatch-dati-2026": "smartwatchChoiceTrail",
  "health-connect-vs-samsung-health": "compare",
  "backup-galaxy-watch-pc": "export",
  "esportare-dati-fitbit-google": "export",
  "vedere-dati-wearable-browser-pc": "dashboard",
  "alternative-app-sync-wearable-2026": "compare",
  "gdpr-dati-fitness-smartwatch": "privacy",
  "fitmesh-gratis-prezzo-founder": "dashboard",
  "nuovi-prezzi-fitmesh-pro-2027": "dashboard",
  "fitmesh-sync-3-13-0": "fitmeshSync3130",
  "anello-colmi-r02-affidabile": "ring",
  "cambiare-smartwatch-senza-perdere-dati": "multidevice",
  // P1.8S-IMG FASE 9 (2026-08-06): cover dedicata (how-fitmesh-works.webp)
  // al posto della generica "dashboard" — il pillar del prodotto merita
  // un'immagine propria dopo la revisione contenuto reale P1.5B Fase C.
  "come-funziona-fitmesh": "fitmeshOverview",
  "efficienza-del-sonno-formula-calcolo": "sleepEfficiencyMorning",
  "metriche-recupero-hrv-sonno-frequenza-cardiaca": "metrics",
  "galaxy-watch-ultra2-watch9-health-connect": "watch",

  // P1.5C: nuove traduzioni DE (P1.5B Fase B), cover dedicate consegnate
  // insieme a quella di health-connect-not-syncing sopra.
  "sleep-score-regolarita-ritmo-circadiano": "circadian",
  "perche-zona-2-cambia-smartwatch-app": "zone2",

  // P1.5C: audit fallback silenzioso. Questi 4 post (2 sopra + 2 sotto,
  // categoria "guides", che non ha un case dedicato in coverType() sotto)
  // ricadevano TUTTI sul default ultimo "sync" (devices.webp), un cover
  // generico e non pertinente al tema reale del post. Resi espliciti con un
  // tipo coerente col contenuto.
  "colmi-r09-temperatura-sviluppo": "ring", // post sul sensore temperatura dell'anello Colmi R09
  "perche-diventare-founder-fitmesh": "dashboard", // stesso trattamento di fitmesh-gratis-prezzo-founder

  // P1.5C: questi 3 ricadevano gia' sul fallback per-categoria (comparisons/
  // news/privacy hanno un case dedicato in coverType()) e il risultato era
  // gia' corretto: resi espliciti solo per rimuovere l'ambiguita', stesso
  // file di prima, nessun cambio visivo.
  "fitmesh-vs-alternative-sync": "compare",
  "mesh-famiglia-lancio": "news",
  "dove-sono-i-tuoi-dati-server-ue": "privacy",

  // P1.9-10 (2026-09-02): cover dedicata (steps-total-vs-hourly-chart.webp),
  // non piu' il placeholder "troubleshooting"/gear.webp.
  "steps-total-vs-hourly-chart": "stepsChart",
  // MICRO-GATE PR#66-B (08/09/2026): voce /novita gemella dello stesso
  // argomento — riusa la stessa cover reale invece di un placeholder, nessun
  // nuovo asset immagine disponibile per questo containment.
  "novita-passi-piu-affidabili": "dailyStepsCityWalk",
  // SPRINT novità 3.10.0/191 (10/09/2026): nessun asset dedicato al tema
  // "navigazione giorni passati" disponibile — riuso l'illustrazione
  // astratta generica "dashboard" (chiave esistente, già usata da altri
  // post news/ecosystem), NON uno screenshot che finga di mostrare la UI
  // reale. Segnalato a Matteo come scelta di ripiego, non ideale.
  "novita-giorni-passati": "dashboard",
  "fitmesh-sync-3-11-0": "fitmeshSync311",
  "fitmesh-sync-3-12-0": "fitmeshSync312",
  "fitmesh-sync-build-194": "fitmeshSyncBuild194",
  // SPRINT P1.21 (11/09/2026): cover dedicata consegnata da Matteo, vedi
  // commento su appleHealthConnected in COVER_FILE sopra.
  "nuova-apple-health-rende-inutili-altre-app": "appleHealthConnected",
  // SPRINT P1.26 (24/09/2026): guida Galaxy Watch, sonno e Health Connect
  "galaxy-watch-sleep-tracking-health-connect": "galaxyWatchSleep",
  // 01/10/2026: guida ultratleta, cover dedicata (vedi COVER_FILE sopra).
  "fitmesh-ultratleta-apple-watch-garmin-polar": "ultraAthleteDay",
  // 19/10/2026: confronto Apple Watch vs Galaxy Watch, cover dedicata.
  "apple-watch-galaxy-watch-dati-fitmesh": "watchDataComparison",
  // 28/12/2026: calorie diverse tra smartwatch/app e doppi conteggi (riusa illustrazione due smartwatch).
  "calorie-diverse-smartwatch-app-perche": "multipleWatchDuplicates",
};

/** Tipo cover del post: assegnazione esplicita, altrimenti default per categoria. */
export function coverType(post: BlogPost): CoverType {
  const explicit = POST_COVER[post.slug];
  if (explicit) return explicit;
  const cat = (post as { category?: string }).category;
  if (cat === "comparisons") return "compare";
  if (cat === "news") return "news";
  if (cat === "privacy") return "privacy";
  if (cat === "ecosystem") return "dashboard";
  return "sync";
}

/** URL relativo della cover (per next/image). */
export function coverSrc(post: BlogPost): string {
  return `/blog/covers/${COVER_FILE[coverType(post)]}`;
}

/**
 * P1.8C: alt text della cover per `lc`. Se il post ha scritto a mano un
 * `coverAlt` per QUESTA locale, lo usa (deve descrivere l'immagine, non
 * ripetere l'H1/keyword). Altrimenti ricade sul comportamento storico
 * (identico all'H1, `hero.title`) — nessun post esistente cambia risultato.
 */
export function coverAlt(post: BlogPost, lc: Locale): string {
  return post.coverAlt?.[lc] ?? tl(post.hero.title, lc);
}

/**
 * P1.8C: caption della cover per `lc`, solo se il post ne ha scritta una
 * REALE per questa locale — mai generata a riempimento. `undefined` = non
 * mostrare alcuna caption (comportamento storico per tutti i post che non
 * definiscono `coverCaption`).
 */
export function coverCaption(post: BlogPost, lc: Locale): string | undefined {
  return post.coverCaption?.[lc];
}
