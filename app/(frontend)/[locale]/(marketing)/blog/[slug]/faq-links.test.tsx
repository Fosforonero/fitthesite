import { describe, expect, it, vi } from "vitest";

// Sorgente CMS sostituita dai post statici: nessun @payload-config in test, nessuna rete.
vi.mock("@/lib/blog/payload-source", async () => {
  const { BLOG_POSTS: posts } = await import("@/lib/blog/data");
  return {
    getBlogPosts: async () => posts,
    getBlogPostsBySlug: async () => Object.fromEntries(posts.map((p) => [p.slug, p])),
    getBlogPostBySlug: async (slug: string) => posts.find((p) => p.slug === slug) ?? null,
    getBlogSlugs: async () => posts.map((p) => p.slug),
    getRelatedPosts: async (slugs: string[] | undefined) => posts.filter((p) => (slugs ?? []).includes(p.slug)),
  };
});

import { renderToStaticMarkup } from "react-dom/server";
import BlogArticle, { generateMetadata } from "./page";
import { locales } from "@/lib/i18n";
import { coverSrc } from "@/lib/blog/covers";
import { post as release192 } from "@/lib/blog/posts/fitmesh-sync-3-11-0";
import { post as release193 } from "@/lib/blog/posts/fitmesh-sync-3-12-0";
import { isReleaseArticleComplete } from "@/lib/release-article";

async function render(locale: string, slug: string): Promise<string> {
  return renderToStaticMarkup(await BlogArticle({ params: Promise.resolve({ locale, slug }) }));
}

describe("SITO-LINKING-01: le risposte FAQ del blog rendono i collegamenti, non il markdown grezzo", () => {
  it("guida Garmin/Samsung IT/EN: il link nella FAQ e' un a[href] e nessuna sintassi [..](..) resta visibile", async () => {
    for (const [lc, slug] of [["it", "garmin-samsung-health-sync-guide"], ["en", "sync-garmin-samsung-health-guide"]] as const) {
      const html = await render(lc, slug);
      const visible = html.replace(/<script[\s\S]*?<\/script>/g, "");
      expect(visible, `${lc}: markdown grezzo visibile`).not.toMatch(/\]\((\/|https?:)/);
      expect(html).toMatch(new RegExp(`<a [^>]*href="/${lc}/blog/(esportare-dati-garmin|export-garmin-data)"`));
    }
  });

  it("guida Health Connect (FAQ con fonti esterne): le fonti sono link con rel noopener noreferrer", async () => {
    const html = await render("en", "health-connect-not-syncing");
    const visible = html.replace(/<script[\s\S]*?<\/script>/g, "");
    expect(visible).not.toMatch(/\]\((\/|https?:)/);
    const faqBlocks = (visible.match(/<details[\s\S]*?<\/details>/g) ?? []).join("");
    const external = [...faqBlocks.matchAll(/<a [^>]*href="https?:\/\/(?!www\.fitmesh\.fit)[^"]+"[^>]*>/g)].map((m) => m[0]);
    expect(external.length).toBeGreaterThan(0);
    for (const a of external) expect(a, a).toMatch(/rel="[^"]*noopener[^"]*noreferrer[^"]*"/);
  });

  it("i dati strutturati FAQ restano testo semplice", async () => {
    const html = await render("en", "sync-garmin-samsung-health-guide");
    const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]).filter((j) => j.includes("FAQPage"));
    expect(ld.length).toBeGreaterThan(0);
    for (const j of ld) expect(j).not.toMatch(/\]\((\/|https?:)/);
  });
});

it("release 192: IT/EN indicizzabili, altre lingue con avviso ed effettivo testo EN", async () => {
  const slug = "fitmesh-sync-3-11-0";
  for (const locale of locales) {
    const params = { locale, slug };
    const html = await render(locale, slug);
    const meta = await generateMetadata({ params: Promise.resolve(params) });
    const canonical = locale === "it" || locale === "en";
    expect(meta.robots, locale).toEqual(canonical ? undefined : { index: false, follow: true });
    expect(Object.keys(meta.alternates?.languages ?? {}), locale).toEqual(["it", "en", "x-default"]);
    expect(meta.alternates?.canonical, locale).toBe(`https://www.fitmesh.fit/${locale}/blog/${slug}`);
    expect(html, locale).toContain(locale === "it" ? "sonno, grafici e misure" : "sleep, charts, and measurements");
    expect(html, locale).toContain(coverSrc(release192));
    expect(html, locale).not.toContain("FAQPage");
    const article = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
      .map(([, raw]) => JSON.parse(raw)).find((data) => data["@type"] === "BlogPosting");
    expect(article?.author?.["@type"], locale).toBe("Organization");
    expect(article?.inLanguage, locale).toMatch(locale === "it" ? /^it/ : /^en/);
    if (!canonical) {
      expect(html, locale).toContain('<article lang="en">');
      expect(html.slice(0, html.indexOf('<article lang="en">')), locale).toContain('pt-6 text-sm text-text-secondary');
    }
  }
});

