import type { MetadataRoute } from "next";
import sitemap from "@/app/sitemap";
import { SITE_URL } from "@/lib/product-facts";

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

export async function partitionSitemap(): Promise<
  Record<SitemapSection, MetadataRoute.Sitemap>
> {
  const entries = await sitemap();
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
    lines.push(`    <loc>${escapeXml(`${SITE_URL}/sitemaps/${section}.xml`)}</loc>`);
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
