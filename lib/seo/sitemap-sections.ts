import type { MetadataRoute } from "next";
import sitemap from "@/app/sitemap";
import {
  partitionSitemapEntries,
  SITEMAP_SECTIONS,
  isSitemapSection,
  renderSitemapIndexXml,
  renderUrlsetXml,
  type SitemapSection,
} from "@/lib/seo/sitemap-entries";

export {
  SITEMAP_SECTIONS,
  isSitemapSection,
  renderSitemapIndexXml,
  renderUrlsetXml,
  type SitemapSection,
};

export async function partitionSitemap(): Promise<
  Record<SitemapSection, MetadataRoute.Sitemap>
> {
  return partitionSitemapEntries(await sitemap());
}
