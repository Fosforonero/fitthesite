import type { MetadataRoute } from "next";
import { locales, type Locale } from "@/lib/i18n";
import { PROVIDERS } from "@/lib/providers/data";
import { PROVIDER_MODELS } from "@/lib/providers/models";
import type { BlogPost } from "@/lib/blog/types";
import { LANDING_PAGES } from "@/lib/landing/data";
import { isLandingVariantIndexable } from "@/lib/landing/indexability";
import { localizedBlogSlug, localizedLandingSlug } from "@/lib/blog/slug-i18n";
import { isBlogVariantIndexable } from "@/lib/blog/indexability";
import {
  isProviderVariantIndexable,
  isProviderModelVariantIndexable,
} from "@/lib/providers/indexability";
import {
  HOME_COMPLETE_LOCALES,
  ABOUT_TRANSLATED_LOCALES,
  PRESS_COMPLETE_LOCALES,
  FAMIGLIA_COMPLETE_LOCALES,
  ROADMAP_COMPLETE_LOCALES,
  FITNESS_DATA_SYNC_COMPLETE_LOCALES,
} from "@/lib/content/static-page-locales";
import { LABS_LOCALES, liveLabsTools, localizedLabsSlug } from "@/lib/labs/registry";
import { isPricingLocale } from "@/lib/content/pricing-page-copy";
import { SITE_URL as BASE } from "@/lib/product-facts";

/**
 * Pure builder shared between `app/sitemap.ts` (Next.js metadata route +
 * optional Payload CMS merge) and `scripts/generate-static-sitemaps.ts`
 * (pre-build static XML written into `public/` with zero RSC headers).
 */
export function buildSitemapEntries(blogPosts: BlogPost[]): MetadataRoute.Sitemap {
  const routes: Array<{
    path: string;
    lastModified?: Date;
    localized?: (lc: Locale) => string;
    indexableLocales?: (lc: Locale) => boolean;
    xDefaultLocale?: Locale;
  }> = [
    { path: "", indexableLocales: (lc) => HOME_COMPLETE_LOCALES.includes(lc) },
    { path: "/about", indexableLocales: (lc) => ABOUT_TRANSLATED_LOCALES.includes(lc) },
    { path: "/press", indexableLocales: (lc) => PRESS_COMPLETE_LOCALES.includes(lc) },
    { path: "/famiglia", indexableLocales: (lc) => FAMIGLIA_COMPLETE_LOCALES.includes(lc) },
    { path: "/integrations" },
    { path: "/ai" },
    { path: "/roadmap", indexableLocales: (lc) => ROADMAP_COMPLETE_LOCALES.includes(lc) },
    { path: "/fitness-data-sync", indexableLocales: (lc) => FITNESS_DATA_SYNC_COMPLETE_LOCALES.includes(lc) },
    { path: "/labs", indexableLocales: (lc) => LABS_LOCALES.includes(lc), xDefaultLocale: "en" },
    { path: "/blog" },
    { path: "/novita" },
    { path: "/support" },
    { path: "/support/health-connect", indexableLocales: (lc) => lc === "it" || lc === "en" },
    { path: "/support/primo-sync", indexableLocales: (lc) => lc === "it" || lc === "en" },
    { path: "/pricing", indexableLocales: (lc) => isPricingLocale(lc) },
    { path: "/privacy" },
    { path: "/terms" },
    { path: "/cookies" },
    { path: "/imprint" },
  ];

  for (const tool of liveLabsTools()) {
    routes.push({
      path: `/labs/${tool.key}`,
      localized: (lc) => `/labs/${localizedLabsSlug(tool, lc as "it" | "en")}`,
      indexableLocales: (lc) => LABS_LOCALES.includes(lc),
      xDefaultLocale: "en",
    });
  }

  for (const p of PROVIDERS) {
    routes.push({
      path: `/sync/${p.slug}`,
      indexableLocales: (lc) => isProviderVariantIndexable(p, lc),
    });
  }

  for (const [providerSlug, models] of Object.entries(PROVIDER_MODELS)) {
    for (const m of models) {
      routes.push({
        path: `/sync/${providerSlug}/${m.slug}`,
        indexableLocales: (lc) => isProviderModelVariantIndexable(m, lc, providerSlug),
      });
    }
  }

  for (const p of blogPosts) {
    routes.push({
      path: `/blog/${p.slug}`,
      localized: (lc) => `/blog/${localizedBlogSlug(p.slug, lc)}`,
      lastModified: new Date(p.updatedAt),
      indexableLocales: (lc) => isBlogVariantIndexable(p, lc),
    });
  }

  for (const lp of LANDING_PAGES) {
    routes.push({
      path: `/lp/${lp.slug}`,
      localized: (lc) => `/lp/${localizedLandingSlug(lp.slug, lc)}`,
      lastModified: new Date(lp.updatedAt),
      indexableLocales: (lc) => isLandingVariantIndexable(lp, lc),
    });
  }

  const entries: MetadataRoute.Sitemap = [];
  for (const r of routes) {
    const pathFor = (lc: Locale) => (r.localized ? r.localized(lc) : r.path);
    const langs = locales.filter((lc) =>
      r.indexableLocales ? r.indexableLocales(lc) : true,
    );
    for (const lc of langs) {
      entries.push({
        url: `${BASE}/${lc}${pathFor(lc)}`,
        ...(r.lastModified && { lastModified: r.lastModified }),
        alternates: {
          languages: Object.fromEntries([
            ...langs.map((l) => [l, `${BASE}/${l}${pathFor(l)}`]),
            ["x-default", `${BASE}/${r.xDefaultLocale ?? "it"}${pathFor(r.xDefaultLocale ?? "it")}`],
          ]),
        },
      });
    }
  }

  entries.push({ url: `${BASE}/delete-account` });

  return entries;
}

