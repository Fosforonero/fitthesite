/**
 * lib/launch-3130-article: testi dell'articolo di lancio della 3.13.0.
 * Lingua di partenza: italiano. Chiavi piatte uguali in tutte le lingue, un file
 * per lingua in ./copy. I link sono segnaposto: una traduzione non puo' cambiare
 * una destinazione. BlogRenderer porta gli slug canonici nella lingua della pagina.
 */
import type { Localized, LocalizedList } from "@/lib/blog/types";
import { locales, type Locale } from "@/lib/i18n";
import { AVAILABILITY, PLAY_STORE_URL } from "@/lib/product-facts";
import { PUSH_COUNT_SOURCE } from "@/lib/release-article";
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

export const LAUNCH_3130_SLUG = "fitmesh-sync-3-13-0";

export type LaunchKey = keyof typeof it;

export const LAUNCH_3130_COPY: Record<Locale, Record<LaunchKey, string>> = {
  it, en, es, de, pt, fr, pl, tr, nl, ja, ko, sv, da, no, fi,
};

const LINKS: Record<string, string> = {
  previous: "/it/blog/fitmesh-sync-build-194",
  colmi: "/it/blog/colmi-ring-fitmesh",
  support: "/it/support",
  pushCount: PUSH_COUNT_SOURCE,
  play: PLAY_STORE_URL,
  appStore: AVAILABILITY.ios.storeUrl,
};

function read(key: LaunchKey, lc: Locale): string {
  return LAUNCH_3130_COPY[lc][key].replace(/\{(\w+)\}/g, (match, name) => LINKS[name] ?? match);
}

const byLocale = <T>(value: (lc: Locale) => T) =>
  Object.fromEntries(locales.map((lc) => [lc, value(lc)]));

export const launchText = (key: LaunchKey): Localized =>
  byLocale((lc) => read(key, lc)) as Localized;

export const launchList = (...keys: LaunchKey[]): LocalizedList =>
  byLocale((lc) => keys.map((k) => read(k, lc))) as LocalizedList;

/** Riga della tabella: `where` e' una chiave oppure un nome di piattaforma. */
export const launchRow = (what: LaunchKey, where: LaunchKey | "Android" | "iPhone"): LocalizedList =>
  byLocale((lc) => [
    read(what, lc),
    where === "Android" || where === "iPhone" ? where : read(where, lc),
  ]) as LocalizedList;
