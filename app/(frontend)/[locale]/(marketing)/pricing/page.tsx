import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { JsonLd } from "@/components/seo/JsonLd";
import { PriceChangeNotice } from "@/components/price-change/PriceChangeNotice";
import StoreButtonsRow from "@/components/StoreButtonsRow";
import { CTA_PLACEMENTS } from "@/lib/analytics/cta";
import { localizedLandingSlug } from "@/lib/blog/slug-i18n";
import {
  PRICING_LOCALES,
  PRICING_PAGE_COPY,
  isPricingLocale,
  type PricingLocale,
} from "@/lib/content/pricing-page-copy";
import { ogLocale } from "@/lib/i18n";
import { SITE_URL } from "@/lib/product-facts";
import { schemaLanguage } from "@/lib/seo/schema-language";

export const dynamic = "force-static";

export function generateStaticParams() {
  return PRICING_LOCALES.map((locale) => ({ locale }));
}

function pricingAlternates(): Record<string, string> {
  const langs: Record<string, string> = {};
  for (const lc of PRICING_LOCALES) {
    langs[lc] = `${SITE_URL}/${lc}/pricing`;
  }
  langs["x-default"] = `${SITE_URL}/it/pricing`;
  return langs;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isPricingLocale(locale)) {
    notFound();
  }
  const lc: PricingLocale = locale;
  const copy = PRICING_PAGE_COPY[lc];
  const canonicalUrl = `${SITE_URL}/${lc}/pricing`;

  return {
    title: copy.metaTitle,
    description: copy.metaDescription,
    alternates: {
      canonical: canonicalUrl,
      languages: pricingAlternates(),
    },
    openGraph: {
      type: "website",
      url: canonicalUrl,
      title: copy.metaTitle,
      description: copy.metaDescription,
      siteName: "FitMesh Sync",
      locale: ogLocale[lc],
      alternateLocale: PRICING_LOCALES.filter((l) => l !== lc).map((l) => ogLocale[l]),
    },
    twitter: {
      card: "summary",
      title: copy.metaTitle,
      description: copy.metaDescription,
    },
  };
}

