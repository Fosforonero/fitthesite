/**
 * Hub Integrazioni: il riferimento alle integrazioni in arrivo (frase del
 * sottotitolo e tessera «In roadmap») esiste solo se roadmapCount > 0.
 * A zero la pagina diceva «ne aggiungerà altre 0» e mostrava «0+».
 */
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/blog/payload-source", () => ({
  getBlogPostBySlug: async () => undefined,
}));

import { renderToStaticMarkup } from "react-dom/server";
// @ts-expect-error jsdom lacks bundled declaration in devDependencies
import { JSDOM } from "jsdom";

import IntegrationsHub from "@/app/(frontend)/[locale]/(marketing)/integrations/page";
import { locales, type Locale } from "@/lib/i18n";
import { PROVIDERS } from "@/lib/providers/data";

const catalog = [...PROVIDERS];
const withoutRoadmap = catalog.filter((p) => !p.status.startsWith("roadmap"));
const LIVE = withoutRoadmap.filter(
  (p) => p.promotionalVisibility !== false && (p.status === "live" || p.status === "live-basic"),
).length;

/**
 * Catalogo di prova: quello reale senza voci roadmap, più `n` voci sintetiche
 * visibili e una nascosta, che non deve mai contare.
 */
function useRoadmapProviders(n: number) {
  const entry = (slug: string, visible: boolean, i: number) => ({
    ...withoutRoadmap[0],
    slug,
    name: slug,
    status: i % 2 === 0 ? ("roadmap-q3" as const) : ("roadmap-q4" as const),
    promotionalVisibility: visible,
  });
  const visible = Array.from({ length: n }, (_, i) => entry(`test-roadmap-${i}`, true, i));
  PROVIDERS.splice(0, PROVIDERS.length, ...withoutRoadmap, ...visible, entry("test-roadmap-hidden", false, 0));
}

afterEach(() => {
  PROVIDERS.splice(0, PROVIDERS.length, ...catalog);
});

async function renderHero(locale: Locale) {
  const html = renderToStaticMarkup(await IntegrationsHub({ params: Promise.resolve({ locale }) }));
  // Solo la sezione dell'h1: il parsing dell'intera pagina è lento e inutile.
  const start = html.lastIndexOf("<section", html.indexOf("<h1"));
  const hero = JSDOM.fragment(html.slice(start, html.indexOf("</section>", start))).firstElementChild!;
  const tiles = [...hero.querySelectorAll("ul > li")].map((li: any) => {
    const [value, label] = [...li.querySelectorAll("p")].map((p: any) => p.textContent);
    return { value, label };
  });
  return { subtitle: hero.querySelector("h1 + p")!.textContent, tiles };
}

type Copy = {
  none: string;
  some: (n: number) => string;
  live: string;
  roadmap: string;
  total: string;
};

