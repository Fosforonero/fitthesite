/**
 * lib/pricing.ts — UNICA FONTE DI VERITÀ per i prezzi di FitMesh Pro
 *
 * Per cambiare un prezzo: modifica SOLO questo file, poi aggiorna manualmente
 * i due punti di sync JSON elencati qui sotto (non possono importare TypeScript).
 *
 * ─── PUNTI DI SYNC MANUALE ────────────────────────────────────────────────
 *  1. lib/dictionaries/en.json   riga 13  →  hero.pricing
 *     valore attuale: "One-time purchase €5.99 · secure payment via Google Play"
 *     costante usata: PRICING.lifetimeAndroid.en
 *
 *  2. lib/dictionaries/it.json   riga 13  →  hero.pricing
 *     valore attuale: "Acquisto unico €5,99 · pagamento sicuro Google Play"
 *     costante usata: PRICING.lifetimeAndroid.it
 *
 *  3. lib/blog/posts/fitmesh-gratis-prezzo-founder.ts  →  sezioni prezzo + FAQ
 *     cita "al lancio €1,99 ogni 6 mesi" e "€5,99 Android / €5,99 iPhone"
 *     piu' le analogie caffe'/pizza. Aggiornare le cifre qui se cambiano.
 * ──────────────────────────────────────────────────────────────────────────
 *
 * ─── Sprint P0.10K — chiusura commerciale del sito ────────────────────────
 *  a) COPERTURA 15 LOCALE. Le stringhe display si fermavano a 8 locale
 *     (it/en/es/de/pt/fr/pl/tr): nl, ja, ko, sv, da, no, fi cadevano sul
 *     fallback `en` di p(). Aggiunte tutte e 7. Provenienza — nessuna
 *     traduzione automatica: lib/content/about-copy.ts (metaDescription, 15
 *     locale, contiene gia' "acquisto unico da €5,99" nella forma e nella
 *     punteggiatura corretta per ogni lingua: "od €5,99", "vanaf €5,99",
 *     "€5.99から", "€5.99부터", "från/fra €5,99", "alkaen €5,99") e
 *     lib/dictionaries/<loc>.json → hero.pricing (forma locale di "ogni 6
 *     mesi": "per 6 maanden", "6ヶ月", "6개월", "var 6:e månad",
 *     "hver 6. måned", "joka kuusi kuukautta").
 *     Il separatore decimale segue la convenzione della lingua cosi' come gia'
 *     scritta a mano in about-copy: virgola ovunque, punto per ja/ko.
 *
 *  b) `founderPromo` RIMOSSA. Era la frase promozionale del programma per i
 *     primi mille account: con la chiusura commerciale del sito non ha piu'
 *     alcun consumer (verificato con grep su app/components/lib: restavano
 *     solo le citazioni del NOME dentro i guardrail tools/check-founder-*.ts,
 *     che controllano il testo dei file e non importano questo modulo).
 *     `founderSeats` resta: e' la stessa informazione in forma di "fact"
 *     storico e i guardrail la citano come SSOT ammessa per i contesti
 *     storici/legali. Nessuna delle due puo' comparire su una superficie che
 *     presenta l'offerta corrente — invariante verificata da
 *     founder:commercial-truth-check (check 2).
 */

import type { Locale } from "@/lib/i18n";

// ── Valori numerici raw (usati nei JSON-LD schema.org) ────────────────────
/** Prezzo Android lifetime in euro (valore numerico grezzo per JSON-LD) */
export const PRICE_LIFETIME_ANDROID_RAW = "5.99" as const;
/** Prezzo iPhone lifetime in euro (valore numerico grezzo per JSON-LD) */
export const PRICE_LIFETIME_IOS_RAW = "5.99" as const;
/** Prezzo abbonamento 6 mesi in euro (valore numerico grezzo) */
export const PRICE_SUB_6M_RAW = "1.99" as const;

// ── Stringhe display localizzate ─────────────────────────────────────────

