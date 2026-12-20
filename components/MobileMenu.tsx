"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { CTA_IDS, CTA_PLACEMENTS } from "@/lib/analytics/cta";
import { PRICING_NAV_LABEL, resolvePricingLocale } from "@/lib/content/pricing-page-copy";
import type { Dictionary, Locale } from "@/lib/i18n";
import { resolveLabsLocale } from "@/lib/labs/locale-redirect";

const INTEGRATIONS_LABEL: Record<Locale, string> = {
  it: "Integrazioni",
  en: "Integrations",
  es: "Integraciones",
  de: "Integrationen",
  pt: "Integrações",
  fr: "Intégrations",
  pl: "Integracje",
  tr: "Entegrasyonlar",
  nl: "Integraties",
  ja: "連携",
  ko: "연동",
  sv: "Integrationer",
  da: "Integrationer",
  no: "Integrasjoner",
  fi: "Integraatiot",
};

const menuAriaLabels: Record<Locale, { open: string; close: string }> = {
  it: { open: "Apri menu", close: "Chiudi menu" },
  en: { open: "Open menu", close: "Close menu" },
  es: { open: "Abrir menú", close: "Cerrar menú" },
  de: { open: "Menü öffnen", close: "Menü schließen" },
  pt: { open: "Abrir menu", close: "Fechar menu" },
  fr: { open: "Ouvrir le menu", close: "Fermer le menu" },
  pl: { open: "Otwórz menu", close: "Zamknij menu" },
  tr: { open: "Menüyü aç", close: "Menüyü kapat" },
  nl: { open: "Menu openen", close: "Menu sluiten" },
  ja: { open: "メニューを開く", close: "メニューを閉じる" },
  ko: { open: "메뉴 열기", close: "메뉴 닫기" },
  sv: { open: "Öppna meny", close: "Stäng meny" },
  da: { open: "Åbn menu", close: "Luk menu" },
  no: { open: "Åpne meny", close: "Lukk meny" },
  fi: { open: "Avaa valikko", close: "Sulje valikko" },
};