export const SITEMAP_SECTIONS = ["core", "blog", "lp", "providers"] as const;
export type SitemapSection = (typeof SITEMAP_SECTIONS)[number];

export function isSitemapSection(value: string): value is SitemapSection {
  return (SITEMAP_SECTIONS as readonly string[]).includes(value);
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function classifyUrl(url: string): SitemapSection {
  if (url.includes("/blog/") || url.endsWith("/blog")) return "blog";
  if (url.includes("/lp/")) return "lp";
  if (url.includes("/sync/")) return "providers";
  return "core";
}

export function partitionSitemapEntries(
  entries: MetadataRoute.Sitemap,
): Record<SitemapSection, MetadataRoute.Sitemap> {
  const buckets: Record<SitemapSection, MetadataRoute.Sitemap> = {
    core: [],
    blog: [],
    lp: [],
    providers: [],
  };
  for (const entry of entries) {
    buckets[classifyUrl(entry.url)].push(entry);
  }
  return buckets;
}

export function renderSitemapIndexXml(): string {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ];
  for (const section of SITEMAP_SECTIONS) {
    lines.push("  <sitemap>");
    lines.push(`    <loc>${escapeXml(`${BASE}/sitemaps/${section}.xml`)}</loc>`);
    lines.push("  </sitemap>");
  }
  lines.push("</sitemapindex>");
  return lines.join("\n") + "\n";
}

export function renderUrlsetXml(entries: MetadataRoute.Sitemap): string {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
  ];
  for (const entry of entries) {
    lines.push("  <url>");
    lines.push(`    <loc>${escapeXml(entry.url)}</loc>`);
    if (entry.lastModified) {
      const iso =
        entry.lastModified instanceof Date
          ? entry.lastModified.toISOString()
          : String(entry.lastModified);
      lines.push(`    <lastmod>${escapeXml(iso)}</lastmod>`);
    }
    const langs = entry.alternates?.languages;
    if (langs) {
      for (const [hreflang, href] of Object.entries(langs)) {
        if (!href) continue;
        lines.push(
          `    <xhtml:link rel="alternate" hreflang="${escapeXml(hreflang)}" href="${escapeXml(href)}" />`,
        );
      }
    }
    lines.push("  </url>");
  }
  lines.push("</urlset>");
  return lines.join("\n") + "\n";
}
