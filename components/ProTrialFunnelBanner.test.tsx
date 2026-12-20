import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import ProTrialFunnelBanner from "./ProTrialFunnelBanner";
import { CTA_PLACEMENTS } from "@/lib/analytics/cta";
import { resolvePricingLocale } from "@/lib/content/pricing-page-copy";
import { locales } from "@/lib/i18n";

describe("ProTrialFunnelBanner", () => {
  it("rende su tutte e 15 le locale senza em dash, prezzi hardcodati o claim Founder", () => {
    for (const lc of locales) {
      const html = renderToStaticMarkup(
        <ProTrialFunnelBanner
          locale={lc}
          ctaLocation={CTA_PLACEMENTS.blogBottomTrial}
        />,
      );
      expect(html, `${lc} em dash`).not.toContain("—");
      expect(html, `${lc} founder`).not.toMatch(/founder/i);
      expect(html, `${lc} prices`).not.toMatch(/(€\s?\d|\d\s?€|\$\s?\d|\d\s?(USD|EUR))/);
      expect(html, `${lc} export claim`).not.toMatch(/esport|export/i);
      expect(html, `${lc} cta placement`).toContain('data-cta-placement="blog_bottom_trial"');
      expect(html, `${lc} cta id`).toContain('data-cta-id="store_buttons_blog_bottom_trial"');
      expect(html, `${lc} play store`).toContain("play.google.com");
      expect(html, `${lc} app store`).toContain("apps.apple.com");
      expect(html, `${lc} pricing link`).toContain(`href="/${resolvePricingLocale(lc)}/pricing"`);
      expect(html, `${lc} integrations link`).toContain(`href="/${lc}/integrations"`);
    }
  });
});
