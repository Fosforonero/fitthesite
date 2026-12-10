import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { locales } from "@/lib/i18n";
import { SITE_URL } from "@/lib/product-facts";
import { HOME_META_DESCRIPTIONS, HOME_META_TITLES, HOME_OG_IMAGE_ALT } from "@/lib/content/home-meta";
import { generateMetadata } from "./page";

// La pagina importa il CMS per la sezione articoli; i metadati non lo usano.
vi.mock("@/lib/blog/payload-source", () => ({ getBlogPostsBySlug: async () => [] }));

const PERCORSO = "/og/home-logo-v1.png";

describe("card social della home: il logo, a un URL proprio", () => {
  it.each(locales)("%s: og:image e twitter:image sono la card del logo, con il testo alternativo della lingua", async (lc) => {
    const meta = await generateMetadata({ params: Promise.resolve({ locale: lc }) });
    const attesa = [
      { url: `${SITE_URL}${PERCORSO}`, width: 1200, height: 630, type: "image/png", alt: HOME_OG_IMAGE_ALT[lc] },
    ];
    expect(meta.openGraph?.images).toEqual(attesa);
    expect(meta.twitter?.images).toEqual(attesa);
  });

  it.each(locales)("%s: title, description e twitter:card restano quelli di prima", async (lc) => {
    const meta = await generateMetadata({ params: Promise.resolve({ locale: lc }) });
    expect(meta.title).toBe(HOME_META_TITLES[lc]);
    expect(meta.description).toBe(HOME_META_DESCRIPTIONS[lc]);
    expect(meta.openGraph?.title).toBe(HOME_META_TITLES[lc]);
    expect(meta.twitter).toMatchObject({ card: "summary_large_image", title: "FitMesh Sync" });
    expect(meta.alternates?.canonical).toBe(`${SITE_URL}/${lc}`);
  });

  it("il testo alternativo copre le 15 lingue, nomina il prodotto e non si ripete", () => {
    expect(Object.keys(HOME_OG_IMAGE_ALT).sort()).toEqual([...locales].sort());
    for (const lc of locales) {
      expect(HOME_OG_IMAGE_ALT[lc], lc).toContain("FitMesh Sync");
      expect(HOME_OG_IMAGE_ALT[lc], lc).not.toMatch(/[–—]/);
    }
    expect(new Set(Object.values(HOME_OG_IMAGE_ALT)).size).toBe(locales.length);
  });

  it("il file servito a quell'URL e' un PNG 1200x630", () => {
    const png = readFileSync(path.join(process.cwd(), "public", PERCORSO));
    expect(png.subarray(1, 4).toString("ascii")).toBe("PNG");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  });
});
