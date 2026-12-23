"use client";

import { useEffect, useState, type ReactNode } from "react";
import { PRICE_CHANGE_AT_MS, isPriceChangeNoticeActive } from "@/lib/price-change/window";

// Oltre 2^31-1 ms setTimeout scatta subito: si aspetta a tratti.
const MAX_DELAY_MS = 2_147_000_000;

/**
 * Toglie l'avviso alla scadenza anche da una pagina generata prima. Il primo
 * render e' sempre visibile, uguale all'HTML del server: l'orologio si legge
 * solo dopo l'hydration, quindi non c'e' mismatch.
 */
export function PriceChangeGate({ children }: { children: ReactNode }) {
  const [active, setActive] = useState(true);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      if (!isPriceChangeNoticeActive()) {
        setActive(false);
        return;
      }
      timer = setTimeout(check, Math.min(PRICE_CHANGE_AT_MS - Date.now(), MAX_DELAY_MS));
    };
    check();
    return () => clearTimeout(timer);
  }, []);

  return active ? <>{children}</> : null;
}
