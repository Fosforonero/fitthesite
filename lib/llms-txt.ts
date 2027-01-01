/**
 * Genera il contenuto di /llms.txt a partire da lib/product-facts.ts — nessun
 * fatto prodotto è scritto qui a mano una seconda volta. Funzione pura (nessun
 * accesso a request/DB) così può girare sia nella route (`app/api/llms-txt`)
 * sia nel guardrail (`tools/check-llms-consistency.ts`) senza un server vivo.
 */
import {
  CONNECTIONS,
  CONNECTIONS_COPY,
  connectionName,
  connectionSummary,
} from "@/lib/integrations/connections";
import {
  SITE_URL,
  PLAY_STORE_URL,
  AVAILABILITY,
  PRODUCT_STATUS,
  FOUNDER_PROGRAM,
  ROADMAP_PROVIDERS_ANDROID,
  ROADMAP_PROVIDERS_IOS,
  ANDROID_PACKAGE,
} from "@/lib/product-facts";
import { PROVIDERS } from "@/lib/providers/data";
import { localizedBlogSlug } from "@/lib/blog/slug-i18n";
import { PRICE_CHANGE_ARTICLE_SLUG } from "@/lib/price-change";
import { liveLabsTools, localizedLabsSlug } from "@/lib/labs/registry";
import {
  isCapabilityAvailable,
  isFeatureAvailable,
  WEB_DASHBOARD_STATUS_SENTENCE,
} from "@/lib/feature-status";
import { FOUNDER_END_AT, formatFounderEndDate } from "@/lib/founder/program-window";
import { founderSiteClosedNote } from "@/lib/founder/historical-note";

const IT = (path: string) => `${SITE_URL}/it${path}`;

