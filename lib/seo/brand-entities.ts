export interface BrandEntityNode {
  "@type": "Thing";
  name: string;
  sameAs: string;
}

const BRAND_SAME_AS: Record<string, { name: string; sameAs: string }> = {
  apple: {
    name: "Apple",
    sameAs: "https://en.wikipedia.org/wiki/Apple_Inc.",
  },
  garmin: {
    name: "Garmin",
    sameAs: "https://en.wikipedia.org/wiki/Garmin",
  },
  google: {
    name: "Google",
    sameAs: "https://en.wikipedia.org/wiki/Google",
  },
  samsung: {
    name: "Samsung",
    sameAs: "https://en.wikipedia.org/wiki/Samsung_Electronics",
  },
  fitbit: {
    name: "Fitbit",
    sameAs: "https://en.wikipedia.org/wiki/Fitbit",
  },
  polar: {
    name: "Polar Electro",
    sameAs: "https://en.wikipedia.org/wiki/Polar_Electro",
  },
  suunto: {
    name: "Suunto",
    sameAs: "https://en.wikipedia.org/wiki/Suunto",
  },
  huawei: {
    name: "Huawei",
    sameAs: "https://en.wikipedia.org/wiki/Huawei",
  },
  oura: {
    name: "Oura Health",
    sameAs: "https://en.wikipedia.org/wiki/Oura_Health",
  },
  strava: {
    name: "Strava",
    sameAs: "https://en.wikipedia.org/wiki/Strava",
  },
  withings: {
    name: "Withings",
    sameAs: "https://en.wikipedia.org/wiki/Withings",
  },
  xiaomi: {
    name: "Xiaomi",
    sameAs: "https://en.wikipedia.org/wiki/Xiaomi",
  },
  amazfit: {
    name: "Amazfit",
    sameAs: "https://en.wikipedia.org/wiki/Zepp_Health",
  },
  whoop: {
    name: "WHOOP",
    sameAs: "https://en.wikipedia.org/wiki/WHOOP",
  },
  "health connect": {
    name: "Health Connect",
    sameAs: "https://health.google/health-connect-android/",
  },
  "apple health": {
    name: "Apple Health",
    sameAs: "https://en.wikipedia.org/wiki/Health_(Apple)",
  },
  "apple salute": {
    name: "Apple Health",
    sameAs: "https://en.wikipedia.org/wiki/Health_(Apple)",
  },
};

export function brandEntityNodes(brands: string[] | undefined): BrandEntityNode[] {
  if (!brands?.length) return [];
  const seen = new Set<string>();
  const out: BrandEntityNode[] = [];
  for (const raw of brands) {
    const key = raw.trim().toLowerCase();
    const match = BRAND_SAME_AS[key];
    if (!match || seen.has(match.sameAs)) continue;
    seen.add(match.sameAs);
    out.push({
      "@type": "Thing",
      name: match.name,
      sameAs: match.sameAs,
    });
  }
  return out;
}
