import {
  isSitemapSection,
  partitionSitemap,
  renderUrlsetXml,
  SITEMAP_SECTIONS,
} from "@/lib/seo/sitemap-sections";

export const dynamic = "force-static";

export function generateStaticParams() {
  return SITEMAP_SECTIONS.map((section) => ({ section }));
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ section: string }> },
) {
  const { section } = await context.params;
  if (!isSitemapSection(section)) {
    return new Response("Not found", { status: 404 });
  }
  const buckets = await partitionSitemap();
  return new Response(renderUrlsetXml(buckets[section]), {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
