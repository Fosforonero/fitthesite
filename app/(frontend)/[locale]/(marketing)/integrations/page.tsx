import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { JsonLd } from "@/components/seo/JsonLd";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { locales, type Locale, ogLocale, localeAlternates } from "@/lib/i18n";
import { getBlogPostBySlug } from "@/lib/blog/payload-source";
import { blogLinkHref } from "@/lib/blog/indexability";
import { providerLinkHref } from "@/lib/providers/indexability";
import { FITNESS_DATA_SYNC_COMPLETE_LOCALES } from "@/lib/content/static-page-locales";
import { PROVIDERS } from "@/lib/providers/data";
import {
  CONNECTIONS,
  CONNECTIONS_COPY,
  connectionName,
  connectionSummary,
} from "@/lib/integrations/connections";
import { ConnectionsTable } from "@/components/integrations/ConnectionsTable";
import StoreButtonsRow from "@/components/StoreButtonsRow";
import { PriceChangeNotice } from "@/components/price-change/PriceChangeNotice";
import { CTA_PLACEMENTS, TARGET_TYPES } from "@/lib/analytics/cta";
import { PRICING_NAV_LABEL, resolvePricingLocale } from "@/lib/content/pricing-page-copy";
import { SITE_URL } from "@/lib/product-facts";
import { schemaLanguage } from "@/lib/seo/schema-language";
import { CompatibilitySection } from "@/components/compatibility/CompatibilitySection";
import type { SupportedMatrixLocale } from "@/lib/compatibility/glossary-data";

