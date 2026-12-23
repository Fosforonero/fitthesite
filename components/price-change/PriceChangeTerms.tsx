import type { Locale } from "@/lib/i18n";
import { priceChangeText } from "@/lib/price-change";

/**
 * Passaggio dei Termini (sezione acquisti). A differenza dell'avviso NON
 * scade: dice fino a quando valgono gli importi elencati sopra e quali valgono
 * dopo, quindi resta esatto prima e dopo il 15 gennaio 2027.
 */
export function PriceChangeTerms({ locale }: { locale: Locale }) {
  const body = priceChangeText("terms.body", locale);
  if (!body) return null;
  return (
    <p data-price-change-terms>
      <strong className="text-text-primary">{priceChangeText("terms.title", locale)}</strong> {body}
    </p>
  );
}