it("release 193: IT/EN/DE/FR/ES/PT indicizzabili, altre lingue noindex con avviso EN, cover e BlogPosting coerenti", async () => {
  const slug = "fitmesh-sync-3-12-0";
  const indexableLocales = new Set(["it", "en", "de", "fr", "es", "pt"]);
  for (const locale of locales) {
    const params = { locale, slug };
    const html = await render(locale, slug);
    const meta = await generateMetadata({ params: Promise.resolve(params) });
    const isIdx = indexableLocales.has(locale);
    expect(meta.robots, locale).toEqual(isIdx ? undefined : { index: false, follow: true });
    expect(Object.keys(meta.alternates?.languages ?? {}), locale).toEqual(["it", "en", "es", "de", "pt", "fr", "x-default"]);
    expect(meta.alternates?.canonical, locale).toBe(`https://www.fitmesh.fit/${locale}/blog/${slug}`);
    expect(html, locale).toContain(coverSrc(release193));
    expect(html, locale).not.toContain("FAQPage");
    const visible = html.replace(/<script[\s\S]*?<\/script>/g, "");
    expect(visible, `${locale}: markdown grezzo visibile`).not.toMatch(/\]\((\/|https?:)/);
    const article = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
      .map(([, raw]) => JSON.parse(raw)).find((data) => data["@type"] === "BlogPosting");
    expect(article?.author?.["@type"], locale).toBe("Organization");
    expect(article?.image?.url, locale).toBe(`https://www.fitmesh.fit${coverSrc(release193)}`);
    if (!isIdx) {
      expect(html, locale).toContain('<article lang="en">');
      expect(html.slice(0, html.indexOf('<article lang="en">')), locale).toContain('pt-6 text-sm text-text-secondary');
    }
  }
});

it("release 3.12.1: hreflang e FAQPage coerenti con la pagina, ripiego inglese solo per le lingue senza testo", async () => {
  const slug = "fitmesh-sync-build-194";
  const complete = locales.filter(isReleaseArticleComplete);
  const text = (h: string) => h.replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/ \(EN\)/g, "");
  for (const locale of locales) {
    const html = await render(locale, slug);
    const meta = await generateMetadata({ params: Promise.resolve({ locale, slug }) });
    const own = complete.includes(locale);
    expect(meta.robots, locale).toEqual(own ? undefined : { index: false, follow: true });
    expect(meta.alternates?.canonical, locale).toBe(`https://www.fitmesh.fit/${locale}/blog/${slug}`);
    expect(Object.keys(meta.alternates?.languages ?? {}).sort(), locale).toEqual([...complete, "x-default"].sort());
    expect(html.includes('<article lang="en">'), locale).toBe(!own);
    const visible = html.replace(/<script[\s\S]*?<\/script>/g, "");
    expect(visible, `${locale}: markdown grezzo visibile`).not.toMatch(/\]\((\/|https?:)|\*\*/);
    const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(([, raw]) => JSON.parse(raw));
    const article = ld.find((d) => d["@type"] === "BlogPosting");
    expect([article?.datePublished, article?.dateModified], locale).toEqual(["2026-12-09", "2026-12-23"]);
    expect(ld.some((d) => d["@type"] === "BreadcrumbList"), locale).toBe(true);
    expect(JSON.stringify(ld), locale).not.toContain('"Offer"');
    const shown = [...visible.matchAll(/<details[\s\S]*?<span>([\s\S]*?)<\/span>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p><\/details>/g)].map(([, q, a]) => [text(q), text(a)]);
    const faq = ld.find((d) => d["@type"] === "FAQPage");
    expect(shown.length, locale).toBe(5);
    expect(faq?.mainEntity.map((e: { name: string; acceptedAnswer: { text: string } }) => [e.name, e.acceptedAnswer.text]), locale).toEqual(shown);
  }
});
