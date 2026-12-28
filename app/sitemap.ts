import type { MetadataRoute } from "next";
import { getBlogPosts } from "@/lib/blog/payload-source";
import { buildSitemapEntries } from "@/lib/seo/sitemap-entries";

/**
 * Sitemap multi-locale con hreflang alternates per ogni URL.
 * La costruzione pura sta in `lib/seo/sitemap-entries.ts` cosi' anche lo
 * script pre-build `scripts/generate-static-sitemaps.ts` usa la stessa
 * sorgente senza importare Payload.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return buildSitemapEntries(await getBlogPosts());
}
