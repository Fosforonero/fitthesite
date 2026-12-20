import { renderSitemapIndexXml } from "@/lib/seo/sitemap-sections";

export const dynamic = "force-static";

export async function GET() {
  return new Response(renderSitemapIndexXml(), {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