export default function MobileMenu({
  dict,
  locale,
}: {
  /** Solo la chiave usata: componente client, tutto cio' che riceve finisce nei dati incorporati della pagina. */
  dict: Pick<Dictionary, "nav">;
  locale: Locale;
}) {
  const [open, setOpen] = useState(false);

  // Close on route change (popstate) and ESC
  useEffect(() => {
    const close = () => setOpen(false);
    window.addEventListener("popstate", close);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("popstate", close);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  // Prevent body scroll when open
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  const integrationsLabel = INTEGRATIONS_LABEL[locale] ?? "Integrations";

  return (
    <>
      {/* Hamburger button - hidden on md+ */}
      <button
        className="md:hidden flex flex-col justify-center items-center w-10 h-10 gap-[5px] rounded-lg hover:bg-white/5 transition-colors"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? (menuAriaLabels[locale]?.close || "Chiudi menu") : (menuAriaLabels[locale]?.open || "Apri menu")}
        aria-expanded={open}
        aria-controls="mobile-nav"
      >
        <span
          className={`block w-5 h-0.5 bg-text-primary rounded-full transition-all duration-200 origin-center ${
            open ? "rotate-45 translate-y-[6.5px]" : ""
          }`}
        />
        <span
          className={`block w-5 h-0.5 bg-text-primary rounded-full transition-all duration-200 ${
            open ? "opacity-0 scale-x-0" : ""
          }`}
        />
        <span
          className={`block w-5 h-0.5 bg-text-primary rounded-full transition-all duration-200 origin-center ${
            open ? "-rotate-45 -translate-y-[6.5px]" : ""
          }`}
        />
      </button>

      {/* Backdrop */}
      {open && (
        <div
          className="fixed inset-0 top-16 z-40 bg-black/40 md:hidden"
          onClick={() => setOpen(false)}
          aria-hidden
        />
      )}

      {/* Dropdown panel */}
      <div
        id="mobile-nav"
        className={`fixed inset-x-0 top-16 z-50 md:hidden bg-bg border-b border-white/[0.06] transition-all duration-200 ${
          open ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-2 pointer-events-none"
        }`}
      >
        <nav className="max-w-6xl mx-auto px-4 py-3 flex flex-col gap-0.5">
          <Link
            href={`/${locale}/integrations`}
            className="px-3 py-3 rounded-xl text-text-secondary hover:text-text-primary hover:bg-white/5 transition-colors"
            onClick={() => setOpen(false)}
          >
            {integrationsLabel}
          </Link>
          <Link
            href={`/${resolvePricingLocale(locale)}/pricing`}
            className="px-3 py-3 rounded-xl text-text-secondary hover:text-text-primary hover:bg-white/5 transition-colors"
            onClick={() => setOpen(false)}
          >
            {PRICING_NAV_LABEL[locale]}
          </Link>
          <Link
            href={`/${locale}/roadmap`}
            className="px-3 py-3 rounded-xl text-text-secondary hover:text-text-primary hover:bg-white/5 transition-colors"
            onClick={() => setOpen(false)}
          >
            Roadmap
          </Link>
          <Link
            href={`/${locale}/blog`}
            className="px-3 py-3 rounded-xl text-text-secondary hover:text-text-primary hover:bg-white/5 transition-colors"
            onClick={() => setOpen(false)}
          >
            Blog
          </Link>
          <Link
            href={`/${resolveLabsLocale(locale)}/labs`}
            data-testid="nav-labs-mobile"
            className="px-3 py-3 rounded-xl text-text-secondary hover:text-text-primary hover:bg-white/5 transition-colors"
            onClick={() => setOpen(false)}
          >
            Labs
          </Link>
          {/*
           * Sprint P0.13: rimosso il link "Beta" dalla navigazione mobile.
           * /beta resta raggiungibile SOLO via URL diretto — vedi Header.tsx.
           */}
          <Link
            href={`/${locale}/support`}
            className="px-3 py-3 rounded-xl text-text-secondary hover:text-text-primary hover:bg-white/5 transition-colors"
            onClick={() => setOpen(false)}
          >
            {dict.nav.support}
          </Link>
          <Link
            href={`/${locale}/privacy`}
            className="px-3 py-3 rounded-xl text-text-secondary hover:text-text-primary hover:bg-white/5 transition-colors"
            onClick={() => setOpen(false)}
          >
            {dict.nav.privacy}
          </Link>
          <div className="h-px bg-white/[0.06] my-1" />
          {/*
           * Sprint P0.10K: CTA statica e permanente, non piu' gated da
           * FounderClientGate — vedi Header.tsx per lo stesso cambio.
           *
           * Sprint P0.10K — Fase 7 (analytics): agganciata al layer
           * dichiarativo esistente (`data-cta-id`/`data-cta-placement`,
           * OutboundTracker). `data-cta-id` compare SOLO a pannello aperto:
           * da chiuso il pannello resta nel layout (e' nascosto con
           * opacity/translate per l'animazione, non con `display:none`) e
           * l'IntersectionObserver — che ignora opacity e visibility —
           * emetterebbe una `cta_view` fantasma ad ogni caricamento su
           * mobile, falsando il rapporto view/click. OutboundTracker osserva
           * anche le mutazioni di `data-cta-id`, quindi l'aggancio avviene
           * nell'istante in cui il menu si apre.
           */}
          <Link
            href={`/${locale}#download`}
            data-cta-id={open ? CTA_IDS.mobileMenuPrimary : undefined}
            data-cta-placement={CTA_PLACEMENTS.mobileMenuPrimary}
            className="mx-1 mb-1 flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl btn-cta text-sm font-medium"
            onClick={() => setOpen(false)}
          >
            {dict.nav.download} →
          </Link>
        </nav>
      </div>
    </>
  );
}