const COPY: Record<"it" | "en" | "es" | "de" | "pt" | "fr" | "nl" | "ja" | "ko", Copy> = {
  it: {
    none: `FitMesh Sync supporta nativamente ${LIVE} sorgenti via Health Connect. Lista completa con stato aggiornato.`,
    some: (n) => `FitMesh Sync supporta nativamente ${LIVE} sorgenti via Health Connect e ne aggiungerà altre ${n} via OAuth ufficiale. Lista completa con stato aggiornato.`,
    live: "Live oggi",
    roadmap: "In roadmap",
    total: "Totale supportate",
  },
  en: {
    none: `FitMesh Sync natively supports ${LIVE} sources via Health Connect. Complete list with current status.`,
    some: (n) => `FitMesh Sync natively supports ${LIVE} sources via Health Connect and ${n} more are coming via official OAuth. Complete list with current status.`,
    live: "Live today",
    roadmap: "In roadmap",
    total: "Total supported",
  },
  es: {
    none: `FitMesh Sync es compatible de forma nativa con ${LIVE} fuentes a través de Health Connect. Lista completa con el estado actual.`,
    some: (n) => `FitMesh Sync es compatible de forma nativa con ${LIVE} fuentes a través de Health Connect y añadirá ${n} más por OAuth oficial. Lista completa con el estado actual.`,
    live: "Disponibles hoy",
    roadmap: "En hoja de ruta",
    total: "Total compatibles",
  },
  de: {
    none: `FitMesh Sync unterstützt nativ ${LIVE} Quellen über Health Connect. Vollständige Liste mit aktuellem Status.`,
    some: (n) => `FitMesh Sync unterstützt nativ ${LIVE} Quellen über Health Connect und ${n} weitere kommen per offizieller OAuth-Anbindung. Vollständige Liste mit aktuellem Status.`,
    live: "Jetzt live",
    roadmap: "In der Roadmap",
    total: "Gesamt unterstützt",
  },
  pt: {
    none: `FitMesh Sync é compatível nativamente com ${LIVE} fontes via Health Connect. Lista completa com o status atual.`,
    some: (n) => `FitMesh Sync é compatível nativamente com ${LIVE} fontes via Health Connect e mais ${n} chegarão via OAuth oficial. Lista completa com o status atual.`,
    live: "Disponíveis hoje",
    roadmap: "No roadmap",
    total: "Total compatíveis",
  },
  fr: {
    none: `FitMesh Sync prend en charge nativement ${LIVE} sources via Health Connect. Liste complète avec le statut actuel.`,
    some: (n) => `FitMesh Sync prend en charge nativement ${LIVE} sources via Health Connect et ${n} autres sont en cours d'intégration via OAuth officiel. Liste complète avec le statut actuel.`,
    live: "Disponibles aujourd'hui",
    roadmap: "Dans la feuille de route",
    total: "Total pris en charge",
  },
  nl: {
    none: `FitMesh Sync ondersteunt native ${LIVE} bronnen via Health Connect. Volledige lijst met actuele status.`,
    some: (n) => `FitMesh Sync ondersteunt native ${LIVE} bronnen via Health Connect en ${n} meer komen via officiële OAuth. Volledige lijst met actuele status.`,
    live: "Nu live",
    roadmap: "In de roadmap",
    total: "Totaal ondersteund",
  },
  ja: {
    none: `FitMesh SyncはHealth Connect経由で${LIVE}のソースをネイティブにサポートしています。最新ステータス付きの完全リスト。`,
    some: (n) => `FitMesh SyncはHealth Connect経由で${LIVE}のソースをネイティブにサポートし、公式OAuth経由でさらに${n}を追加予定です。最新ステータス付きの完全リスト。`,
    live: "現在利用可能",
    roadmap: "ロードマップ予定",
    total: "合計対応数",
  },
  ko: {
    none: `FitMesh Sync는 Health Connect를 통해 ${LIVE}개 소스를 기본 지원합니다. 현재 상태가 포함된 전체 목록.`,
    some: (n) => `FitMesh Sync는 Health Connect를 통해 ${LIVE}개 소스를 기본 지원하며 공식 OAuth를 통해 ${n}개가 추가될 예정입니다. 현재 상태가 포함된 전체 목록.`,
    live: "지금 이용 가능",
    roadmap: "로드맵 예정",
    total: "총 지원 수",
  },
};

/** PL, TR, SV, DA, NO e FI non hanno una variante: vedono il fallback inglese. */
const copyFor = (locale: Locale): Copy => COPY[locale as keyof typeof COPY] ?? COPY.en;

// Margine per macchine cariche: ogni caso renderizza l'intera pagina.
describe("Hub Integrazioni, integrazioni in arrivo", { timeout: 20_000 }, () => {
  it.each(locales)("%s: a zero spariscono la frase e la tessera", async (locale) => {
    useRoadmapProviders(0);
    const copy = copyFor(locale);

    const { subtitle, tiles } = await renderHero(locale);

    expect(subtitle).toBe(copy.none);
    expect(tiles).toEqual([
      { value: `${LIVE}·`, label: copy.live },
      { value: `${PROVIDERS.length}`, label: copy.total },
    ]);
  });

  it.each(locales)("%s: con un valore positivo restano frase e tessera", async (locale) => {
    useRoadmapProviders(3);
    const copy = copyFor(locale);

    const { subtitle, tiles } = await renderHero(locale);

    expect(subtitle).toBe(copy.some(3));
    expect(tiles).toEqual([
      { value: `${LIVE}·`, label: copy.live },
      { value: "3+", label: copy.roadmap },
      { value: `${PROVIDERS.length}`, label: copy.total },
    ]);
  });
});
