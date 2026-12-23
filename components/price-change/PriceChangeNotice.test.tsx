import { act, cleanup, render } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AboutPage from "@/app/(frontend)/[locale]/(marketing)/about/page";
import TermsPage from "@/app/(frontend)/[locale]/(marketing)/terms/page";
import { PRICE_CHANGE_AT_MS } from "@/lib/price-change/window";
import { PriceChangeNotice } from "./PriceChangeNotice";

const SELECTOR = "[data-price-change-notice]";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(PRICE_CHANGE_AT_MS - 1000);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("PriceChangeNotice", () => {
  it("prima della scadenza e' gia' nell'HTML del server, con nome accessibile e link", () => {
    const html = renderToString(<PriceChangeNotice locale="it" />);
    expect(html).toContain('aria-label="Nuovi prezzi dal 15 gennaio 2027"');
    expect(html).toContain("€14,99");
    expect(html).toContain('href="/it/blog/nuovi-prezzi-fitmesh-pro-2027"');
  });

  it("la variante breve non mostra importi", () => {
    expect(renderToString(<PriceChangeNotice locale="en" variant="short" />)).not.toContain("€");
  });

  it("dalla mezzanotte il server non lo genera", () => {
    vi.setSystemTime(PRICE_CHANGE_AT_MS);
    expect(renderToString(<PriceChangeNotice locale="it" />)).toBe("");
  });

  it("pagina aperta a cavallo della mezzanotte: sparisce da solo", () => {
    const { container } = render(<PriceChangeNotice locale="it" />);
    expect(container.querySelector(SELECTOR)).not.toBeNull();
    act(() => void vi.advanceTimersByTime(999));
    expect(container.querySelector(SELECTOR)).not.toBeNull();
    act(() => void vi.advanceTimersByTime(1));
    expect(container.querySelector(SELECTOR)).toBeNull();
  });

  it("attesa oltre il limite di setTimeout: non sparisce in anticipo", () => {
    vi.setSystemTime(PRICE_CHANGE_AT_MS - 40 * 86_400_000);
    const { container } = render(<PriceChangeNotice locale="it" />);
    act(() => void vi.advanceTimersByTime(39 * 86_400_000));
    expect(container.querySelector(SELECTOR)).not.toBeNull();
    act(() => void vi.advanceTimersByTime(86_400_000));
    expect(container.querySelector(SELECTOR)).toBeNull();
  });

  it("HTML generato prima e aperto dopo: hydration senza errori, poi sparisce", async () => {
    const tree = <PriceChangeNotice locale="it" />;
    const container = document.createElement("div");
    container.innerHTML = renderToString(tree);
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const onRecoverableError = vi.fn();
    // L'albero e' quello serializzato dal server prima della scadenza: nel
    // browser gira solo il componente client.
    const serverOutput = PriceChangeNotice({ locale: "it" });
    vi.setSystemTime(PRICE_CHANGE_AT_MS + 86_400_000);
    const root = await act(async () => hydrateRoot(container, serverOutput, { onRecoverableError }));
    expect(container.querySelector(SELECTOR)).toBeNull();
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
    act(() => root.unmount());
  });

  it("una lingua senza testi non mostra nulla", async () => {
    vi.resetModules();
    vi.doMock("@/lib/price-change/copy/fi.json", () => ({ default: {} }));
    const fresh = await import("./PriceChangeNotice");
    expect(renderToString(<fresh.PriceChangeNotice locale="fi" />)).toBe("");
    vi.doUnmock("@/lib/price-change/copy/fi.json");
  });
});

describe("superfici", () => {
  it("/about mostra l'avviso breve prima e non dopo", async () => {
    const page = () => AboutPage({ params: Promise.resolve({ locale: "it" }) });
    expect(renderToString(await page())).toContain('data-price-change-notice="short"');
    vi.setSystemTime(PRICE_CHANGE_AT_MS);
    expect(renderToString(await page())).not.toContain("data-price-change-notice");
  });

  it("i Termini tengono il passaggio anche dopo, perche' gli importi sopra hanno una scadenza", async () => {
    vi.setSystemTime(PRICE_CHANGE_AT_MS + 1);
    const html = renderToString(await TermsPage({ params: Promise.resolve({ locale: "en" }) }));
    expect(html).toContain("purchases completed through January 14, 2027");
    expect(html).toContain("€14.99");
  });
});
