import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { PROVIDER_CALLBACK_AMMESSI } from "./callback-provider-ammessi";

const PAGINA = join(process.cwd(), "app/(frontend)/oauth/[provider]/callback/page.tsx");

describe("pagina di ripiego /oauth/<provider>/callback", () => {
  it("non inoltra piu' un code Polar allo schema dell'app", () => {
    expect(PROVIDER_CALLBACK_AMMESSI.has("polar")).toBe(false);
  });

  it("gli altri provider della pagina restano invariati", () => {
    expect([...PROVIDER_CALLBACK_AMMESSI].sort()).toEqual(["fitbit", "oura", "withings"]);
  });

  it("cablaggio: la pagina usa questo elenco e non ne ha uno proprio", () => {
    const s = readFileSync(PAGINA, "utf8");
    expect(s).toContain("from '@/lib/oauth/callback-provider-ammessi'");
    expect(s).toMatch(/const ALLOWED_PROVIDERS = PROVIDER_CALLBACK_AMMESSI;/);
    expect(s).not.toMatch(/new Set\(\[[^\]]*'polar'/);
  });
});
