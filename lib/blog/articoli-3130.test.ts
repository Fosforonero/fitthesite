import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BLOG_POSTS_BY_SLUG } from "@/lib/blog/data";
import { isBlogVariantIndexable } from "@/lib/blog/indexability";
import { blogSeoTitle, tl } from "@/lib/blog/types";
import { locales } from "@/lib/i18n";
import { LAUNCH_3130_COPY, LAUNCH_3130_SLUG } from "@/lib/launch-3130-article";

describe.each([
  [LAUNCH_3130_SLUG, LAUNCH_3130_COPY],
] as const)("articolo della 3.13.0: %s", (slug, copy) => {
  const post = BLOG_POSTS_BY_SLUG[slug];

  it("ha tutti i testi nelle 15 lingue, senza trattini lunghi", () => {
    const chiavi = Object.keys(copy.it).sort();
    for (const lc of locales) {
      expect(Object.keys(copy[lc]).sort(), lc).toEqual(chiavi);
      for (const [k, v] of Object.entries(copy[lc])) {
        expect(v.trim(), `${lc} ${k}`).not.toBe("");
        expect(v, `${lc} ${k}`).not.toMatch(/[–—]/);
      }
    }
  });

  it("e' indicizzabile, con titolo e descrizione della misura giusta", () => {
    for (const lc of locales) {
      expect(isBlogVariantIndexable(post, lc), lc).toBe(true);
      expect(tl(post.metaDescription, lc).length, lc).toBeLessThanOrEqual(160);
      expect(`${blogSeoTitle(post, lc)} · FitMesh`.length, lc).toBeLessThanOrEqual(75);
    }
  });

  it("le immagini esistono", () => {
    for (const b of post.body) {
      if (b.type === "image") expect(existsSync(`public${b.src}`), b.src).toBe(true);
    }
  });
});

describe("articolo di lancio della 3.13.0", () => {
  const post = BLOG_POSTS_BY_SLUG[LAUNCH_3130_SLUG];
  const placeholders = (s: string) => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();

  it("stessi link dell'italiano in ogni lingua, tutti risolti, nessun importo", () => {
    for (const lc of locales) {
      for (const [k, v] of Object.entries(LAUNCH_3130_COPY[lc])) {
        const src = LAUNCH_3130_COPY.it[k as keyof typeof LAUNCH_3130_COPY.it];
        expect(placeholders(v), `${lc} ${k}`).toEqual(placeholders(src));
        expect(v, `${lc} ${k}`).not.toMatch(/[€$£]/);
      }
    }
    expect(JSON.stringify(post)).not.toMatch(/\{[a-zA-Z]+\}/);
  });

  it("parola chiave in titolo, titolo SEO, descrizione e primo paragrafo", () => {
    const kw = "FitMesh Sync 3.13.0";
    const first = post.body[0];
    for (const lc of locales) {
      for (const s of [tl(post.hero.title, lc), blogSeoTitle(post, lc), tl(post.metaDescription, lc)]) {
        expect(s, lc).toContain(kw);
      }
      expect(first.type === "paragraph" && tl(first.text, lc), lc).toContain(kw);
      expect(`${blogSeoTitle(post, lc)} · FitMesh`.length, lc).toBeLessThanOrEqual(60);
    }
  });
});
