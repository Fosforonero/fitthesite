import { describe, expect, it } from "vitest";
import { BLOG_POSTS_BY_SLUG } from "@/lib/blog/data";
import { isBlogVariantIndexable } from "@/lib/blog/indexability";
import { blogSeoTitle, tl } from "@/lib/blog/types";
import { locales } from "@/lib/i18n";
import {
  RELEASE_ARTICLE_KEYS,
  RELEASE_COPY,
  isReleaseArticleComplete,
} from "@/lib/release-article";

const post = BLOG_POSTS_BY_SLUG["fitmesh-sync-build-194"];
const complete = locales.filter(isReleaseArticleComplete);
const placeholders = (s: string) => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();

describe("articolo della versione corrente", () => {
  it("una lingua ha tutti i testi dell'articolo o nessuno, e solo chiavi note", () => {
    const known = new Set(Object.keys(RELEASE_COPY.it));
    for (const lc of locales) {
      const keys = Object.keys(RELEASE_COPY[lc]);
      expect(keys.filter((k) => !known.has(k)), lc).toEqual([]);
      const own = keys.filter((k) => k.startsWith("article."));
      expect([0, RELEASE_ARTICLE_KEYS.length], lc).toContain(own.length);
    }
    expect(complete).toEqual(expect.arrayContaining(["it", "en"]));
  });

  it("stessi link dell'italiano, nessun trattino lungo o medio, nessun importo", () => {
    for (const lc of locales) {
      for (const [key, raw] of Object.entries(RELEASE_COPY[lc])) {
        const src = RELEASE_COPY.it[key as keyof typeof RELEASE_COPY.it]!;
        expect(placeholders(raw), `${lc} ${key}`).toEqual(placeholders(src));
        expect(raw, `${lc} ${key}`).not.toMatch(/[–—]/);
        expect(raw, `${lc} ${key}`).not.toMatch(/[€$£]/);
      }
    }
    expect(JSON.stringify(post)).not.toMatch(/\{(article|release3120|colmi|prices|support|thread|pushCount|play|appStore)\}/);
  });

  it("indicizzabile solo dove il testo e' completo, parola chiave nei campi SEO", () => {
    for (const lc of locales) expect(isBlogVariantIndexable(post, lc), lc).toBe(complete.includes(lc));
    for (const lc of complete) {
      const kw = "FitMesh Sync 3.12.1";
      expect(tl(post.primaryKeyword, lc), lc).toBe(kw);
      for (const s of [tl(post.hero.title, lc), blogSeoTitle(post, lc), tl(post.metaDescription, lc)]) {
        expect(s, lc).toContain(kw);
      }
      const first = post.body[0];
      expect(first.type === "paragraph" && tl(first.text, lc), lc).toContain(kw);
      expect(tl(post.metaDescription, lc).length, lc).toBeLessThanOrEqual(160);
      expect(`${blogSeoTitle(post, lc)} · FitMesh`.length, lc).toBeLessThanOrEqual(65);
    }
  });

  it("le lingue della 3.12.0 restano indicizzabili con il richiamo alla versione nuova", () => {
    const old = BLOG_POSTS_BY_SLUG["fitmesh-sync-3-12-0"];
    for (const lc of ["it", "en", "de", "fr", "es", "pt"] as const) {
      expect(isBlogVariantIndexable(old, lc), lc).toBe(true);
      expect(RELEASE_COPY[lc]["r3120.current"], lc).toContain("{article}");
    }
  });
});
