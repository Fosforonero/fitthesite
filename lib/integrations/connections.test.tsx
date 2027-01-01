import { HUAWEI_IPHONE } from "@/lib/providers/huawei-iphone-copy";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/blog/payload-source", () => ({ getBlogPostBySlug: async () => undefined }));

import { renderToStaticMarkup } from "react-dom/server";
// @ts-expect-error jsdom lacks bundled declaration in devDependencies
import { JSDOM } from "jsdom";
import IntegrationsHub, { generateMetadata } from "@/app/(frontend)/[locale]/(marketing)/integrations/page";
import { ConnectionsTable } from "@/components/integrations/ConnectionsTable";
import { DRAWING_IDS } from "@/components/integrations/DeviceDrawing";
import { HUAWEI_ARTICLE } from "@/lib/blog/huawei-article-copy";
import { locales } from "@/lib/i18n";
import { PROVIDERS_BY_SLUG } from "@/lib/providers/data";
import {
  CONNECTIONS,
  CONNECTIONS_COPY,
  CONNECTION_VALUE_LABEL,
  connectionName,
  connectionSummary,
} from "./connections";

const row = (id: string) => CONNECTIONS.find((r) => r.id === id)!;
const DASH = /[\u2013\u2014]/;

describe("tabella dei collegamenti", () => {
  it("ogni testo esiste nelle 15 lingue, senza lineette", () => {
    const texts = [
      ...Object.values(CONNECTIONS_COPY),
      ...Object.values(CONNECTION_VALUE_LABEL),
      ...CONNECTIONS.flatMap((r) => (r.note ? [r.note] : [])),
    ];
    for (const t of texts) {
      for (const lc of locales) {
        expect(t[lc], `${lc}: ${t.it}`).toBeTruthy();
        expect(t[lc]).not.toMatch(DASH);
      }
    }
  });

  it("Samsung e HUAWEI diretti solo su Android, HUAWEI con il limite di 100 e su iPhone via Apple Salute", () => {
    expect(row("samsung").android).toContain("direct");
    expect(row("samsung").ios).toEqual(["notAvailable"]);
    expect(row("huawei").android).toEqual(["trial"]);
    expect(row("huawei").ios).toEqual(["appleHealth"]);
    for (const lc of locales) {
      expect(row("huawei").note![lc], lc).toMatch(/100/);
      // Su iPhone la strada e' Apple Salute, con il percorso scritto da HUAWEI.
      const apple = CONNECTION_VALUE_LABEL.appleHealth[lc].split(" ")[0];
      expect(row("huawei").note![lc], lc).toContain(apple);
      expect(HUAWEI_IPHONE.answer[lc], lc).toContain(apple);
      expect(HUAWEI_IPHONE.answer[lc], lc).toContain("Data sharing and authorization");
    }
  });

  it("Garmin e Polar non risultano collegabili direttamente, Suunto non compare", () => {
    for (const id of ["garmin", "polar"]) {
      expect(row(id).android).toEqual(["healthConnect"]);
      expect(row(id).ios).toEqual(["appleHealth"]);
    }
    expect(JSON.stringify(CONNECTIONS)).not.toMatch(/suunto/i);
  });

  it("ogni slug porta a una scheda che esiste", () => {
    for (const r of CONNECTIONS) for (const n of r.names) if (n.slug) expect(PROVIDERS_BY_SLUG[n.slug], n.slug).toBeDefined();
  });

  it("titoli entro 60 caratteri, descrizioni entro 160, diversi per lingua", () => {
    for (const lc of locales) {
      expect(CONNECTIONS_COPY.metaTitle[lc].length, lc).toBeLessThanOrEqual(60);
      expect(CONNECTIONS_COPY.metaDescription[lc].length, lc).toBeLessThanOrEqual(160);
    }
    expect(new Set(locales.map((lc) => CONNECTIONS_COPY.metaDescription[lc])).size).toBe(locales.length);
  });

  it("la Home mostra un sottoinsieme delle stesse righe", () => {
    const html = renderToStaticMarkup(<ConnectionsTable locale="it" homeOnly captionId="x" />);
    const doc = new JSDOM(`<table>${html}</table>`).window.document;
    expect(doc.querySelectorAll("tbody tr")).toHaveLength(CONNECTIONS.filter((r) => r.home).length);
    expect(html).not.toMatch(/Strava/);
    // Una figura per riga, decorativa: il nome resta l'unico testo letto.
    expect([...DRAWING_IDS].sort()).toEqual(CONNECTIONS.map((r) => r.id).sort());
    expect(doc.querySelectorAll('th svg[aria-hidden="true"]')).toHaveLength(CONNECTIONS.filter((r) => r.home).length);
  });
});

