import { describe, expect, it } from "vitest";
import { BLOG_POSTS_BY_SLUG } from "@/lib/blog/data";
import { isBlogVariantIndexable } from "@/lib/blog/indexability";
import { walkPost } from "@/lib/blog/nordic-overlay";
import { blogSeoTitle, tl } from "@/lib/blog/types";
import { locales } from "@/lib/i18n";
import {
  PRICE_CHANGE_ARTICLE_SLUG,
  PRICE_CHANGE_COPY,
  PRICE_CHANGE_KEYS,
  PRICE_CHANGE_NOTICE_POSTS,
  isPriceChangeLocaleComplete,
  priceChangeText,
} from "@/lib/price-change";
import { showsShortPriceNotice } from "@/lib/price-change/post-notice";
import { PRICE_CHANGE_AT_MS, isPriceChangeNoticeActive } from "@/lib/price-change/window";

const post = BLOG_POSTS_BY_SLUG[PRICE_CHANGE_ARTICLE_SLUG];
const complete = locales.filter(isPriceChangeLocaleComplete);
const placeholders = (s: string) => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();

describe("fine dell'avviso: 00:00 del 15 gennaio 2027 a Roma", () => {
  it("l'istante e' la mezzanotte italiana", () => {
    expect(new Date(PRICE_CHANGE_AT_MS).toLocaleString("sv-SE", { timeZone: "Europe/Rome" })).toBe(
      "2027-01-15 00:00:00",
    );
  });

  it("attivo fino all'ultimo millisecondo del 14, spento dalla mezzanotte", () => {
    expect(isPriceChangeNoticeActive(PRICE_CHANGE_AT_MS - 1)).toBe(true);
    expect(isPriceChangeNoticeActive(PRICE_CHANGE_AT_MS)).toBe(false);
  });
});

describe("testi dell'annuncio", () => {
  it("tutte le lingue sono complete", () => {
    expect(complete).toEqual([...locales]);
  });

  it("nessuna chiave sconosciuta: una lingua o e' completa o e' vuota", () => {
    for (const lc of locales) {
      const keys = Object.keys(PRICE_CHANGE_COPY[lc]);
      if (keys.length > 0) expect(keys.sort(), lc).toEqual([...PRICE_CHANGE_KEYS].sort());
    }
  });

  it("stessi segnaposto dell'italiano, nessuna cifra scritta a mano, nessun trattino lungo", () => {
    for (const lc of complete) {
      for (const key of PRICE_CHANGE_KEYS) {
        const raw = PRICE_CHANGE_COPY[lc][key]!;
        if (key !== "format.price") {
          expect(placeholders(raw), key).toEqual(placeholders(PRICE_CHANGE_COPY.it[key]!));
        }
        expect(raw, key).not.toMatch(/[–—]/);
        expect(raw, key).not.toMatch(/9[.,]99|2[.,]99|5[.,]99|1[.,]99/);
        if (key !== "format.price") expect(priceChangeText(key, lc), key).not.toMatch(/[{}]/);
      }
    }
  });

  it("importi nel testo finale", () => {
    for (const lc of complete) {
      const sep = PRICE_CHANGE_COPY[lc]["format.decimal"];
      const table = post.body.find((s) => s.type === "table");
      const cells = JSON.stringify(
        table?.type === "table" ? table.rows.map((r) => (r as Record<string, string[]>)[lc]) : [],
      );
      for (const n of ["5.99", "1.99", "9.99", "2.99"]) {
        expect(cells, n).toContain(n.replace(".", sep!));
      }
      expect(priceChangeText("terms.body", lc)).toContain(`9${sep}99`);
      expect(priceChangeText("notice.amounts", lc)).toContain(`2${sep}99`);
    }
  });

  it("l'avviso breve non contiene importi", () => {
    for (const lc of complete) {
      for (const key of ["notice.title", "notice.short", "notice.link"] as const) {
        expect(priceChangeText(key, lc), key).not.toMatch(/[€$£¥]|\d[.,]\d/);
      }
    }
  });

  it("articolo indicizzabile, title e description nei limiti", () => {
    for (const lc of complete) {
      expect(isBlogVariantIndexable(post, lc)).toBe(true);
      expect(`${blogSeoTitle(post, lc)} · FitMesh`.length).toBeLessThanOrEqual(65);
      expect(tl(post.metaDescription, lc).length).toBeLessThanOrEqual(160);
    }
  });

  it("una lingua incompleta non eredita l'inglese", () => {
    for (const lc of locales.filter((l) => !complete.includes(l))) {
      expect(priceChangeText("notice.title", lc), lc).toBeUndefined();
      expect(isBlogVariantIndexable(post, lc), lc).toBe(false);
    }
  });

  it("gli articoli con l'avviso esistono", () => {
    for (const slug of PRICE_CHANGE_NOTICE_POSTS) expect(BLOG_POSTS_BY_SLUG[slug], slug).toBeDefined();
    expect(walkPost(post).length).toBeGreaterThan(20);
  });
});

describe("avviso breve a fine articolo", () => {
  it("compare nelle guide con modulo editoriale, mai due volte", () => {
    for (const slug of [
      "colmi-ring-fitmesh",
      "anello-smart-galaxy-watch-dati-insieme",
      "app-anello-smart-senza-abbonamento",
      "esportare-dati-fitmesh-json-csv-gpx-tcx",
      "punteggio-recupero-senza-hrv",
    ]) {
      expect(showsShortPriceNotice(BLOG_POSTS_BY_SLUG[slug]), slug).toBe(true);
    }
    for (const slug of [...PRICE_CHANGE_NOTICE_POSTS, PRICE_CHANGE_ARTICLE_SLUG, "colmi-r02-setup"]) {
      expect(showsShortPriceNotice(BLOG_POSTS_BY_SLUG[slug]), slug).toBe(false);
    }
  });
});