/** Oggetto centralizzato con tutte le stringhe display per i prezzi */
export const PRICING = {
  /** Abbonamento semestrale — stesso prezzo su Android e iPhone */
  subSixMonths: {
    it: "€1,99",
    en: "€1.99",
    es: "€1,99",
    de: "€1,99",
    pt: "€1,99",
    fr: "€1,99",
    pl: "€1,99",
    tr: "€1,99",
    nl: "€1,99",
    ja: "€1.99",
    ko: "€1.99",
    sv: "€1,99",
    da: "€1,99",
    no: "€1,99",
    fi: "€1,99",
  },
  /** Acquisto unico su Android (Play Store) */
  lifetimeAndroid: {
    it: "€5,99",
    en: "€5.99",
    es: "€5,99",
    de: "€5,99",
    pt: "€5,99",
    fr: "€5,99",
    pl: "€5,99",
    tr: "€5,99",
    nl: "€5,99",
    ja: "€5.99",
    ko: "€5.99",
    sv: "€5,99",
    da: "€5,99",
    no: "€5,99",
    fi: "€5,99",
  },
  /** Acquisto unico su iPhone (App Store) */
  lifetimeIos: {
    it: "€5,99",
    en: "€5.99",
    es: "€5,99",
    de: "€5,99",
    pt: "€5,99",
    fr: "€5,99",
    pl: "€5,99",
    tr: "€5,99",
    nl: "€5,99",
    ja: "€5.99",
    ko: "€5.99",
    sv: "€5,99",
    da: "€5,99",
    no: "€5,99",
    fi: "€5,99",
  },

  // ── Frasi composte riusabili ─────────────────────────────────────────

  /**
   * "€5,99 su Android · €5,99 su iPhone"
   * Preposizione locale da dictionaries hero.badge ("Disponibile su Android e
   * iOS" → "op", "på"). fi usa la forma senza preposizione (identica a
   * lifetimeBothShort): il repo non ha un caso locativo umano da riusare per
   * "su Android", e non lo si inventa.
   */
  lifetimeBoth: {
    it: "€5,99 su Android · €5,99 su iPhone",
    en: "€5.99 on Android · €5.99 on iPhone",
    es: "€5,99 en Android · €5,99 en iPhone",
    de: "€5,99 auf Android · €5,99 auf iPhone",
    pt: "€5,99 no Android · €5,99 no iPhone",
    fr: "€5,99 sur Android · €5,99 sur iPhone",
    pl: "€5,99 na Android · €5,99 na iPhone",
    tr: "Android'de €5,99 · iPhone'da €5,99",
    nl: "€5,99 op Android · €5,99 op iPhone",
    ja: "Android €5.99 · iPhone €5.99",
    ko: "Android €5.99 · iPhone €5.99",
    sv: "€5,99 på Android · €5,99 på iPhone",
    da: "€5,99 på Android · €5,99 på iPhone",
    no: "€5,99 på Android · €5,99 på iPhone",
    fi: "€5,99 Android · €5,99 iPhone",
  },
  /** "€5,99 Android · €5,99 iPhone" (versione compatta senza preposizione) */
  lifetimeBothShort: {
    it: "€5,99 Android · €5,99 iPhone",
    en: "€5.99 Android · €5.99 iPhone",
    es: "€5,99 Android · €5,99 iPhone",
    de: "€5,99 Android · €5,99 iPhone",
    pt: "€5,99 Android · €5,99 iPhone",
    fr: "€5,99 Android · €5,99 iPhone",
    pl: "€5,99 Android · €5,99 iPhone",
    tr: "€5,99 Android · €5,99 iPhone",
    nl: "€5,99 Android · €5,99 iPhone",
    ja: "Android €5.99 · iPhone €5.99",
    ko: "Android €5.99 · iPhone €5.99",
    sv: "€5,99 Android · €5,99 iPhone",
    da: "€5,99 Android · €5,99 iPhone",
    no: "€5,99 Android · €5,99 iPhone",
    fi: "€5,99 Android · €5,99 iPhone",
  },
  /**
   * "da €5,99" / "from €5.99" — per contesti che citano solo il prezzo minimo.
   * Le 7 locale nuove riusano verbatim la forma di ABOUT_COPY.metaDescription.
   */
  fromLifetime: {
    it: "da €5,99",
    en: "from €5.99",
    es: "desde €5,99",
    de: "ab €5,99",
    pt: "a partir de €5,99",
    fr: "à partir de €5,99",
    pl: "od €5,99",
    tr: "€5,99'dan itibaren",
    nl: "vanaf €5,99",
    ja: "€5.99から",
    ko: "€5.99부터",
    sv: "från €5,99",
    da: "fra €5,99",
    no: "fra €5,99",
    fi: "alkaen €5,99",
  },
  /** "€1,99/6 mesi" / "€1.99/6mo" */
  subSixMonthsLabel: {
    it: "€1,99/6 mesi",
    en: "€1.99/6mo",
    es: "€1,99/6 meses",
    de: "€1,99/6 Monate",
    pt: "€1,99/6 meses",
    fr: "€1,99/6 mois",
    pl: "€1,99/6 mies.",
    tr: "€1,99/6 ay",
    nl: "€1,99/6 maanden",
    ja: "€1.99/6ヶ月",
    ko: "€1.99/6개월",
    sv: "€1,99/6 månader",
    da: "€1,99/6 måneder",
    no: "€1,99/6 måneder",
    fi: "€1,99/6 kuukautta",
  },
  /** "€1,99 ogni 6 mesi" / "€1.99 every 6 months" */
  subSixMonthsFull: {
    it: "€1,99 ogni 6 mesi",
    en: "€1.99 every 6 months",
    es: "€1,99 cada 6 meses",
    de: "€1,99 alle 6 Monate",
    pt: "€1,99 a cada 6 meses",
    fr: "€1,99 tous les 6 mois",
    pl: "€1,99 co 6 miesięcy",
    tr: "€1,99 6 ayda bir",
    nl: "€1,99 per 6 maanden",
    ja: "6ヶ月ごとに €1.99",
    ko: "6개월마다 €1.99",
    sv: "€1,99 var 6:e månad",
    da: "€1,99 hver 6. måned",
    no: "€1,99 hver 6. måned",
    fi: "€1,99 joka kuusi kuukautta",
  },

  // ── Fact storico Founder (NON un'offerta corrente) ───────────────────
  // Allineato ai Termini di servizio: i primi mille account registrati entro
  // la data di chiusura hanno ricevuto il Pro a vita gratis, senza condizioni
  // (nessuna recensione richiesta). Vedi app/.../terms/page.tsx e
  // lib/founder/historical-note.ts. Da Sprint P0.10K il sito non propone piu'
  // l'adesione: questa stringa vale solo per contesti storici/legali e NON
  // deve comparire su homepage/header/footer/menu/beta.

  /** "Primi 1000 account: Pro a vita gratis" (versione fact/etichetta) */
  founderSeats: {
    it: "Primi 1000 account: Pro a vita gratis",
    en: "First 1,000 accounts: lifetime Pro free",
    es: "Primeros 1000 cuentas: Pro de por vida gratis",
    de: "Erste 1000 Konten: lebenslanges Pro gratis",
    pt: "Primeiras 1000 contas: Pro vitalício grátis",
    fr: "1000 premiers comptes : Pro à vie gratuit",
    pl: "Pierwsze 1000 kont: dożywotnie Pro za darmo",
    tr: "İlk 1000 hesap: ömür boyu ücretsiz Pro",
  },
} as const;

/** Helper: ritorna la stringa display per la locale corrente (fallback en) */
export function p(key: keyof typeof PRICING, locale: Locale): string {
  const entry = PRICING[key] as Record<string, string>;
  return entry[locale] ?? entry["en"];
}
