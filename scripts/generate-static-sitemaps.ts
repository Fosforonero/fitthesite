import fs from "node:fs";
import path from "node:path";
import { BLOG_POSTS } from "@/lib/blog/data";
import nordicOverlay from "@/lib/blog/nordic-overlay.json";
import { applyNordicOverlay, type NordicOverlay } from "@/lib/blog/nordic-overlay";
import {
  buildSitemapEntries,
  partitionSitemapEntries,
  renderSitemapIndexXml,
  renderUrlsetXml,
  SITEMAP_SECTIONS,
} from "@/lib/seo/sitemap-entries";

/**
 * Generates static XML sitemaps into public/ before `next build` so Vercel CDN
 * serves `/sitemap-index.xml` and `/sitemaps/*.xml` as pure edge files without
 * App Router RSC headers (`Vary: rsc, next-router-state-tree, ...`).
 *
 * Uses pure TS sources (BLOG_POSTS + nordic overlay) to avoid importing Payload
 * outside Next.js runtime.
 */
function main() {
  const publicDir = path.resolve(process.cwd(), "public");
  const sitemapsDir = path.join(publicDir, "sitemaps");
  fs.mkdirSync(sitemapsDir, { recursive: true });

  const posts = BLOG_POSTS.map((p) => {
    const clone = structuredClone(p);
    applyNordicOverlay(clone, nordicOverlay as NordicOverlay);
    return clone;
  });

  const allEntries = buildSitemapEntries(posts);
  if (allEntries.length === 0) {
    throw new Error("buildSitemapEntries() returned 0 entries; refusing to write empty sitemaps.");
  }

  const buckets = partitionSitemapEntries(allEntries);
  let partitionedTotal = 0;

  for (const section of SITEMAP_SECTIONS) {
    const entries = buckets[section];
    partitionedTotal += entries.length;
    const target = path.join(sitemapsDir, `${section}.xml`);
    fs.writeFileSync(target, renderUrlsetXml(entries), "utf8");
    console.log(`[static-sitemaps] public/sitemaps/${section}.xml -> ${entries.length} URLs`);
  }

  if (partitionedTotal !== allEntries.length) {
    throw new Error(
      `Sitemap parity mismatch: partitioned=${partitionedTotal}, allEntries=${allEntries.length}`,
    );
  }

  const indexPath = path.join(publicDir, "sitemap-index.xml");
  fs.writeFileSync(indexPath, renderSitemapIndexXml(), "utf8");
  console.log(
    `[static-sitemaps] public/sitemap-index.xml -> ${SITEMAP_SECTIONS.length} sections (${partitionedTotal} total URLs)`,
  );
}

main();