const isMatrixLocale = (locale: string): locale is SupportedMatrixLocale =>
  ["it", "en", "de", "fr"].includes(locale);

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!locales.includes(locale as Locale)) return {};
  const lc = locale as Locale;

  const title = CONNECTIONS_COPY.metaTitle[lc];
  const description = CONNECTIONS_COPY.metaDescription[lc];

  const path = `/${lc}/integrations`;
  return {
    title,
    description,
    alternates: {
      canonical: `${SITE_URL}${path}`,
      languages: localeAlternates((l) => `${SITE_URL}/${l}/integrations`),
    },
    openGraph: {
      type: "website",
      url: `${SITE_URL}${path}`,
      title,
      description,
      siteName: "FitMesh Sync",
      locale: ogLocale[lc],
      alternateLocale: locales.filter((l) => l !== lc).map((l) => ogLocale[l]),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

export default async function IntegrationsHub({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!locales.includes(locale as Locale)) notFound();
  const lc = locale as Locale;
  const t = (it: string, en: string, es?: string, de?: string, pt?: string, fr?: string, nl?: string, ja?: string, ko?: string) =>
    lc === "it" ? it : lc === "es" ? (es ?? en) : lc === "de" ? (de ?? en) : lc === "pt" ? (pt ?? en) : lc === "fr" ? (fr ?? en) : lc === "nl" ? (nl ?? en) : lc === "ja" ? (ja ?? en) : lc === "ko" ? (ko ?? en) : en;
  // Sprint P0.13 (MICRO-GATE P0.13A): entrambi i link sotto erano hardcoded
  // (localizedBlogSlug + template literal diretto), trovati dal crawl
  // esaustivo con centinaia di anchor verso varianti noindex/404. Stesso
  // pattern lc-diretto→EN-fallback→nascondi già usato altrove in P0.13.
  const guidaPost = await getBlogPostBySlug("guida-sync-wearable-2026");
  const guidaHref = guidaPost ? blogLinkHref(guidaPost, lc) : null;
  const fitnessDataSyncHref = FITNESS_DATA_SYNC_COMPLETE_LOCALES.includes(lc)
    ? `/${lc}/fitness-data-sync`
    : "/en/fitness-data-sync";
  // Filter out providers hidden from promotional visibility
  const visibleProviders = PROVIDERS.filter((p) => p.promotionalVisibility !== false);

  // CollectionPage JSON-LD listing every integration
  const collectionLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: CONNECTIONS_COPY.heading[lc],
    description: CONNECTIONS_COPY.intro[lc],
    url: `${SITE_URL}/${lc}/integrations`,
    inLanguage: schemaLanguage(lc),
    // P0.16 (bug): prima mappava PROVIDERS incondizionatamente, citando come
    // url la pagina /{lc}/sync/{slug} anche quando NON e' indicizzabile per
    // lc — su sv/da/no/fi (nessun provider tradotto) le 17 entry puntavano
    // TUTTE a pagine noindex. Fix: stessa fonte di verita' e stesso fallback
    // EN gia' usati dai link visibili in pagina (providerLinkHref); se
    // nemmeno l'EN e' indicizzabile, il provider e' escluso invece di
    // puntare a una pagina morta.
    //
    // P0.16-B (rimodellazione): il tipo era SoftwareApplication, ma questi
    // 17 nodi per pagina non hanno mai avuto `offers.price` (required) ne'
    // aggregateRating/review (required) — la stessa app ripetuta 17 volte
    // con un nome diverso, senza nessuna delle proprieta' che la
    // renderebbero un'entita' SoftwareApplication valida per il rich
    // result. WebPage rappresenta esattamente cio' che ogni entry e'
    // davvero: un link a una pagina reale del sito, nome + url, senza
    // inventare un tipo "applicazione" incompleto per farlo.
    hasPart: visibleProviders.map((p) => {
      const href = providerLinkHref(p, lc);
      if (!href) return null;
      return {
        "@type": "WebPage",
        name: `FitMesh Sync: ${p.name}`,
        url: `${SITE_URL}${href}`,
      };
    }).filter((entry): entry is NonNullable<typeof entry> => entry !== null),
    // Una voce per riga della tabella visibile, con lo stesso testo.
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: CONNECTIONS.length,
      itemListElement: CONNECTIONS.map((row, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: row.names.map((n) => connectionName(n, lc)).join(", "),
        description: connectionSummary(row, lc),
        url: `${SITE_URL}/${lc}/integrations#${row.id}`,
      })),
    },
  };

  return (
    <>
      <JsonLd data={collectionLd} />
      <Breadcrumbs
        items={[{ name: t("Integrazioni", "Integrations", "Integraciones", "Integrationen", "Integrações", "Intégrations", "Integraties", "連携", "연동"), path: `/${lc}/integrations` }]}
        locale={lc}
      />

      {/* Risposta subito: titolo, due frasi, tabella. */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 sm:pt-20 pb-16">
        <h1
          id="dispositivi"
          className="max-w-3xl font-display text-display-xl font-semibold tracking-tightest text-text-primary text-balance"
        >
          {CONNECTIONS_COPY.heading[lc]}
        </h1>
        <p className="mt-6 max-w-[68ch] text-lg text-text-secondary leading-relaxed">
          {CONNECTIONS_COPY.intro[lc]}
        </p>
        <div className="mt-12">
          <ConnectionsTable locale={lc} captionId="dispositivi" />
        </div>
        <p className="mt-6 max-w-[70ch] text-sm leading-relaxed text-text-secondary">
          {CONNECTIONS_COPY.limit[lc]}
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
          <StoreButtonsRow locale={lc} ctaLocation={CTA_PLACEMENTS.integrationsTable} />
          <Link
            href={`/${resolvePricingLocale(lc)}/pricing`}
            data-cta-id={`${CTA_PLACEMENTS.integrationsTable}__pricing`}
            data-cta-placement={CTA_PLACEMENTS.integrationsTable}
            data-cta-target-type={TARGET_TYPES.internalLanding}
            className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-aqua underline underline-offset-4 hover:text-brand-green"
          >
            {PRICING_NAV_LABEL[lc]}
            {resolvePricingLocale(lc) !== lc && " (EN)"}
          </Link>
        </div>
        <PriceChangeNotice locale={lc} variant="short" className="mt-8 max-w-2xl" />
      </section>

      {/* COMPATIBILITY MATRIX & ESSENTIAL GLOSSARY (IT, EN, DE, FR only) */}
      {isMatrixLocale(lc) && <CompatibilitySection locale={lc} />}

      {/* HEALTH CONNECT NOTE */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-12">
        <div className="rounded-card border border-divider bg-gradient-to-br from-bg-card to-bg-secondary p-8 sm:p-12">
          <h2 className="mt-3 font-display text-2xl font-semibold text-text-primary max-w-2xl">
            {t(
              "Hai un altro brand? Probabilmente funziona già.",
              "Got another brand? It likely already works.",
              "¿Tienes otra marca? Probablemente ya funciona.",
              "Hast du eine andere Marke? Es funktioniert wahrscheinlich bereits.",
              "Tem outra marca? Provavelmente já funciona.",
              "Vous avez une autre marque ? Ça fonctionne probablement déjà.",
              "Heb je een ander merk? Het werkt waarschijnlijk al.",
              "別のブランドをお持ちですか？おそらくすでに動作します。",
              "다른 브랜드를 갖고 계신가요? 아마 이미 작동할 겁니다.",
            )}
          </h2>
          <p className="mt-4 text-text-secondary max-w-2xl leading-relaxed">
            {t(
              "I dispositivi che sincronizzano con Health Connect (Android) o Apple Salute (iOS) sono leggibili da FitMesh, tra cui Mobvoi, OnePlus Health, Zepp / Amazfit, Coros, Withings, Garmin Connect e Polar Flow. FitMesh legge i dati supportati direttamente dal bridge di sistema configurato sul telefono.",
              "Devices that sync with Health Connect (Android) or Apple Health (iOS) can be read by FitMesh, including Mobvoi, OnePlus Health, Zepp / Amazfit, Coros, Withings, Garmin Connect, and Polar Flow. FitMesh reads supported data directly from the configured system bridge on your phone.",
              "Los dispositivos que sincronizan con Health Connect (Android) o Apple Health (iOS) son compatibles con FitMesh, incluidos Mobvoi, OnePlus Health, Zepp / Amazfit, Coros, Withings, Garmin Connect y Polar Flow. FitMesh lee los datos compatibles directamente desde el puente del sistema en tu teléfono.",
              "Geräte, die mit Health Connect (Android) oder Apple Health (iOS) synchronisieren, können von FitMesh ausgelesen werden, darunter Mobvoi, OnePlus Health, Zepp / Amazfit, Coros, Withings, Garmin Connect und Polar Flow. FitMesh liest die unterstützten Daten direkt aus der auf dem Smartphone konfigurierten Systembrücke.",
              "Os dispositivos que sincronizam com o Health Connect (Android) ou Apple Health (iOS) podem ser lidos pelo FitMesh, incluindo Mobvoi, OnePlus Health, Zepp / Amazfit, Coros, Withings, Garmin Connect e Polar Flow. O FitMesh lê os dados suportados diretamente da ponte do sistema configurada no telefone.",
              "Les appareils qui se synchronisent avec Health Connect (Android) ou Apple Santé (iOS) peuvent être lus par FitMesh, notamment Mobvoi, OnePlus Health, Zepp / Amazfit, Coros, Withings, Garmin Connect et Polar Flow. FitMesh lit les données prises en charge directement depuis la passerelle système configurée sur le téléphone.",
              "Apparaten die synchroniseren met Health Connect (Android) of Apple Gezondheid (iOS) kunnen worden uitgelezen door FitMesh, waaronder Mobvoi, OnePlus Health, Zepp / Amazfit, Coros, Withings, Garmin Connect en Polar Flow. FitMesh leest ondersteunde gegevens direct uit de systeemkoppeling op je telefoon.",
              "Health Connect（Android）またはAppleヘルスケア（iOS）と同期するデバイス（Mobvoi、OnePlus Health、Zepp / Amazfit、Coros、Withings、Garmin Connect、Polar Flowなど）のデータをFitMeshで読み取ることができます。FitMeshは端末上のシステムブリッジから直接対応データを読み取ります。",
              "Health Connect(Android) 또는 Apple 건강(iOS)과 동기화되는 기기(Mobvoi, OnePlus Health, Zepp / Amazfit, Coros, Withings, Garmin Connect, Polar Flow 등)의 데이터를 FitMesh에서 읽을 수 있습니다. FitMesh는 휴대전화의 시스템 브리지에서 직접 지원 데이터를 읽어옵니다.",
            )}
          </p>
          <div className="mt-6 flex flex-wrap gap-x-8 gap-y-3">
            {guidaHref && (
              <Link
                href={guidaHref}
                className="inline-flex items-center gap-1.5 text-sm text-brand-aqua hover:text-brand-green transition group"
              >
                {t(
                  "Approfondisci nella guida completa al sync wearable",
                  "Read the complete guide to wearable sync",
                  "Lee la guía completa de sincronización de wearables",
                  "Lies den vollständigen Leitfaden zur Wearable-Synchronisierung",
                  "Leia o guia completo de sincronização de wearables",
                  "Consultez le guide complet de synchronisation des wearables",
                  "Lees de complete gids voor wearable sync",
                  "ウェアラブルsyncの完全ガイドを読む",
                  "웨어러블 동기화 전체 가이드 읽기",
                )}
                <span className="transition-transform group-hover:translate-x-1">→</span>
              </Link>
            )}
            <Link
              href={fitnessDataSyncHref}
              className="inline-flex items-center gap-1.5 text-sm text-brand-aqua hover:text-brand-green transition group"
            >
              {t(
                "Vedi cosa è live, read-only o ancora in sviluppo",
                "See what's live, read-only, or still in development",
                "Mira qué está en vivo, es solo lectura o sigue en desarrollo",
                "Sieh nach, was live, schreibgeschützt oder noch in Entwicklung ist",
                "Veja o que está ativo, somente leitura ou ainda em desenvolvimento",
                "Découvrez ce qui est disponible, en lecture seule ou encore en développement",
                "Bekijk wat live, alleen-lezen of nog in ontwikkeling is",
                "何がライブで、読み取り専用で、まだ開発中かを確認",
                "무엇이 라이브인지, 읽기 전용인지, 아직 개발 중인지 확인하기",
              )}
              <span className="transition-transform group-hover:translate-x-1">→</span>
            </Link>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="max-w-3xl mx-auto px-4 sm:px-6 pt-4 pb-20 text-center">
        <h2 className="font-display text-display font-semibold tracking-tightest text-text-primary">
          {t("Manca la tua integrazione?", "Missing your integration?", "¿Falta tu integración?", "Fehlt deine Integration?", "Falta a sua integração?", "Votre intégration manque ?", "Mist jouw integratie?", "連携が見つかりませんか？", "연동이 없나요?")}
        </h2>
        <p className="mt-4 text-text-secondary max-w-xl mx-auto">
          {t(
            "Scrivici quale integrazione ti serve: diamo priorità a quelle più richieste.",
            "Tell us which integration you need: we prioritize the most requested ones.",
            "Cuéntanos qué integración necesitas: damos prioridad a las más solicitadas.",
            "Schreib uns, welche Integration du brauchst: Wir priorisieren die meistgefragten.",
            "Diga-nos qual integração você precisa: priorizamos as mais solicitadas.",
            "Dites-nous quelle intégration vous souhaitez : nous priorisons les plus demandées.",
            "Laat ons weten welke integratie je nodig hebt: wij geven prioriteit aan de meest gevraagde.",
            "必要な連携をお知らせください：最もリクエストの多いものを優先します。",
            "필요한 연동을 알려주세요: 가장 많이 요청된 것을 우선 개발합니다.",
          )}
        </p>
        <div className="mt-8 flex justify-center">
          <a
            href="mailto:hello@fitmesh.fit?subject=Integration%20request"
            className="inline-flex items-center px-6 py-3 rounded-pill btn-cta text-sm font-semibold"
          >
            {t("Richiedi un'integrazione", "Request an integration", "Solicitar una integración", "Integration anfragen", "Solicitar uma integração", "Demander une intégration", "Integratie aanvragen", "連携をリクエスト", "연동 요청")}
          </a>
        </div>
      </section>
    </>
  );
}