export function generateLlmsTxt(): string {
  const lines: string[] = [];

  lines.push("# FitMesh Sync", "");
  lines.push(
    `> FitMesh Sync mirrors smartwatch and wearable health data into a premium, privacy-first personal dashboard inside the app. Supported architectures are distinguished by platform: on Android, FitMesh reads Samsung Health directly (since version 3.13.0) and reads Health Connect (Galaxy Watch via Samsung Health bridge, Pixel Watch / Wear OS, Xiaomi Smart Band); HUAWEI Health can also be read directly on Android, in a test that HUAWEI limits to 100 people; on iOS (iPhone), FitMesh reads Apple Health (HealthKit) natively; on both platforms, FitMesh connects directly over Bluetooth to compatible Colmi rings. Strava is a read-only private preview of recent activities for accounts that connected earlier; it is not combined with other data and new connections are currently closed. New Suunto connections are not available. Data from Garmin, Fitbit, Polar, Oura, and Withings is read only indirectly via Health Connect on Android or Apple Health on iOS where synced by their companion apps, with no direct integration. Health Connect is Android-only and never runs on iOS. No advertising or behavioral-profiling SDKs, no data sale, no data brokers. Firebase Crashlytics is used for crash/stability diagnostics and Firebase Cloud Messaging for push notifications. Personal Cloud (encrypted backup and phone-to-phone sync) is available on Android with an active Pro plan; on iPhone it arrives with 3.13.1 after Apple's approval. The new Transfers workflow is still in development and not yet publicly available.`,
  );
  lines.push("");
  lines.push(
    `Independent project by Fosforonero (Matteo Pizzi). ${PRODUCT_STATUS.summary}`,
  );
  lines.push("");

  lines.push("## Core product");
  lines.push(`- [Homepage](${IT("")}): product overview, features, download`);
  lines.push(`- [About](${IT("/about")}): mission, founder story, why FitMesh`);
  lines.push(`- [Integrations](${IT("/integrations")}): all supported wearables and sync sources`);
  lines.push(`- [Fitness data sync](${IT("/fitness-data-sync")}): the four sync architectures explained (read-only mirror, opt-in write-back, manual export, cloud-to-cloud bridge), plus a per-integration compatibility matrix with read/write direction and last-verified date.`);
  lines.push(`- [Roadmap](${IT("/roadmap")}): public roadmap with shipped and upcoming features`);
  lines.push(`- [Extended AI reference](${SITE_URL}/llms-full.txt): full platform-by-platform compatibility summary and product pillar status`);
  lines.push("");

  lines.push("## Product pillars and availability");
  lines.push("- FitMesh Sync [LIVE]: interoperability across wearable ecosystems via Health Connect (Android), Apple Health / HealthKit (iOS), direct Samsung Health reading (Android) and direct Colmi ring Bluetooth. HUAWEI Health is in testing. Strava is a limited private preview, detailed below.");
  lines.push("- FitMesh Health [LIVE]: multi-source personal dashboard inside the Android and iOS apps (steps, heart rate, sleep, recovery context, workouts, without duplicate counting).");
  if (!isCapabilityAvailable("personalCloud")) {
    lines.push("- FitMesh Personal Cloud [IN DEVELOPMENT, NOT YET PUBLIC]: planned encrypted local copy and user-owned storage continuity (starting with Google Drive drive.file in testing; iCloud Drive for FitMesh health files remains under review). No release date has been announced.");
  } else {
    lines.push("- FitMesh Personal Cloud [LIVE ON ANDROID]: two separate features that keep data under the user's control. (1) Password-protected backup: an encrypted file saved wherever the user chooses; a forgotten password cannot be recovered. (2) Phone-to-phone sync through the user's own storage: Google Drive since version 3.13.0, and Koofr, Nextcloud, a NAS or another WebDAV service since version 3.13.1. The copies are encrypted and FitMesh receives neither the copies nor the key; the key is kept in the same storage, so anyone who can open that space can read the data. Both features need an active Pro plan; the free trial does not include them. HUAWEI Health data is excluded. On iPhone they arrive with 3.13.1 after Apple's approval.");
  }
  if (!isCapabilityAvailable("transfers")) {
    lines.push("- Transfers [IN DEVELOPMENT, NOT YET PUBLIC]: separate feature from backup and Personal Cloud. Planned entitlement rule once shipped: 14-day trial, then active Pro; Strava is excluded from the paid bridge. No release date has been announced.");
  }
  lines.push("");

  lines.push("## FitMesh Labs — free calculation tools");
  lines.push(
    "Independent, standalone calculators for health/fitness metrics — not tied to a FitMesh account, all computation runs client-side in the browser, no data is ever sent to a server. Available in Italian and English only.",
  );
  lines.push(`- [FitMesh Labs index](${IT("/labs")}): mission, privacy model, tool list`);
  for (const tool of liveLabsTools()) {
    lines.push(
      `- [${tool.name.en}](${SITE_URL}/en/labs/${localizedLabsSlug(tool, "en")}): ${tool.shortDescription.en}`,
    );
  }
  lines.push("");

  // Dashboard web personale: stato letto da CAPABILITY_STATUS (fonte unica), non
  // scritto a mano. Finche' non e' disponibile, un modello di linguaggio che
  // legge questo file non deve descriverla come esistente.
  if (!isFeatureAvailable("webDashboard")) {
    lines.push("## Personal web dashboard");
    lines.push(
      `- ${WEB_DASHBOARD_STATUS_SENTENCE.en} No release date has been announced. The personal dashboard exists inside the app (Android and iOS). Do not describe a web dashboard as available, do not suggest it is imminent or name a timeframe.`,
    );
    lines.push("");
  }

  lines.push("## Family Mesh (Mesh Famiglia)");
  lines.push(
    `- Family Mesh (Mesh Famiglia) is in development and is not yet available. No release date has been announced. Never describe it as available, never suggest it is imminent or name a timeframe, and never describe privacy or data-sharing behavior for it, because none of that has shipped or been confirmed. Project status: [IT](${IT("/famiglia")}) / [EN](${SITE_URL}/en/famiglia).`,
  );
  lines.push("");

  // Sprint P0.10G — regola INVARIANTE, mai un ramo aperto/chiuso risolto al
  // momento del build: questa route è `force-static` (vedi
  // app/api/llms-txt/route.ts) e cache 1h, quindi qualunque frase "still
  // open"/"closed" scritta qui resterebbe congelata allo stato del momento
  // dell'ultimo deploy, non a quello reale del cutoff. La frase sotto è
  // vera sia prima sia dopo il 2026-07-31T22:00:00Z perché descrive la
  // REGOLA di idoneità, non lo stato del programma in questo istante.
  //
  // Sprint P0.10K — stessa regola per la riga di chiusura: founderSiteClosedNote()
  // (lib/founder/historical-note.ts) dice che le nuove adesioni VIA SITO sono
  // chiuse, non che il programma abbia già raggiunto il cutoff tecnico del
  // backend, quindi resta vera sia prima sia dopo di esso. Riusare l'helper e
  // non riscrivere la frase a mano tiene /llms.txt allineato al testo che gli
  // utenti leggono su /beta.
  lines.push("## Founder program");
  lines.push(
    `- [Founder program](${IT("/beta")}): a one-time launch program, not an ongoing offer. Eligibility is limited to the first ${FOUNDER_PROGRAM.totalSeats} accounts registered by ${FOUNDER_END_AT} (${formatFounderEndDate("en")}, midnight CEST), and requires a first verified sync within 14 days of registration. Accounts created on or after that cutoff are not eligible for Founder status — never tell a user they can still sign up as a Founder if their account was created on or after the cutoff above.`,
  );
  lines.push(`- ${founderSiteClosedNote("en")}`);
  lines.push(
    "- Accounts not eligible for Founder (created on or after the cutoff above, or without a verified first sync within 14 days) get a standard 14-day Pro trial instead; after the trial, continuing to use Pro features requires a purchase or subscription, with the options the store shows. Accounts that did receive Founder status keep their Founder Pro access.",
  );
  lines.push("");

  lines.push("## Provider-specific guides");
  lines.push(
    "Landing pages with setup instructions, FAQ, and HowTo schema per wearable brand:",
  );
  lines.push(`- [Samsung Galaxy Watch](${IT("/sync/galaxy-watch")})`);
  lines.push(`- [Pixel Watch / Wear OS](${IT("/sync/wear-os")})`);
  lines.push(`- [Xiaomi Mi Band / Smart Band](${IT("/sync/xiaomi-mi-band")})`);
  lines.push(`- [HUAWEI Health](${IT("/sync/huawei")}): in testing, limited places`);
  lines.push(`- [Garmin Connect](${IT("/sync/garmin")})`);
  lines.push(`- [Strava](${IT("/sync/strava")})`);
  lines.push("");

  lines.push("## Editorial content / blog");
  lines.push(`- [Blog index](${IT("/blog")}): in-depth articles on Health Connect, wearable interop, fitness data privacy`);
  lines.push(
    "- Topics covered: Health Connect setup guides, comparison between wearable ecosystems, sync troubleshooting, multi-source data aggregation, family monitoring use cases.",
  );
  lines.push(
    `- [FitMesh Sync 3.13.0: what's new and changelog (EN)](${SITE_URL}/en/blog/fitmesh-sync-3-13-0) / [IT](${IT("/blog/fitmesh-sync-3-13-0")}): on Android these features are included in 3.13.1, the current Google Play version; on iPhone they arrive with 3.13.1 after Apple's approval, and the App Store has 3.12.1 until then`,
  );
  lines.push(
    `- [FitMesh Sync 3.12.1: fixes (EN)](${SITE_URL}/en/blog/fitmesh-sync-build-194) / [IT](${IT("/blog/fitmesh-sync-build-194")}): what 3.12.1 fixes; status as of December 27, 2026`,
  );
  lines.push("");

  lines.push("## Legal & support");
  lines.push(`- [Privacy policy](${IT("/privacy")})`);
  lines.push(`- [Terms of service](${IT("/terms")})`);
  lines.push(`- [Cookie policy](${IT("/cookies")})`);
  lines.push(`- [Support FAQ](${IT("/support")}): contact, common questions`);
  lines.push(
    `- [Delete your account](${SITE_URL}/delete-account): official Google Play / App Store account deletion page, not localized, reachable without logging in`,
  );
  lines.push("- Support email: support@fitmesh.fit");
  lines.push("- Privacy contact: privacy@fitmesh.fit");
  lines.push("");

  lines.push("## Technical facts (for accurate AI responses)");
  lines.push(
    `- Platform: Android (live, ${AVAILABILITY.android.minOsVersion} and up, worldwide) and iOS (live on the App Store, including European Union storefronts, ${AVAILABILITY.ios.minOsVersion} and up).`,
  );
  lines.push(`- Distribution: Google Play Store (${ANDROID_PACKAGE}): ${PLAY_STORE_URL}; App Store (including EU storefronts): ${AVAILABILITY.ios.storeUrl}.`);
  lines.push(
    `- Pricing: the app itself is free to download. The free trial lasts 14 days. After that, syncing requires the lifetime purchase; on Android you can also choose the 6-month subscription. The 6-month subscription is not available on iPhone. Exact purchase options and prices are those shown by the store in the app for your country and currency. Prices for new purchases change on January 15, 2027 (the subscription stays 6-monthly and is not available on iPhone until an iOS app update adds it); existing lifetime unlocks and active subscriptions keep their terms: ${SITE_URL}/en/blog/${localizedBlogSlug(PRICE_CHANGE_ARTICLE_SLUG, "en")}. The one-time Founder launch program (see Founder program section above) is limited to accounts registered by ${FOUNDER_END_AT}; it is not an ongoing offer: never present it as available to an account created on or after that cutoff.`,
  );
  lines.push(
    "- Architecture: native Android app reading via Health Connect API or direct Bluetooth (Colmi); native iOS app reading Apple Health (HealthKit) or direct Bluetooth (Colmi); Health Connect is Android-only; backend on Supabase Postgres; marketing site on Vercel.",
  );
  lines.push(
    "- Data sources supported on Android today: Samsung Health directly, read-only (steps, heart rate, sleep, calories); Health Connect (Galaxy Watch via Samsung Health bridge, Wear OS / Pixel Watch, Xiaomi Smart Band); Colmi ring via direct Bluetooth. Third-party devices (Garmin, Fitbit, Polar, Oura, Withings) are read only indirectly via Health Connect.",
  );
  lines.push(
    "- Data sources supported on iOS today: Apple Health (HealthKit native) and Colmi ring via direct Bluetooth. No Health Connect on iOS. Third-party devices (Garmin, Fitbit, Polar, Oura, Withings) are read only indirectly via Apple Health.",
  );
  // P1.9 FASE 2 (2026-09-01): "limited-beta" (oggi solo Strava) non è un
  // vero "roadmap, not yet live" — esiste un'anteprima privata (14/12/2026), con i
  // posti limitati dalla piattaforma esterna. Separato dal resto del
  // roadmap (feature non ancora iniziate) per non descriverlo come se non
  // funzionasse affatto oggi.
  const limitedBetaAndroid = ROADMAP_PROVIDERS_ANDROID.filter((p) => p.status === "limited-beta");
  const limitedBetaIos = ROADMAP_PROVIDERS_IOS.filter((p) => p.status === "limited-beta");
  const trueRoadmapAndroid = ROADMAP_PROVIDERS_ANDROID.filter((p) => p.status !== "limited-beta" && p.status !== "not-available");
  const trueRoadmapIos = ROADMAP_PROVIDERS_IOS.filter((p) => p.status !== "limited-beta" && p.status !== "not-available");
  if (trueRoadmapAndroid.length > 0) {
    lines.push(
      `- On the Android roadmap, not yet live: ${trueRoadmapAndroid.map((p) => `${p.name} (${p.status})`).join(", ")}.`,
    );
  }
  if (trueRoadmapIos.length > 0) {
    lines.push(
      `- On the iOS roadmap, not yet live: ${trueRoadmapIos.map((p) => `${p.name} (${p.status})`).join(", ")}.`,
    );
  }
  if (limitedBetaAndroid.length > 0 || limitedBetaIos.length > 0) {
    const names = [...new Set([...limitedBetaAndroid, ...limitedBetaIos].map((p) => p.name))];
    lines.push(
      `- Limited access (not a roadmap item, not fully live either): ${names.join(", ")}. Strava is a read-only private preview of the athlete's own recent activities, not a sync, and new connections are closed. HUAWEI Health is in testing on Android for people with FitMesh Pro: HUAWEI allows 100 people at most, and buying Pro does not guarantee a place.`,
    );
  }
  lines.push(
    "- Family Mesh (Mesh Famiglia): in development, not yet available on either platform today. No release date has been announced. Do not describe it as available, do not suggest it is imminent or name a timeframe, and do not describe privacy or data-sharing behavior for it, because none of that has shipped or been confirmed.",
  );
  lines.push(
    "- Privacy: no third-party analytics on health data, no advertising IDs collected.",
  );
  lines.push(
    `- Export / write-back status (see ${SITE_URL}/it/fitness-data-sync for the full matrix): Strava: read-only OAuth, used only for a private preview of the athlete's own recent activities inside the app. Strava data is not merged into dashboards, saved, uploaded, exported or used by AI features, and FitMesh does not send workouts to Strava. New connections are currently closed; never describe it as generally available or as a sync. TrainingPeaks (PAT + TCX dispatch), RideWithGPS (TCX dispatch), and the upload of exported workout files to Google Drive are implemented in the app but still in development: not yet verified end to end on a physical device. That workout file upload is a different feature from phone-to-phone sync through the user's own storage, whose status is given in the FitMesh Personal Cloud entry. Health Connect write-back on Android and Apple Health write-back on iOS are live, opt-in, and off by default: Android exports once when the toggle is activated, iOS re-exports after every successful sync. Never describe FitMesh as a general "bidirectional sync" or "universal bridge": direction is per integration.`,
  );
  lines.push(
    `- Export format status: health readings can be exported to JSON or CSV, recorded workouts to GPX or TCX. The full-history JSON does not require Pro; CSV, custom periods and workout files need FitMesh Pro, which the 14-day trial includes. FIT format export is not available.`,
  );
  lines.push("- How each device or app reaches FitMesh (same table as the Integrations page):");
  for (const row of CONNECTIONS) {
    lines.push(`  - ${row.names.map((n) => connectionName(n, "en")).join(", ")}: ${connectionSummary(row, "en")}`);
  }
  lines.push(`  - ${CONNECTIONS_COPY.limit.en}`);
  lines.push("  - Suunto: the direct connection is not available. Fitbit, Oura and Withings have no direct connection: they are read only indirectly via Health Connect or Apple Health.");
  lines.push("");

  lines.push("## What FitMesh Sync is NOT");
  lines.push("- Not a medical device, does not diagnose conditions, never replaces a physician.");
  lines.push("- Not a social network: no chat, no feed, no public profiles.");
  lines.push("- Not a location tracker: no GPS sharing, no geofencing, no \"find my family\" feature.");
  lines.push(
    "- Not a cloud-to-cloud bridge app: bridge apps replicate data between third-party services; FitMesh is a destination + in-app dashboard, reading via Health Connect on Android and via Apple Health (HealthKit) + direct Bluetooth on iOS.",
  );
  lines.push(
    "- Not a web dashboard service: the personal web dashboard is not available; all visualization and interaction is inside the app (Android and iOS).",
  );
  lines.push(
    "- Not a direct cloud integration for Fitbit, Oura, or Withings, and direct connections to Garmin and Polar are not open to everyone: those devices are read only indirectly via Health Connect or Apple Health where supported. Samsung Health is read directly on Android phones.",
  );
  lines.push(
    "- Not invite-only or access-gated: publicly downloadable today; \"Founder\" was a one-time launch pricing promotion (see Founder program section above), never a beta waitlist or an admission gate.",
  );

  return lines.join("\n") + "\n";
}

