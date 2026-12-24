/**
 * lib/price-change: fonte unica dell'annuncio sui prezzi del 15 gennaio 2027
 * (importi decisi da Matteo il 24/12/2026).
 *
 * - data di fine avviso: ./window.ts
 * - importi nuovi: le due costanti qui sotto; importi attuali: lib/pricing.ts
 * - testi: ./copy/<lingua>.json, chiavi piatte uguali in tutte le lingue. Gli
 *   importi nei testi sono segnaposto ({newLifetime}, ...): una traduzione non
 *   puo' cambiare una cifra, solo il formato (`format.price`, `format.decimal`).
 *
 * Una lingua con il file ancora vuoto non mostra l'avviso e manda l'articolo
 * alla versione inglese: nessun ripiego silenzioso. Il controllo di rilascio
 * `price-change:locales-check` resta rosso finche' ne manca una.
 *
 * Il 15/01/2027 vanno aggiornati lib/pricing.ts, i Termini e la pagina Prezzi:
 * l'avviso sparisce da solo, gli importi attuali no.
 */
import { resolvePricingLocale } from "@/lib/content/pricing-page-copy";
import { locales, type Locale } from "@/lib/i18n";
import type { Localized, LocalizedList } from "@/lib/blog/types";
import {
  PRICE_LIFETIME_ANDROID_RAW,
  PRICE_LIFETIME_IOS_RAW,
  PRICE_SUB_6M_RAW,
} from "@/lib/pricing";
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

/** Sblocco a vita dal 15/01/2027, Android e iPhone. */
export const NEW_PRICE_LIFETIME_RAW = "9.99";
/** Abbonamento dal 15/01/2027: resta semestrale, solo Android. */
export const NEW_PRICE_SUB_6M_RAW = "2.99";

export const PRICE_CHANGE_ARTICLE_SLUG = "nuovi-prezzi-fitmesh-pro-2027";

/** Articoli che citano importi o l'offerta di FitMesh Pro: mostrano l'avviso. */
export const PRICE_CHANGE_NOTICE_POSTS: ReadonlySet<string> = new Set([
  "fitmesh-gratis-prezzo-founder",
  "novita-fitmesh-su-app-store",
  "perche-diventare-founder-fitmesh",
  "fitmesh-sync-disponibile-google-play",
  "fitmesh-vs-alternative-sync",
]);

export type PriceChangeKey = keyof typeof it;
export const PRICE_CHANGE_KEYS = Object.keys(it) as PriceChangeKey[];

export const PRICE_CHANGE_COPY: Record<Locale, Partial<Record<PriceChangeKey, string>>> = {
  it, en, es, de, pt, fr, pl, tr, nl, ja, ko, sv, da, no, fi,
};

/** Lingue con tutte le chiavi: solo queste mostrano avviso e articolo. */
export function isPriceChangeLocaleComplete(lc: Locale): boolean {
  return PRICE_CHANGE_KEYS.every((k) => Boolean(PRICE_CHANGE_COPY[lc][k]?.trim()));
}

function placeholders(lc: Locale): Record<string, string> {
  const copy = PRICE_CHANGE_COPY[lc];
  const price = (raw: string) =>
    copy["format.price"]!.replaceAll("{n}", raw.replace(".", copy["format.decimal"]!));
  return {
    newLifetime: price(NEW_PRICE_LIFETIME_RAW),
    newSub: price(NEW_PRICE_SUB_6M_RAW),
    oldLifetimeAndroid: price(PRICE_LIFETIME_ANDROID_RAW),
    oldLifetimeIos: price(PRICE_LIFETIME_IOS_RAW),
    oldSub: price(PRICE_SUB_6M_RAW),
    pricingUrl: `/${resolvePricingLocale(lc)}/pricing`,
    // Slug canonico: BlogRenderer lo traduce nella lingua della pagina.
    pillarUrl: `/${lc}/blog/come-funziona-fitmesh`,
  };
}

/** Testo pronto da mostrare, o `undefined` se la lingua non e' completa. */
export function priceChangeText(key: PriceChangeKey, lc: Locale): string | undefined {
  if (!isPriceChangeLocaleComplete(lc)) return undefined;
  const values = placeholders(lc);
  return PRICE_CHANGE_COPY[lc][key]!.replace(/\{(\w+)\}/g, (match, name) => values[name] ?? match);
}

function byLocale<T>(read: (lc: Locale) => T): Record<string, T> {
  return Object.fromEntries(
    locales.filter(isPriceChangeLocaleComplete).map((lc) => [lc, read(lc)]),
  );
}

/** Campo `Localized` dell'articolo, con le sole lingue complete. */
export function priceChangeLocalized(key: PriceChangeKey): Localized {
  return byLocale((lc) => priceChangeText(key, lc)!) as Localized;
}

/** Campo `LocalizedList` dell'articolo: una voce per chiave. */
export function priceChangeList(...keys: PriceChangeKey[]): LocalizedList {
  return byLocale((lc) => keys.map((k) => priceChangeText(k, lc)!)) as LocalizedList;
}

/** Riga di tabella con un importo che non ha testo da tradurre. */
export function priceChangeAmountRow(
  label: PriceChangeKey,
  before: "oldLifetimeAndroid" | "oldLifetimeIos",
): LocalizedList {
  return byLocale((lc) => {
    const values = placeholders(lc);
    return [priceChangeText(label, lc)!, values[before], values.newLifetime];
  }) as LocalizedList;
}
