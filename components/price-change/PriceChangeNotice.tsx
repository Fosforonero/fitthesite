import Link from "next/link";
import { PriceChangeGate } from "@/components/price-change/PriceChangeGate";
import { BLOG_POSTS_BY_SLUG } from "@/lib/blog/data";
import { blogLinkHref } from "@/lib/blog/indexability";
import type { Locale } from "@/lib/i18n";
import { PRICE_CHANGE_ARTICLE_SLUG, priceChangeText } from "@/lib/price-change";
import { isPriceChangeNoticeActive } from "@/lib/price-change/window";

/**
 * Avviso sul cambio prezzi del 15 gennaio 2027.
 *
 * `short` non contiene importi: e' la versione per la home e le pagine che per
 * regola non ne mostrano. `full` li riporta, con motivo e tutela di chi ha gia'
 * pagato. Una build successiva alla scadenza non genera nulla; le pagine
 * generate prima lo tolgono nel browser (PriceChangeGate).
 */
export function PriceChangeNotice({
  locale,
  variant = "full",
  className = "",
}: {
  locale: Locale;
  variant?: "full" | "short";
  className?: string;
}) {
  const title = priceChangeText("notice.title", locale);
  if (!title || !isPriceChangeNoticeActive()) return null;
  const href = blogLinkHref(BLOG_POSTS_BY_SLUG[PRICE_CHANGE_ARTICLE_SLUG], locale);

  return (
    <PriceChangeGate>
      <aside
        aria-label={title}
        data-price-change-notice={variant}
        className={`rounded-card border border-brand-aqua/30 bg-brand-aqua/[0.06] p-5 text-left text-sm leading-relaxed text-text-secondary ${className}`}
      >
        <p className="text-base font-semibold text-text-primary">{title}</p>
        {variant === "short" ? (
          <p className="mt-2">{priceChangeText("notice.short", locale)}</p>
        ) : (
          <>
            <p className="mt-2">{priceChangeText("notice.amounts", locale)}</p>
            <p className="mt-2">{priceChangeText("notice.owners", locale)}</p>
            <p className="mt-2">{priceChangeText("notice.reason", locale)}</p>
          </>
        )}
        {href && (
          <Link
            href={href}
            className="mt-3 inline-block font-medium text-brand-aqua underline underline-offset-4 hover:text-brand-green"
          >
            {priceChangeText("notice.link", locale)}
          </Link>
        )}
      </aside>
    </PriceChangeGate>
  );
}
