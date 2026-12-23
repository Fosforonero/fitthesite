/**
 * Gate di rilascio dell'annuncio sui prezzi del 15/01/2027: rosso finche' una
 * delle 15 lingue non ha tutti i testi in lib/price-change/copy. Una lingua
 * incompleta non mostra l'avviso, quindi senza questo controllo la mancanza
 * passerebbe inosservata.
 */
import { locales } from "@/lib/i18n";
import { PRICE_CHANGE_COPY, PRICE_CHANGE_KEYS } from "@/lib/price-change";

const problems = locales.flatMap((lc) => {
  const missing = PRICE_CHANGE_KEYS.filter((k) => !PRICE_CHANGE_COPY[lc][k]?.trim());
  return missing.length ? [`${lc}: mancano ${missing.length} chiavi su ${PRICE_CHANGE_KEYS.length}`] : [];
});

if (problems.length > 0) {
  console.error("❌ price-change:locales-check\n" + problems.map((p) => `  - ${p}`).join("\n"));
  process.exit(1);
}
console.log(`✅ price-change:locales-check: ${locales.length} lingue complete.`);