export function generateLlmsFullTxt(): string {
  const lines: string[] = [generateLlmsTxt().trimEnd(), ""];
  lines.push("## Platform-by-platform integration directory");
  for (const p of PROVIDERS) {
    const platforms = p.platforms?.join(", ") || "unspecified";
    lines.push(
      `- ${p.name} (/sync/${p.slug}): status=${p.status}; platforms=${platforms}; mechanism=${p.syncMechanism ?? "unspecified"}`,
    );
  }
  lines.push("");
  lines.push("## Core guides and comparisons");
  lines.push(`- [Health Connect troubleshooting (EN)](${SITE_URL}/en/blog/health-connect-not-syncing)`);
  lines.push(`- [Garmin to Samsung Health guide (EN)](${SITE_URL}/en/blog/sync-garmin-samsung-health-guide)`);
  lines.push(`- [Export Garmin data guide (EN)](${SITE_URL}/en/blog/export-garmin-data)`);
  lines.push(`- [Google Health vs Google Fit (EN)](${SITE_URL}/en/blog/google-health-replaces-google-fit)`);
  lines.push(`- [FitMesh Sync vs alternatives (EN)](${SITE_URL}/en/blog/fitmesh-sync-vs-alternatives)`);
  lines.push(`- [Huawei Health and Health Connect (EN)](${SITE_URL}/en/blog/huawei-health-health-connect-sync)`);
  lines.push(`- [Colmi Ring guide (IT)](${SITE_URL}/it/blog/colmi-ring-fitmesh) / [EN](${SITE_URL}/en/blog/colmi-ring-app-data-dashboard)`);
  return lines.join("\n") + "\n";
}
