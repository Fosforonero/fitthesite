import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { BLOG_POSTS_BY_SLUG } from "@/lib/blog/data";
import { isPricingLocale, PRICING_NAV_LABEL } from "@/lib/content/pricing-page-copy";
import { locales } from "@/lib/i18n";
import { PRICE_CHANGE_ARTICLE_SLUG } from "@/lib/price-change";
import { BlogRenderer, localizeInternalHref } from "./BlogRenderer";

/**
 * /pricing esiste solo in PRICING_LOCALES: nelle altre lingue il link nel corpo
 * dell'articolo deve portare a /en/pricing e dichiararlo una volta con "(EN)".
 * Si controlla l'HTML reso, perche' il renderer riscrive gli href.
 */
describe("link alla pagina Prezzi nell'articolo del cambio prezzi", () => {
  const post = BLOG_POSTS_BY_SLUG[PRICE_CHANGE_ARTICLE_SLUG];

  it.each([...locales])("%s: href esistente, etichetta del menu, un solo (EN)", (lc) => {
    const html = renderToStaticMarkup(<BlogRenderer sections={post.body} locale={lc} />);
    const links = [...html.matchAll(/<a [^>]*href="([^"]*\/pricing[^"]*)"[^>]*>(.*?)<\/a>/g)];
    expect(links).toHaveLength(1);
    const [, href, inner] = links[0];
    const own = isPricingLocale(lc);
    expect(href).toBe(own ? `/${lc}/pricing` : "/en/pricing");
    expect(inner.replace(/<[^>]+>/g, "")).toBe(`${PRICING_NAV_LABEL[lc]}${own ? "" : " (EN)"}`);
  });

  it("conserva query e ancora, non tocca percorsi che iniziano allo stesso modo", () => {
    expect(localizeInternalHref("/it/pricing?a=1#faq", "pt")).toBe("/en/pricing?a=1#faq");
    expect(localizeInternalHref("/pricing", "de")).toBe("/de/pricing");
    expect(localizeInternalHref("/it/pricing-x", "de")).toBe("/de/pricing-x");
  });
});

it("coreano: dopo un importo in 유로 la particella e' 가", () => {
  const html = renderToStaticMarkup(
    <BlogRenderer sections={BLOG_POSTS_BY_SLUG[PRICE_CHANGE_ARTICLE_SLUG].body} locale="ko" />,
  );
  expect(html).toContain("14.99유로가 됩니다");
  expect(html).not.toMatch(/유로(이 |은|을|과|으로)/);
});
