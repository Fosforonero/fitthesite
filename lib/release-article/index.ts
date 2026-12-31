/**
 * Testi dell'articolo `fitmesh-sync-build-194` (versione corrente, build in
 * prova, lavori previsti) e dei due richiami in `fitmesh-sync-3-12-0`.
 *
 * Un file per lingua in ./copy, chiavi piatte. I link sono segnaposto
 * ({colmi}, {support}, ...): una traduzione non puo' cambiare una destinazione.
 * Tutte le 15 lingue hanno tutte le chiavi `article.*` (lo impone il test): se
 * ne manca una, quella lingua esce dall'articolo ed e' noindex, senza testo misto.
 * Le chiavi `r3120.*` servono solo alle lingue in cui esiste la 3.12.0.
 */
import { locales, type Locale } from "@/lib/i18n";
import type { Localized, LocalizedList } from "@/lib/blog/types";
import { AVAILABILITY, PLAY_STORE_URL } from "@/lib/product-facts";
import da from "./copy/da.json";
import de from "./copy/de.json";
import en from "./copy/en.json";
import es from "./copy/es.json";
import fi from "./copy/fi.json";
import fr from "./copy/fr.json";
import it from "./copy/it.json";
import ja from "./copy/ja.json";
import ko from "./copy/ko.json";
import nl from "./copy/nl.json";
import no from "./copy/no.json";
import pl from "./copy/pl.json";
import pt from "./copy/pt.json";
import sv from "./copy/sv.json";
import tr from "./copy/tr.json";

export type ReleaseKey = keyof typeof it;
export const RELEASE_ARTICLE_KEYS = (Object.keys(it) as ReleaseKey[]).filter((k) =>
  k.startsWith("article."),
);

export const RELEASE_COPY: Record<Locale, Partial<Record<ReleaseKey, string>>> = {
  it, en, es, de, pt, fr, pl, tr, nl, ja, ko, sv, da, no, fi,
};

export const PUSH_COUNT_SOURCE =
  "https://developer.apple.com/documentation/healthkit/hkquantitytypeidentifier/pushcount";
export const REDDIT_THREAD =
  "https://www.reddit.com/r/FitMesh/comments/1ygwuqz/fitmesh_sync_build_194_clearer_charts_wheelchair/";

/** Slug canonici: BlogRenderer li traduce nella lingua della pagina. */
const LINKS: Record<string, string> = {
  article: "/it/blog/fitmesh-sync-build-194",
  release3120: "/it/blog/fitmesh-sync-3-12-0",
  next: "/it/blog/fitmesh-sync-3-13-0",
  colmi: "/it/blog/colmi-ring-fitmesh",
  prices: "/it/blog/nuovi-prezzi-fitmesh-pro-2027",
  support: "/it/support",
  thread: REDDIT_THREAD,
  pushCount: PUSH_COUNT_SOURCE,
  play: PLAY_STORE_URL,
  appStore: AVAILABILITY.ios.storeUrl,
};

export function isReleaseArticleComplete(lc: Locale): boolean {
  return RELEASE_ARTICLE_KEYS.every((k) => Boolean(RELEASE_COPY[lc][k]?.trim()));
}

function read(key: ReleaseKey, lc: Locale): string {
  return RELEASE_COPY[lc][key]!.replace(/\{(\w+)\}/g, (match, name) => LINKS[name] ?? match);
}

function byLocale<T>(has: (lc: Locale) => boolean, value: (lc: Locale) => T): Record<string, T> {
  return Object.fromEntries(locales.filter(has).map((lc) => [lc, value(lc)]));
}

/** Campo `Localized` dell'articolo, con le sole lingue complete. */
export function releaseText(key: ReleaseKey): Localized {
  return byLocale(isReleaseArticleComplete, (lc) => read(key, lc)) as Localized;
}

/** Campo `LocalizedList` dell'articolo: una voce per chiave. */
export function releaseList(...keys: ReleaseKey[]): LocalizedList {
  return byLocale(isReleaseArticleComplete, (lc) => keys.map((k) => read(k, lc))) as LocalizedList;
}

/** Riga della tabella di stato. `where` e' un nome di piattaforma o una chiave. */
export function releaseRow(
  what: ReleaseKey,
  status: ReleaseKey,
  where: "Android" | "iPhone" | "both",
): LocalizedList {
  return byLocale(isReleaseArticleComplete, (lc) => [
    read(what, lc),
    read(status, lc),
    where === "both" ? read("article.platform.both", lc) : where,
  ]) as LocalizedList;
}

/** Richiamo nell'articolo della 3.12.0, dove la lingua lo ha. */
export function release3120Text(key: "r3120.current" | "r3120.summary", lc: Locale): string {
  return read(key, lc);
}

export function release3120Localized(key: "r3120.current" | "r3120.summary"): Localized {
  return byLocale((lc) => Boolean(RELEASE_COPY[lc][key]?.trim()), (lc) => read(key, lc)) as Localized;
}