describe("/integrations", { timeout: 30_000 }, () => {
  it.each(["it", "en", "ja"] as const)("%s: il JSON-LD dice le stesse righe della tabella visibile", async (lc) => {
    const html = renderToStaticMarkup(await IntegrationsHub({ params: Promise.resolve({ locale: lc }) }));
    const doc = new JSDOM(html).window.document;
    expect(doc.querySelectorAll("h1")).toHaveLength(1);
    expect(doc.querySelector("h1")!.textContent).toBe(CONNECTIONS_COPY.heading[lc]);

    const ld = [...doc.querySelectorAll('script[type="application/ld+json"]')]
      .map((s: any) => JSON.parse(s.textContent))
      .find((d: any) => d["@type"] === "CollectionPage");
    const items = ld.mainEntity.itemListElement;
    expect(items).toHaveLength(CONNECTIONS.length);
    CONNECTIONS.forEach((r, i) => {
      const tr = doc.getElementById(r.id)!;
      expect(items[i].url.endsWith(`#${r.id}`)).toBe(true);
      expect(items[i].description).toBe(connectionSummary(r, lc));
      for (const n of r.names) expect(tr.textContent).toContain(connectionName(n, lc));
      if (r.note) expect(tr.textContent).toContain(r.note[lc]);
    });
    const meta = await generateMetadata({ params: Promise.resolve({ locale: lc }) });
    expect(meta.title).toBe(CONNECTIONS_COPY.metaTitle[lc]);
  });

  it("sotto la tabella: un badge per store e il link ai prezzi, in ogni lingua", async () => {
    for (const lc of locales) {
      const html = renderToStaticMarkup(await IntegrationsHub({ params: Promise.resolve({ locale: lc }) }));
      const doc = new JSDOM(html).window.document;
      const row = doc.querySelector('[data-cta-id="store_buttons_integrations_table"]');
      expect(row?.querySelectorAll('a[href*="play.google.com"]').length, lc).toBe(1);
      expect(row?.querySelectorAll('a[href*="apps.apple.com"]').length, lc).toBe(1);
      const pricing = doc.querySelector('[data-cta-id="integrations_table__pricing"]');
      expect(pricing?.getAttribute("href"), lc).toMatch(/^\/[a-z]{2}\/pricing$/);
      const table = doc.querySelector("table")!;
      expect(table.compareDocumentPosition(row!) & 4, lc).toBeTruthy();
    }
  });
});

describe("articolo Huawei e Health Connect", () => {
  it("in ogni lingua distingue la strada di Health Connect da quella di FitMesh", () => {
    for (const lc of locales) {
      expect(HUAWEI_ARTICLE.summary[lc], lc).toMatch(/FitMesh/);
      expect(HUAWEI_ARTICLE.answerYes[lc], lc).toMatch(/100/);
      expect(HUAWEI_ARTICLE.summary[lc].length, `${lc} meta description`).toBeLessThanOrEqual(190);
      expect(JSON.stringify(HUAWEI_ARTICLE)).not.toMatch(DASH);
    }
  });
});