export default async function PricingPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isPricingLocale(locale)) {
    notFound();
  }
  const lc: PricingLocale = locale;
  const copy = PRICING_PAGE_COPY[lc];

  // /support/health-connect e /support/primo-sync sono indicizzate solo in it/en.
  const supportLocale = lc === "it" ? "it" : "en";
  const trialLandingHref = `/${lc}/lp/${localizedLandingSlug("prova-fitmesh-pro", lc)}`;

  const breadcrumbsItems = [
    { name: copy.breadcrumb, path: `/${lc}/pricing` },
  ];

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: schemaLanguage(lc),
    mainEntity: copy.faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: f.a,
      },
    })),
  };

  const webPageJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: copy.h1,
    url: `${SITE_URL}/${lc}/pricing`,
    description: copy.metaDescription,
    inLanguage: schemaLanguage(lc),
    isPartOf: {
      "@type": "WebSite",
      name: "FitMesh Sync",
      url: SITE_URL,
    },
  };

  return (
    <>
      <JsonLd data={webPageJsonLd} />
      <JsonLd data={faqJsonLd} />

      <div className="min-h-screen px-4 sm:px-6 py-12 max-w-5xl mx-auto">
        <Breadcrumbs items={breadcrumbsItems} locale={lc} />

        {/* Hero Section */}
        <header className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium bg-brand-aqua/10 text-brand-aqua border border-brand-aqua/20 mb-4">
            <span>{copy.badge}</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-text-primary mb-3">
            {copy.h1}
          </h1>
          <p className="text-xl font-medium text-brand-aqua mb-4">
            {copy.subtitle}
          </p>
          <p className="text-lg text-text-secondary leading-relaxed mb-6">
            {copy.intro}
          </p>
          <div className="flex justify-center">
            <StoreButtonsRow locale={lc} ctaLocation={CTA_PLACEMENTS.pricingHero} />
          </div>
        </header>

        <PriceChangeNotice locale={lc} className="max-w-3xl mx-auto mb-10" />

        {/* Pricing Cards */}
        <section aria-labelledby="plans-heading" className="mb-16">
          <h2 id="plans-heading" className="sr-only">
            {copy.plansHeadingSr}
          </h2>
          <div className="grid md:grid-cols-2 gap-8 items-stretch">
            {/* Card Android */}
            <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-8 flex flex-col justify-between relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 rounded-full blur-2xl pointer-events-none" />
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="text-sm font-semibold tracking-wider uppercase text-emerald-400">
                    {copy.androidBadge}
                  </span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-white/5 text-text-muted border border-white/10">
                    {copy.androidStore}
                  </span>
                </div>
                <h3 className="text-2xl font-bold text-text-primary mb-2">
                  {copy.androidHeading}
                </h3>
                <p className="text-sm text-text-secondary mb-6">
                  {copy.androidSub}
                </p>

                <div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.06] mb-6">
                  <div className="text-xs text-text-muted uppercase tracking-wider mb-1">
                    {copy.androidRateLabel}
                  </div>
                  <div className="text-base font-semibold text-text-primary">
                    {copy.androidRateValue}
                  </div>
                  <p className="text-xs text-text-secondary mt-1">
                    {copy.androidRateNote}
                  </p>
                </div>

                <ul className="space-y-3 text-sm text-text-secondary mb-8">
                  {copy.androidFeatures.map((feat, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <span className="text-brand-aqua font-bold" aria-hidden="true">✓</span>
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <StoreButtonsRow
                  locale={lc}
                  platforms={["android"]}
                  ctaLocation={CTA_PLACEMENTS.pricingAndroidCard}
                  className="justify-center mb-4"
                />
                <Link
                  href={`/${supportLocale}/support/health-connect`}
                  className="block text-center text-xs text-text-muted hover:text-text-primary transition underline underline-offset-4"
                >
                  {copy.androidSupportLink}
                </Link>
              </div>
            </div>

            {/* Card iPhone */}
            <div className="rounded-2xl border border-brand-aqua/30 bg-white/[0.02] p-8 flex flex-col justify-between relative overflow-hidden shadow-[0_0_30px_rgba(33,230,193,0.05)]">
              <div className="absolute top-0 right-0 w-32 h-32 bg-brand-aqua/10 rounded-full blur-2xl pointer-events-none" />
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="text-sm font-semibold tracking-wider uppercase text-brand-aqua">
                    {copy.iosBadge}
                  </span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-brand-aqua/10 text-brand-aqua border border-brand-aqua/20">
                    {copy.iosStore}
                  </span>
                </div>
                <h3 className="text-2xl font-bold text-text-primary mb-2">
                  {copy.iosHeading}
                </h3>
                <p className="text-sm text-text-secondary mb-6">
                  {copy.iosSub}
                </p>

                <div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.06] mb-6">
                  <div className="text-xs text-text-muted uppercase tracking-wider mb-1">
                    {copy.iosRateLabel}
                  </div>
                  <div className="text-base font-semibold text-text-primary">
                    {copy.iosRateValue}
                  </div>
                  <p className="text-xs text-text-secondary mt-1">
                    {copy.iosRateNote}
                  </p>
                </div>

                <ul className="space-y-3 text-sm text-text-secondary mb-8">
                  {copy.iosFeatures.map((feat, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <span className="text-brand-aqua font-bold" aria-hidden="true">✓</span>
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <StoreButtonsRow
                  locale={lc}
                  platforms={["ios"]}
                  ctaLocation={CTA_PLACEMENTS.pricingIosCard}
                  className="justify-center mb-4"
                />
                <Link
                  href={`/${supportLocale}/support/primo-sync`}
                  className="block text-center text-xs text-text-muted hover:text-text-primary transition underline underline-offset-4"
                >
                  {copy.iosSupportLink}
                </Link>
              </div>
            </div>
          </div>

          <div className="mt-6 text-center text-xs text-text-muted">
            <p>{copy.taxNote}</p>
          </div>
        </section>

        {/* Funnel 3-step: Download -> Trial 14gg -> Pro */}
        <section aria-labelledby="how-it-works-heading" className="mb-16">
          <div className="text-center max-w-2xl mx-auto mb-8">
            <h2 id="how-it-works-heading" className="text-2xl font-bold text-text-primary mb-2">
              {copy.howItWorksHeading}
            </h2>
            <p className="text-sm text-text-secondary">
              {copy.howItWorksSub}
            </p>
          </div>
          <div className="grid md:grid-cols-3 gap-5">
            {copy.howItWorksSteps.map((s) => (
              <div
                key={s.step}
                className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-6"
              >
                <span className="inline-block text-xs font-mono font-semibold text-brand-aqua mb-2">
                  {s.step}
                </span>
                <h3 className="text-base font-semibold text-text-primary mb-2">
                  {s.title}
                </h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  {s.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Quick Comparison Table */}
        <section aria-labelledby="comparison-heading" className="mb-16">
          <h2 id="comparison-heading" className="text-2xl font-bold text-text-primary text-center mb-6">
            {copy.comparisonHeading}
          </h2>
          <div className="overflow-x-auto rounded-2xl border border-white/[0.08] bg-white/[0.02]">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-white/[0.08]">
                  {copy.comparisonHeaders.map((h, i) => (
                    <th
                      key={i}
                      className="py-3.5 px-4 font-semibold text-text-primary whitespace-nowrap"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {copy.comparisonRows.map((row, idx) => (
                  <tr key={idx} className="border-b border-white/[0.05] last:border-b-0">
                    <th scope="row" className="py-3.5 px-4 font-medium text-text-primary align-top">
                      {row.label}
                    </th>
                    <td className="py-3.5 px-4 text-text-secondary align-top">{row.trial}</td>
                    <td className="py-3.5 px-4 text-text-secondary align-top">{row.sub6m}</td>
                    <td className="py-3.5 px-4 text-text-secondary align-top">{row.lifetime}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Product Truth & Commitments Banner */}
        <section aria-labelledby="guarantees-heading" className="rounded-2xl border border-white/[0.08] bg-white/[0.015] p-8 mb-16">
          <h2 id="guarantees-heading" className="text-xl font-bold text-text-primary mb-4">
            {copy.includedHeading}
          </h2>
          <div className="grid sm:grid-cols-2 gap-6 text-sm text-text-secondary">
            <div>
              <h3 className="font-semibold text-text-primary mb-1">
                {copy.noLockInTitle}
              </h3>
              <p className="leading-relaxed">{copy.noLockInBody}</p>
            </div>
            <div>
              <h3 className="font-semibold text-text-primary mb-1">
                {copy.privacyTitle}
              </h3>
              <p className="leading-relaxed">{copy.privacyBody}</p>
            </div>
          </div>
        </section>

        {/* FAQs */}
        <section aria-labelledby="faq-heading" className="mb-16">
          <h2 id="faq-heading" className="text-2xl font-bold text-text-primary text-center mb-10">
            {copy.faqsHeading}
          </h2>
          <div className="space-y-6 max-w-3xl mx-auto">
            {copy.faqs.map((faq, idx) => (
              <div key={idx} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-6">
                <h3 className="font-semibold text-text-primary text-base mb-2">
                  {faq.q}
                </h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  {faq.a}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Bottom Conversion Callout */}
        <section className="rounded-2xl border border-brand-aqua/25 bg-gradient-to-br from-brand-aqua/10 to-brand-green/5 p-8 text-center mb-16">
          <h2 className="text-2xl font-bold text-text-primary mb-3">
            {copy.bottomCtaHeading}
          </h2>
          <p className="text-sm sm:text-base text-text-secondary max-w-xl mx-auto mb-6 leading-relaxed">
            {copy.bottomCtaBody}
          </p>
          <div className="flex justify-center mb-4">
            <StoreButtonsRow
              locale={lc}
              ctaLocation={CTA_PLACEMENTS.pricingFinalCta}
              className="justify-center"
            />
          </div>
          <Link
            href={trialLandingHref}
            className="text-xs text-brand-aqua hover:underline underline-offset-4"
          >
            {copy.bottomCtaSecondary}
          </Link>
        </section>

        {/* Contact and Support Hub Link */}
        <footer className="text-center py-8 border-t border-white/[0.06]">
          <p className="text-sm text-text-muted mb-4">
            {copy.footerPrompt}
          </p>
          <div className="flex flex-wrap justify-center gap-4 text-sm font-medium">
            <Link
              href={`/${lc}/support`}
              className="text-brand-aqua hover:underline underline-offset-4"
            >
              {copy.footerSupport}
            </Link>
            <span className="text-white/20" aria-hidden="true">•</span>
            <Link
              href={`/${supportLocale}/support/primo-sync`}
              className="text-brand-aqua hover:underline underline-offset-4"
            >
              {copy.footerFirstSync}
            </Link>
            <span className="text-white/20" aria-hidden="true">•</span>
            <a
              href="mailto:support@fitmesh.fit"
              className="text-text-secondary hover:text-text-primary transition"
            >
              support@fitmesh.fit
            </a>
          </div>
        </footer>
      </div>
    </>
  );
}
