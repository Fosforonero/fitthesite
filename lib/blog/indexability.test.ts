import { describe, expect, it } from "vitest";
import { BLOG_POSTS } from "./data";
import { blogLinkHref, isBlogVariantIndexable, isPostLocaleComplete } from "./indexability";
import { locales, type Locale } from "@/lib/i18n";
import { filterBlogContentForLocale } from "./locale-filter";
import type { BlogPost, BlogQA } from "./types";

/**
 * P1.3M — test di regressione FOCALIZZATO su `health-connect-vs-samsung-health`
 * (il pillar Samsung Health/Health Connect/Google Health), non una whitelist
 * sitewide. La scansione generale delle 97 combinazioni post/locale con la
 * stessa causa (root cause: `secondaryKeywords` senza chiave es/de, o di
 * lunghezza diversa altrove) e' debito tecnico separato, tracciato come
 * P1.3Q con baseline esterna in `docs/seo/blog-locale-near-miss-baseline.json`
 * + guardrail dedicato (`tools/check-blog-locale-near-miss.ts`), non qui:
 * niente whitelist opaca dentro il codice del test, come richiesto.
 */
describe("health-connect-vs-samsung-health: regressione locale P1.3M", () => {
  const post = BLOG_POSTS.find((p) => p.slug === "health-connect-vs-samsung-health");

  it("il post esiste", () => {
    expect(post).toBeDefined();
  });

  it("tutte le 11 traduzioni storiche restano indicizzabili (nessuna variante degradata)", () => {
    for (const lc of ["it", "en", "es", "de", "pt", "fr", "pl", "tr", "nl", "ja", "ko"] as const) {
      expect(isBlogVariantIndexable(post!, lc), `locale ${lc} dovrebbe essere indicizzabile`).toBe(true);
    }
  });

  it("DE ed ES sono diventate indicizzabili dopo il fix secondaryKeywords (prima erano noindex)", () => {
    expect(isPostLocaleComplete(post!, "de")).toBe(true);
    expect(isPostLocaleComplete(post!, "es")).toBe(true);
  });

  it("nessuna locale restituisce corpo/FAQ inglese involontario: ogni sezione/FAQ visibile per una locale ha un valore per quella locale, non un fallback silenzioso su `en`/`it`", () => {
    for (const lc of ["it", "en", "es", "de", "pt", "fr", "pl", "tr", "nl", "ja", "ko"] as const) {
      const visibleBody = filterBlogContentForLocale(post!.body, lc);
      for (const section of visibleBody) {
        const textNode = "text" in section ? section.text : "body" in section ? section.body : null;
        if (!textNode) continue;
        expect(
          (textNode as Record<string, string | undefined>)[lc],
          `${lc}: una sezione visibile non ha un proprio testo in questa locale (fallback silenzioso)`,
        ).toBeDefined();
      }
      const visibleFaq = filterBlogContentForLocale(post!.faq ?? [], lc);
      for (const f of visibleFaq) {
        expect((f.q as Record<string, string | undefined>)[lc]).toBeDefined();
        expect((f.a as Record<string, string | undefined>)[lc]).toBeDefined();
      }
    }
  });
});

describe("P1.29-IMG-E: cover dedicate round 5 (solo i due post che superano la fact review)", () => {
  const EXPECTED: Record<string, { type: string; file: string; locales: string[] }> = {
    "efficienza-del-sonno-formula-calcolo": { type: "sleepEfficiencyMorning", file: "sleep-efficiency-morning.webp", locales: ["it", "en"] },
    "novita-passi-piu-affidabili": { type: "dailyStepsCityWalk", file: "daily-steps-city-walk.webp", locales: ["it", "en", "de", "fr"] },
  };
  // Post del round 5 bloccati dalla fact review: la cover resta quella di prima.
  const BLOCKED: Record<string, string> = {
    "fitmesh-sync-disponibile-google-play": "news",
    "anello-orologio-scenari-reali": "ring",
    "novita-fonte-del-dato": "news",
  };

  it("mappatura univoca, alt su tutte e sole le varianti indicizzabili, post bloccati invariati", async () => {
    const { coverAlt, coverSrc, COVER_FILE, POST_COVER } = await import("./covers");
    const { tl } = await import("./types");
    const { locales } = await import("@/lib/i18n");
    const nordicOverlay = (await import("./nordic-overlay.json")).default;
    const { applyNordicOverlay } = await import("./nordic-overlay");

    for (const [slug, cover] of Object.entries(BLOCKED)) {
      expect(POST_COVER[slug], `[${slug}] bloccato: cover invariata`).toBe(cover);
    }

    let checked = 0;
    for (const [slug, { type, file, locales: expectedLocales }] of Object.entries(EXPECTED)) {
      expect(POST_COVER[slug], `[${slug}] tipo cover`).toBe(type);
      expect(COVER_FILE[type as keyof typeof COVER_FILE]).toBe(file);
      expect(Object.entries(POST_COVER).filter(([s, t]) => t === type && s !== slug)).toEqual([]);

      const rawPost = BLOG_POSTS.find((p) => p.slug === slug);
      expect(rawPost, `post ${slug}`).toBeDefined();
      expect(coverSrc(rawPost!)).toBe(`/blog/covers/${file}`);
      const post = JSON.parse(JSON.stringify(rawPost!)) as BlogPost;
      applyNordicOverlay(post, nordicOverlay as any);

      const indexable = locales.filter((lc) => isBlogVariantIndexable(post, lc));
      expect(indexable, `[${slug}] varianti indicizzabili`).toEqual(expectedLocales);
      for (const lc of locales) {
        const explicitAlt = post.coverAlt?.[lc];
        if (!indexable.includes(lc)) {
          expect(explicitAlt, `[${slug}][${lc}] nessun coverAlt fuori dalle varianti indicizzabili`).toBeUndefined();
          continue;
        }
        checked++;
        expect(explicitAlt, `[${slug}][${lc}] coverAlt mancante`).toBeDefined();
        expect(coverAlt(post, lc)).toBe(explicitAlt);
        expect(explicitAlt).not.toBe(tl(post.hero.title, lc));
        expect(explicitAlt!).not.toMatch(/\u2014/);
        expect(explicitAlt!).not.toMatch(/garmin|fitbit|samsung|galaxy|apple|iphone|android|health connect|google/i);
      }
    }
    expect(checked).toBe(6);
  });
});

describe("fitmesh-sync-disponibile-google-play: assenza markdown nelle FAQ (P1.25-A)", () => {
  const rawPost = BLOG_POSTS.find((p) => p.slug === "fitmesh-sync-disponibile-google-play");

  it("nessuna FAQ (domanda o risposta) contiene sintassi markdown di link [testo](url) in nessuna delle 13 lingue indicizzabili", async () => {
    expect(rawPost).toBeDefined();
    const nordicOverlay = (await import("./nordic-overlay.json")).default;
    const { applyNordicOverlay } = await import("./nordic-overlay");
    const post = JSON.parse(JSON.stringify(rawPost!)) as BlogPost;
    applyNordicOverlay(post, nordicOverlay as any);

    const indexableLocales = [
      "it", "en", "es", "de", "pt", "fr", "pl", "tr", "nl", "ja", "ko", "sv", "da",
    ] as const;

    const markdownLinkPattern = /\[([^\]]+)\]\(([^)]+)\)/;

    for (const lc of indexableLocales) {
      const visibleFaq = filterBlogContentForLocale(post.faq ?? [], lc);
      expect(visibleFaq.length, `locale ${lc} deve avere almeno una FAQ`).toBeGreaterThan(0);

      for (const faqItem of visibleFaq) {
        const q = (faqItem.q as Record<string, string | undefined>)[lc] ?? "";
        const a = (faqItem.a as Record<string, string | undefined>)[lc] ?? "";

        expect(q, `[${lc}] FAQ domanda non deve contenere markdown link: "${q}"`).not.toMatch(markdownLinkPattern);
        expect(a, `[${lc}] FAQ risposta non deve contenere markdown link: "${a}"`).not.toMatch(markdownLinkPattern);
      }
    }
  });
});

describe("diversificazione cover P1.26-IMG-A/B: alt text dedicato per le 6 nuove cover (incluso overlay nordico)", () => {
  const targetSlugs = [
    "anello-smart-guida-completa",
    "migliori-anelli-economici",
    "sleep-tracker-comparison-2026",
    "vo2-max-wearable-comparison-2026",
    "anello-vs-smartwatch",
    "piu-smartwatch-insieme-dati-doppi",
  ] as const;

  it("ogni variante indicizzabile dei 6 post (56 complessive con overlay nordico) ha un coverAlt esplicito che non ricade sull'H1 (hero.title)", async () => {
    const { coverAlt } = await import("./covers");
    const { tl } = await import("./types");
    const { locales } = await import("@/lib/i18n");
    const nordicOverlay = (await import("./nordic-overlay.json")).default;
    const { applyNordicOverlay } = await import("./nordic-overlay");

    let totalCheckedVariants = 0;

    for (const slug of targetSlugs) {
      const rawPost = BLOG_POSTS.find((p) => p.slug === slug);
      expect(rawPost, `post ${slug} deve esistere in BLOG_POSTS`).toBeDefined();

      const post = JSON.parse(JSON.stringify(rawPost!)) as BlogPost;
      applyNordicOverlay(post, nordicOverlay as any);

      for (const lc of locales) {
        if (!isBlogVariantIndexable(post, lc)) continue;

        totalCheckedVariants++;
        const explicitAlt = post.coverAlt?.[lc];
        expect(
          explicitAlt,
          `[${slug}][${lc}] coverAlt esplicito mancante per variante indicizzabile`,
        ).toBeDefined();
        expect(
          explicitAlt!.trim().length,
          `[${slug}][${lc}] coverAlt non deve essere vuoto`,
        ).toBeGreaterThan(0);

        const renderedAlt = coverAlt(post, lc);
        const h1 = tl(post.hero.title, lc);

        expect(
          renderedAlt,
          `[${slug}][${lc}] coverAlt (${renderedAlt}) non deve ricadere su H1/hero.title (${h1})`,
        ).not.toBe(h1);
        expect(renderedAlt).toBe(explicitAlt);
      }
    }

    // 4 post con 13 varianti indicizzabili (52) + 2 post con 2 varianti indicizzabili (4) = 56
    expect(totalCheckedVariants).toBe(56);
  });
});

describe("P0.27 verità editoriale su pillar e guide ad alta esposizione", () => {
  it("guida-sync-wearable-2026 non contiene claim non verificati", () => {
    const post = BLOG_POSTS.find((p) => p.slug === "guida-sync-wearable-2026");
    expect(post).toBeDefined();
    const str = JSON.stringify(post).toLowerCase();

    // 1. Assenza metrica non verificata "90% dei problemi"
    expect(str).not.toContain("90% dei problemi");
    expect(str).not.toContain("90% of problems");
    expect(str).not.toContain("90 % der probleme");
    expect(str).not.toContain("90% de los problemas");

    // 2. Assenza promessa dashboard web nella guida sync
    expect(str).not.toContain("dashboard web inclusa");
    expect(str).not.toContain("web dashboard included");

    // 3. Assenza pretesa "evita i conflitti di configurazione più comuni"
    expect(str).not.toContain("evita i conflitti di configurazione più comuni");
    expect(str).not.toContain("avoids the most common setup conflicts");

    // 4. Oura non deve essere categorizzato come non scrivente su HC ed esplicita Gen2 vs Gen3/Ring 4
    expect(str).not.toContain("oura e huawei no: richiedono oauth");
    expect(str).not.toContain("oura and huawei don't: they require oauth");
    expect(str).toContain("gen2 senza abbonamento; gen3 e ring 4 con membership attiva");
    expect(str).toContain("oura cloud api v2 (api esterna; non integrata direttamente in fitmesh)");

    // 5. Huawei: nessun percorso ufficiale documentato e nessuna integrazione diretta FitMesh
    expect(str).not.toContain("huawei watch (con hms)");
    expect(str).not.toContain("huawei watch (with hms)");
    expect(str).toContain("nessun percorso ufficiale health connect (bridge terzi da valutare)");
    expect(str).toContain("huawei health kit (non integrato direttamente in fitmesh)");

    // 6. Founder CTA allineata alla regola storica SSOT senza conteggi non verificati
    expect(str).not.toContain("hanno ottenuto il pro a vita");
    expect(str).not.toContain("ottengono il pro a vita");
    expect(str).toContain("l'idoneità founder era riservata a un massimo di 1.000 account registrati entro il 31 luglio 2026 con prima sincronizzazione reale entro 14 giorni dalla registrazione");
    expect(str).toContain("fitmesh sync è disponibile per android e ios");
  });

  it("colmi-ring-fitmesh descrive la priorità di sorgente e non dichiara Founder attivo", () => {
    const post = BLOG_POSTS.find((p) => p.slug === "colmi-ring-fitmesh");
    expect(post).toBeDefined();
    const str = JSON.stringify(post).toLowerCase();

    // 1. Assenza claim assoluto di fusione ed eliminazione doppi conteggi
    expect(str).not.toContain("elimina i doppi conteggi");
    expect(str).not.toContain("eliminates double counting");
    expect(str).not.toContain("la fusione multi-device: niente doppi conteggi");

    // 2. CTA Founder al passato storico SSOT senza claim non verificati e con riconoscimento iOS
    expect(str).not.toContain("i primi 1.000 account");
    expect(str).not.toContain("ottengono il pro a vita");
    expect(str).not.toContain("hanno ottenuto il pro a vita");
    expect(str).not.toContain("founder");

    // 3. Riscrittura 31/12/2026: iPhone supportato, nessuna beta, nessun invio al cloud
    expect(str).toContain("android e su iphone");
    for (const vecchio of ["private beta", "beta privata", "supabase", "coming soon"]) {
      expect(str, vecchio).not.toContain(vecchio);
    }
    for (const lc of ["it", "en", "de", "es"] as const) {
      expect(isBlogVariantIndexable(post!, lc), lc).toBe(true);
    }
    for (const lc of ["pt", "fr", "pl", "tr", "nl", "ja", "ko"] as const) {
      expect(isBlogVariantIndexable(post!, lc), lc).toBe(false);
    }
  });

  it("huawei-health-health-connect-sincronizzazione dice che il collegamento FitMesh e' in prova, senza promesse", () => {
    const post = BLOG_POSTS.find((p) => p.slug === "huawei-health-health-connect-sincronizzazione");
    expect(post).toBeDefined();
    const str = JSON.stringify(post).toLowerCase();

    // 1. Assenza promesse di integrazione nativa o cloud FitMesh
    expect(str).not.toContain("la soluzione fitmesh: integrazione nativa huawei health kit");
    expect(str).not.toContain("the fitmesh solution: native huawei health kit integration");
    expect(str).not.toContain("fitmesh sta portando il supporto nativo");
    expect(str).not.toContain("fitmesh is building a native integration");

    // 2. Assenza spiegazioni causali HMS/GMS e sanzioni USA 2019
    expect(str).not.toContain("sanzioni usa del 2019");
    expect(str).not.toContain("2019 us sanctions");
    expect(str).not.toContain("limite strutturale dell'ecosistema hms");
    expect(str).not.toContain("structural limitation of the hms ecosystem");
    expect(str).not.toContain("hms e gms sono ecosistemi separati");
    expect(str).not.toContain("hms and gms are separate ecosystems");

    // 3. Assenza formule "l'unica soluzione" / "l'unico modo"
    expect(str).not.toContain("l'unica soluzione conosciuta finora");
    expect(str).not.toContain("the only known workaround so far");
    expect(str).not.toContain("l'unico modo per trasferire parzialmente");
    expect(str).not.toContain("the only way to transfer data partially");

    // 4. Tabella: colonna esplicita e "Non supportata direttamente"
    expect(str).not.toContain('"supporto fitmesh (pianificato)"');
    expect(str).not.toContain('"fitmesh support (planned)"');
    expect(str).toContain('"integrazione diretta fitmesh"');
    expect(str).toContain('"direct fitmesh integration"');
    expect(str).toContain('"non supportata direttamente"');
    // 5. Assenza assoluto "non supporta la scrittura diretta" (distinzione percorso ufficiale non documentato vs no direct fitmesh)
    expect(str).not.toContain("non supporta la scrittura diretta");
    expect(str).not.toContain("does not support direct writing");
    expect(str).not.toContain("no admite la escritura directa");
    expect(str).not.toContain("unterstützt kein direktes schreiben");
    expect(str).not.toContain("não suporta a escrita direta");
    expect(str).not.toContain("ne prend pas en charge l'écriture directe");
    expect(str).not.toContain("nie obsługuje bezpośredniego zapisu");

    // 6. Assenza "ledger di compatibilità" / "compatibility ledger" dal copy pubblico
    expect(str).not.toContain("ledger di compatibilità");
    expect(str).not.toContain("compatibility ledger");
    expect(str).not.toContain("registro de compatibilidad");
    expect(str).not.toContain("kompatibilitäts-ledger");
    expect(str).not.toContain("registo de compatibilidade");
    expect(str).not.toContain("registre de compatibilité");
    expect(str).not.toContain("rejestrze zgodności");
    expect(str).not.toContain("uyumluluk kayıtları");
    expect(str).not.toContain("compatibiliteitsregister");
    expect(str).not.toContain("互換性台帳");
    expect(str).not.toContain("호환성 대장");

    // 7. Presenza data di verifica e assenza link generici presentati come prova
    expect(post!.updatedAt).toBe("2026-12-31");
    expect(str).toContain("in prova");
    expect(str).toContain("100 persone");
    expect(str).not.toContain("https://consumer.huawei.com/en/support/");
    expect(str).not.toContain("https://developer.android.com/health-and-fitness/health-connect");

    // 8. Flusso dati CTA: FitMesh legge da Health Connect, non invia genericamente dati a Health Connect
    expect(str).not.toContain("sincronizza i dati dei wearable compatibili con health connect");
    expect(str).not.toContain("syncs data from compatible wearables into health connect");
    expect(str).toContain("leggendo da health connect");
    expect(str).toContain("reading data from health connect");
  });

  it("nordic overlay per i 3 post non re-introduce claim non verificati in SV/DA", async () => {
    const nordicOverlay = (await import("./nordic-overlay.json")).default as Record<string, Record<string, any>>;
    const { applyNordicOverlay } = await import("./nordic-overlay");
    const { locales } = await import("@/lib/i18n");

    // colmi-ring-fitmesh: overlay tolto il 31/12/2026 con la riscrittura della guida.
    expect(nordicOverlay["colmi-ring-fitmesh"]).toBeUndefined();
    for (const slug of ["guida-sync-wearable-2026", "huawei-health-health-connect-sincronizzazione"]) {
      const entry = nordicOverlay[slug];
      expect(entry, `Overlay per ${slug} deve esistere`).toBeDefined();
      const str = JSON.stringify(entry).toLowerCase();

      expect(str).not.toContain("90 % av problemen");
      expect(str).not.toContain("90% af problemerne");
      expect(str).not.toContain("ingen dubbelräkning");
      expect(str).not.toContain("ingen dobbelttælling");
      expect(str).not.toContain("lösningen fitmesh: inbyggd integration med huawei health kit");
      expect(str).not.toContain("fitmesh-løsningen: indbygget integration med huawei health kit");
      expect(str).not.toContain("fitmesh håller på att utveckla en inbyggd integration");
      expect(str).not.toContain("fitmesh er i gang med at udvikle en indbygget integration");
      expect(str).not.toContain("fick livstids-pro");
      expect(str).not.toContain("fik livstids-pro");
      expect(str).not.toContain("fikk livstids pro");
      expect(str).not.toContain("saivat elinikäisen pro");
      expect(str).not.toContain("den enda kända lösningen");
      expect(str).not.toContain("den eneste kendte løsning");
      expect(str).not.toContain("amerikanska sanktionerna");
      expect(str).not.toContain("amerikanske sanktioner");
      expect(str).not.toContain("strukturell begränsning i hms");
      expect(str).not.toContain("strukturel begrænsning i hms");
      expect(str).not.toContain("huawei health stöder inte direkt skrivning");
      expect(str).not.toContain("huawei health understøtter ikke direkte skrivning");
      expect(str).not.toContain("huawei health skriver inte direkt");
      expect(str).not.toContain("huawei health skriver ikke direkte");

      // Verifica HTML/FAQPage e structured data su tutte le varianti indicizzabili (incluso overlay)
      const rawPost = BLOG_POSTS.find((p) => p.slug === slug);
      expect(rawPost).toBeDefined();
      const postWithOverlay = JSON.parse(JSON.stringify(rawPost!)) as BlogPost;
      applyNordicOverlay(postWithOverlay, nordicOverlay as any);

      for (const lc of locales) {
        if (!isBlogVariantIndexable(postWithOverlay, lc)) continue;
        const visibleFaq = filterBlogContentForLocale(postWithOverlay.faq ?? [], lc);
        if (visibleFaq.length > 0) {
          const faqPageLd = {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: visibleFaq.map((f) => ({
              "@type": "Question",
              name: (f.q as Record<string, string | undefined>)[lc] ?? "",
              acceptedAnswer: {
                "@type": "Answer",
                text: (f.a as Record<string, string | undefined>)[lc] ?? "",
              },
            })),
          };
          expect(faqPageLd.mainEntity.length).toBeGreaterThan(0);
          for (const item of faqPageLd.mainEntity) {
            expect(item.name.trim().length).toBeGreaterThan(0);
            expect(item.acceptedAnswer.text.trim().length).toBeGreaterThan(0);
            const itemStr = (item.name + " " + item.acceptedAnswer.text).toLowerCase();
            expect(itemStr).not.toContain("non supporta la scrittura diretta");
            expect(itemStr).not.toContain("hanno ottenuto il pro a vita");
            expect(itemStr).not.toContain("ottengono il pro a vita");
          }
        }
      }
    }

    const hwEntry = JSON.stringify(nordicOverlay["huawei-health-health-connect-sincronizzazione"]).toLowerCase();
    expect(hwEntry).toContain('"direkt fitmesh-integration"');
    expect(hwEntry).toContain('"direkte fitmesh-integration"');
    expect(hwEntry).toContain('"stöds inte direkt"');
    expect(hwEntry).toContain('"understøttes ikke direkte"');
    expect(hwEntry).not.toContain('"fitmesh stöd (planerat)"');
    expect(hwEntry).not.toContain('"fitmesh support (planlagt)"');
    expect(hwEntry).not.toContain("kompatibilitetsregistret");
    expect(hwEntry).not.toContain("ledger");
    expect(hwEntry).not.toContain("synkroniserar data från kompatibla bärbara enheter till health connect");
    expect(hwEntry).not.toContain("synkroniserer data fra kompatible wearables til health connect");
    expect(hwEntry).toContain("läsa data från health connect");
    expect(hwEntry).toContain("læse data fra health connect");
  });

  describe("P1.29-IMG: cover editoriali e anteprime social per Huawei Health e Galaxy Watch", () => {
    it("verifica alt text (distinzione schermo vs telefono spento) e asset anteprime social 1200x630 per i due articoli della PR", async () => {
      const { coverAlt } = await import("./covers");
      const { tl } = await import("./types");
      const { locales } = await import("@/lib/i18n");
      const fs = await import("node:fs");
      const path = await import("node:path");

      const p129Slugs = [
        "huawei-health-health-connect-sincronizzazione",
        "passi-non-si-sincronizzano-galaxy-watch",
      ] as const;

      for (const slug of p129Slugs) {
        const post = BLOG_POSTS.find((p) => p.slug === slug);
        expect(post, `post ${slug} deve esistere`).toBeDefined();

        for (const lc of locales) {
          if (!isBlogVariantIndexable(post!, lc)) continue;
          const alt = post!.coverAlt?.[lc];
          expect(alt, `[${slug}][${lc}] coverAlt mancante`).toBeDefined();
          expect(alt!.trim().length).toBeGreaterThan(0);
          const rendered = coverAlt(post!, lc);
          expect(rendered).toBe(alt);
          expect(rendered).not.toBe(tl(post!.hero.title, lc));
        }
      }

      // Verifica specifica distinzione schermo spento vs telefono spento in polacco (PL)
      const galaxyPost = BLOG_POSTS.find((p) => p.slug === "passi-non-si-sincronizzano-galaxy-watch")!;
      expect(galaxyPost.coverAlt?.pl).toContain("z wyłączonym ekranem");
      expect(galaxyPost.coverAlt?.pl).not.toContain("wyłączonego smartfona");

      const huaweiPost = BLOG_POSTS.find((p) => p.slug === "huawei-health-health-connect-sincronizzazione")!;
      expect(huaweiPost.coverAlt?.pl).toContain("z wyłączonym ekranem");
      expect(huaweiPost.coverAlt?.pl).not.toContain("wyłączonego smartfona");

      // Verifica esistenza degli asset social dedicati
      const socialDir = path.join(process.cwd(), "public", "blog", "social");
      expect(fs.existsSync(path.join(socialDir, "huawei-health-path.png"))).toBe(true);
      expect(fs.existsSync(path.join(socialDir, "galaxy-watch-steps-troubleshooting.png"))).toBe(true);
    });
  });

  describe("SPRINT PM COVER-08 Lotto 1: 2 cover dedicate confermate (Xiaomi/Amazfit e Polar)", () => {
    it("verifica mappatura univoca, esistenza asset e alt text per tutte le varianti indicizzabili", async () => {
      const { coverAlt, coverSrc, COVER_FILE, POST_COVER } = await import("./covers");
      const { tl } = await import("./types");
      const { locales } = await import("@/lib/i18n");
      const fs = await import("node:fs");
      const path = await import("node:path");

      const lotto1Expected: Record<string, { type: string; file: string }> = {
        "esportare-dati-xiaomi-amazfit": {
          type: "xiaomiAmazfitExport",
          file: "smartwatch-export-cycling-pause.webp",
        },
        "polar-health-connect-sync": {
          type: "polarHealthConnect",
          file: "polar-lake-swim-wearable.webp",
        },
      };

      for (const [slug, { type, file }] of Object.entries(lotto1Expected)) {
        expect(POST_COVER[slug], `[${slug}] tipo cover corretto`).toBe(type);
        expect(COVER_FILE[type as keyof typeof COVER_FILE], `[${slug}] file assegnato`).toBe(file);

        // Nessun altro post condivide questo tipo
        const sharingSlugs = Object.entries(POST_COVER).filter(([s, t]) => t === type && s !== slug);
        expect(sharingSlugs, `[${slug}] cover dedicata non condivisa`).toEqual([]);

        // File fisico presente in public/blog/covers/
        const filePath = path.join(process.cwd(), "public", "blog", "covers", file);
        expect(fs.existsSync(filePath), `file ${file} deve esistere`).toBe(true);

        const rawPost = BLOG_POSTS.find((p) => p.slug === slug);
        expect(rawPost, `post ${slug} deve esistere`).toBeDefined();
        expect(coverSrc(rawPost!)).toBe(`/blog/covers/${file}`);

        for (const lc of locales) {
          if (!isBlogVariantIndexable(rawPost!, lc)) continue;
          const alt = rawPost!.coverAlt?.[lc];
          expect(alt, `[${slug}][${lc}] coverAlt mancante`).toBeDefined();
          expect(alt!.trim().length, `[${slug}][${lc}] coverAlt non vuoto`).toBeGreaterThan(15);
          const renderedAlt = coverAlt(rawPost!, lc);
          expect(renderedAlt).toBe(alt);
          expect(renderedAlt).not.toBe(tl(rawPost!.hero.title, lc));
        }
      }
    });
  });

  describe("SPRINT PM COVER-08 Lotto 2: 4 cover dedicate recuperate (Google Fit API, Pixel Watch, Sleep Score, Zona 2)", () => {
    it("verifica mappatura univoca, esistenza asset e alt text per tutte le varianti indicizzabili", async () => {
      const { coverAlt, coverSrc, COVER_FILE, POST_COVER } = await import("./covers");
      const { tl } = await import("./types");
      const { locales } = await import("@/lib/i18n");
      const fs = await import("node:fs");
      const path = await import("node:path");

      const lotto2Expected: Record<string, { type: string; file: string }> = {
        "google-fit-api-dismissione-2026": {
          type: "apiMigration",
          file: "fitness-api-transition-cycling-20261005.webp",
        },
        "dati-pixel-watch-dashboard": {
          type: "pixelWatch",
          file: "smartwatch-phone-woodland-walk-20261005.webp",
        },
        "sleep-score-regolarita-ritmo-circadiano": {
          type: "circadian",
          file: "sleep-routine-morning-light-20261005.webp",
        },
        "perche-zona-2-cambia-smartwatch-app": {
          type: "zone2",
          file: "easy-run-two-wearables-20261005.webp",
        },
      };

      for (const [slug, { type, file }] of Object.entries(lotto2Expected)) {
        expect(POST_COVER[slug], `[${slug}] tipo cover corretto`).toBe(type);
        expect(COVER_FILE[type as keyof typeof COVER_FILE], `[${slug}] file assegnato`).toBe(file);

        // Nessun altro post condivide questo tipo
        const sharingSlugs = Object.entries(POST_COVER).filter(([s, t]) => t === type && s !== slug);
        expect(sharingSlugs, `[${slug}] cover dedicata non condivisa`).toEqual([]);

        // File fisico presente in public/blog/covers/
        const filePath = path.join(process.cwd(), "public", "blog", "covers", file);
        expect(fs.existsSync(filePath), `file ${file} deve esistere`).toBe(true);

        const rawPost = BLOG_POSTS.find((p) => p.slug === slug);
        expect(rawPost, `post ${slug} deve esistere`).toBeDefined();
        expect(coverSrc(rawPost!)).toBe(`/blog/covers/${file}`);

        for (const lc of locales) {
          if (!isBlogVariantIndexable(rawPost!, lc)) continue;
          const alt = rawPost!.coverAlt?.[lc];
          expect(alt, `[${slug}][${lc}] coverAlt mancante`).toBeDefined();
          expect(alt!.trim().length, `[${slug}][${lc}] coverAlt non vuoto`).toBeGreaterThan(15);
          const renderedAlt = coverAlt(rawPost!, lc);
          expect(renderedAlt).toBe(alt);
          expect(renderedAlt).not.toBe(tl(rawPost!.hero.title, lc));
        }
      }
    });
  });
});

describe("MICRO-GATE COVER-LOTTO3-D: Garmin body battery health connect & endurance-cycling-recovery", () => {
  it("verifica cover dedicata, hash storico identico a main, alt text, requisito Android e celle SpO2 nelle strutture delle 11 lingue", async () => {
    const { POST_COVER, COVER_FILE, coverSrc, coverAlt } = await import("./covers");
    const { tl } = await import("./types");
    const { locales } = await import("@/lib/i18n");
    const fs = await import("node:fs");
    const path = await import("node:path");
    const crypto = await import("node:crypto");
    const { execSync } = await import("node:child_process");

    const slug = "garmin-body-battery-health-connect";
    const type = "garminBodyBattery";
    const file = "endurance-cycling-recovery.webp";
    const historicFile = "gear.webp";

    // 1. Cover dedicata e file associato
    expect(POST_COVER[slug], `[${slug}] tipo cover corretto`).toBe(type);
    expect(COVER_FILE[type as keyof typeof COVER_FILE], `[${slug}] file assegnato`).toBe(file);

    // 2. Nessun altro post condivide questo tipo
    const sharingSlugs = Object.entries(POST_COVER).filter(([s, t]) => t === type && s !== slug);
    expect(sharingSlugs, `[${slug}] cover dedicata non condivisa`).toEqual([]);

    // 3. File fisico dedicato presente
    const filePath = path.join(process.cwd(), "public", "blog", "covers", file);
    expect(fs.existsSync(filePath), `file ${file} deve esistere`).toBe(true);

    // 4. Asset storico preservato: baseline immutabile congelata all'origine
    // Non dipende dal branch locale "main" né da ref mobili, verificabile in qualunque checkout CI
    const FROZEN_GEAR_BLOB_HASH = "34641cff7b06a88f89a5c3c7abb53abc680361c6";
    const FROZEN_GEAR_SHA256 = "54bbcf1e2b936a8663ee3160a932e108c0eeea588264513f9e7003aeb3593d2e";
    const FROZEN_GEAR_SIZE_BYTES = 81718;

    const historicPath = path.join(process.cwd(), "public", "blog", "covers", historicFile);
    expect(fs.existsSync(historicPath), `asset storico ${historicFile} deve esistere`).toBe(true);

    const localBytes = fs.readFileSync(historicPath);
    expect(localBytes.length, "dimensione esatta di gear.webp in byte").toBe(FROZEN_GEAR_SIZE_BYTES);

    const localSha256 = crypto.createHash("sha256").update(localBytes).digest("hex");
    expect(localSha256, "sha256 di gear.webp deve coincidere byte-per-byte con la baseline immutabile").toBe(FROZEN_GEAR_SHA256);

    const localBlobHash = execSync(`git hash-object public/blog/covers/${historicFile}`, { encoding: "utf-8" }).trim();
    expect(localBlobHash, "hash git blob di gear.webp deve coincidere con la baseline immutabile").toBe(FROZEN_GEAR_BLOB_HASH);

    const rawPost = BLOG_POSTS.find((p) => p.slug === slug);
    expect(rawPost, `post ${slug} deve esistere`).toBeDefined();
    expect(coverSrc(rawPost!)).toBe(`/blog/covers/${file}`);

    // Fonti ufficiali: link diretto alla FAQ Garmin Connect
    const GARMIN_FAQ_URL = "https://support.garmin.com/en-US/?faq=JToBEy0jfe6pIygark2Ui5";
    expect(rawPost!.sources, "post deve includere sources").toContain(GARMIN_FAQ_URL);

    // 5. Tutte le 11 lingue indicizzabili hanno coverAlt valido e non uguale al titolo
    const expectedLocales = ["it", "en", "es", "de", "pt", "fr", "pl", "tr", "nl", "ja", "ko"] as const;
    for (const lc of expectedLocales) {
      expect(isBlogVariantIndexable(rawPost!, lc), `locale ${lc} deve essere indicizzabile`).toBe(true);
      const alt = rawPost!.coverAlt?.[lc];
      expect(alt, `[${slug}][${lc}] coverAlt mancante`).toBeDefined();
      expect(alt!.trim().length, `[${slug}][${lc}] coverAlt non vuoto`).toBeGreaterThan(15);
      const renderedAlt = coverAlt(rawPost!, lc);
      expect(renderedAlt).toBe(alt);
      expect(renderedAlt).not.toBe(tl(rawPost!.hero.title, lc));
    }

    // 6. Controllo del requisito Android 14+ e del link ufficiale nelle strutture localizzate di TUTTE le 11 lingue
    const reqParagraph = rawPost!.body.find(
      (b) => b.type === "paragraph" && b.text?.it?.includes("Android 14"),
    ) as { type: "paragraph"; text: Record<string, string> } | undefined;
    expect(reqParagraph, "paragrafo requisiti di sistema con Android 14 deve esistere").toBeDefined();

    const calloutSection = rawPost!.body.find((b) => b.type === "callout") as {
      type: "callout";
      body: Record<string, string>;
    } | undefined;
    expect(calloutSection, "callout di sintesi deve esistere").toBeDefined();

    for (const lc of expectedLocales) {
      // Nel tldr
      const tldrSecondItem = rawPost!.tldr?.[lc]?.[1] || "";
      expect(tldrSecondItem, `[${lc}] tldr item 1 deve specificare Android 14`).toMatch(/Android.*14/i);

      // Nel paragrafo requisiti
      const reqText = reqParagraph!.text[lc] || "";
      expect(reqText, `[${lc}] paragrafo requisiti deve specificare Android 14`).toMatch(/Android.*14/i);
      expect(reqText, `[${lc}] paragrafo requisiti deve includere il link alla FAQ ufficiale Garmin`).toContain(GARMIN_FAQ_URL);

      // Nel callout di sintesi
      const calloutText = calloutSection!.body[lc] || "";
      expect(calloutText, `[${lc}] callout deve specificare Android 14`).toMatch(/Android.*14/i);
    }

    // 7. Controllo delle celle della riga SpO2 nella tabella localizzata delle 11 lingue
    const tableSection = rawPost!.body.find((b) => b.type === "table") as {
      type: "table";
      rows: Array<Record<string, string[]>>;
    };
    expect(tableSection, "tabella comparativa deve essere presente").toBeDefined();

    const spo2Row = tableSection.rows.find((r) => r.it?.[0]?.includes("SpO2"));
    expect(spo2Row, "riga SpO2 deve essere presente nella tabella").toBeDefined();

    const NEGATIVE_VALUES: Record<string, string> = {
      it: "No",
      en: "No",
      es: "No",
      de: "Nein",
      pt: "Não",
      fr: "Non",
      pl: "Nie",
      tr: "Hayır",
      nl: "Nee",
      ja: "なし",
      ko: "아니요",
    };

    const POSITIVE_VALUES: Record<string, string> = {
      it: "Sì",
      en: "Yes",
      es: "Sí",
      de: "Ja",
      pt: "Sim",
      fr: "Oui",
      pl: "Tak",
      tr: "Evet",
      nl: "Ja",
      ja: "あり",
      ko: "예",
    };

    for (const lc of expectedLocales) {
      const rowCells = spo2Row![lc];
      expect(rowCells, `[${lc}] riga SpO2 deve avere 4 celle`).toHaveLength(4);
      expect(rowCells[0], `[${lc}] cella 0 deve menzionare SpO2`).toContain("SpO2");
      expect(rowCells[1], `[${lc}] cella 1 (Garmin) deve essere affermativa`).toBe(POSITIVE_VALUES[lc]);

      // Celle 2 (Health Connect) e 3 (FitMesh) DEVONO essere categoricamente negative
      expect(rowCells[2], `[${lc}] cella 2 (Health Connect) deve essere negativa`).toBe(NEGATIVE_VALUES[lc]);
      expect(rowCells[2], `[${lc}] cella 2 (Health Connect) non puo essere affermativa`).not.toBe(POSITIVE_VALUES[lc]);

      expect(rowCells[3], `[${lc}] cella 3 (FitMesh) deve essere negativa`).toBe(NEGATIVE_VALUES[lc]);
      expect(rowCells[3], `[${lc}] cella 3 (FitMesh) non puo essere affermativa`).not.toBe(POSITIVE_VALUES[lc]);
    }

    // 8. Verifica che la descrizione dell'integrazione escluda formule assolute sull'intera app
    const integrationParagraph = rawPost!.body.find(
      (b) => b.type === "paragraph" && b.text?.it?.includes("Per i dispositivi Garmin, l'app FitMesh non include"),
    ) as { type: "paragraph"; text: Record<string, string> } | undefined;
    expect(integrationParagraph, "paragrafo integrazione Garmin deve esistere").toBeDefined();

    for (const lc of expectedLocales) {
      const text = integrationParagraph!.text[lc];
      expect(text, `[${lc}] deve menzionare Garmin Connect`).toContain("Garmin Connect");
      expect(text, `[${lc}] deve menzionare Health Connect`).toContain("Health Connect");
      // Non deve sostenere che FitMesh acquisisce esclusivamente da framework di sistema in generale
      expect(text, `[${lc}] non deve contenere formule generiche sull'intera app`).not.toMatch(
        /l'acquisizione dei dati si appoggia esclusivamente ai framework di sistema/i,
      );
    }
  });
});

describe("ADDENDUM 19/10/2026: regressioni completezza secondaryKeywords e protezione noindex", () => {
  function makeMockPost(overrides?: Partial<BlogPost>): BlogPost {
    return {
      slug: "test-completeness-mock-post",
      category: "guides",
      publishedAt: "2026-10-19",
      updatedAt: "2026-10-19",
      readMinutes: 5,
      hero: {
        kicker: { it: "Kicker IT", en: "Kicker EN", es: "Kicker ES" },
        title: { it: "Titolo IT", en: "Title EN", es: "Titulo ES" },
        subtitle: { it: "Sottotitolo IT", en: "Subtitle EN", es: "Subtitulo ES" },
      },
      metaDescription: { it: "Desc IT", en: "Desc EN", es: "Desc ES" },
      primaryKeyword: { it: "chiave it", en: "keyword en", es: "palabra es" },
      secondaryKeywords: {
        it: ["kw1", "kw2", "kw3"],
        en: ["kw1", "kw2", "kw3", "kw4", "kw5"],
        es: ["palabra1", "palabra2", "palabra3"],
      },
      body: [
        {
          type: "paragraph",
          text: { it: "Testo IT", en: "Text EN", es: "Texto ES" },
        },
        {
          type: "list",
          items: {
            it: ["voce 1", "voce 2"],
            en: ["item 1", "item 2"],
            es: ["elemento 1", "elemento 2"],
          },
        },
      ],
      faq: [],
      ...overrides,
    };
  }

  it("1. cardinalita secondaryKeywords localizzata diversa ma testo completo: isPostLocaleComplete restituisce true", () => {
    const post = makeMockPost();
    expect(post.secondaryKeywords.es?.length).not.toBe(post.secondaryKeywords.en.length);
    expect(isPostLocaleComplete(post, "es")).toBe(true);
  });

  it("2. campo testo realmente mancante: isPostLocaleComplete restituisce false", () => {
    const post = makeMockPost({
      hero: {
        kicker: { it: "Kicker IT", en: "Kicker EN", es: "Kicker ES" },
        title: { it: "Titolo IT", en: "Title EN" }, // manca es
        subtitle: { it: "Sottotitolo IT", en: "Subtitle EN", es: "Subtitulo ES" },
      },
    });
    expect(isPostLocaleComplete(post, "es")).toBe(false);
  });

  it("3. lista narrativa di contenuto realmente incompleta: isPostLocaleComplete restituisce false", () => {
    const post = makeMockPost({
      body: [
        {
          type: "list",
          items: {
            it: ["voce 1", "voce 2"],
            en: ["item 1", "item 2"],
            es: ["elemento 1"], // lunghezza non corrisponde a en
          },
        },
      ],
    });
    expect(isPostLocaleComplete(post, "es")).toBe(false);
  });

  it("4. varianti ritirate o consolidate restano escluse da isBlogVariantIndexable", () => {
    const elderlyPost: BlogPost = {
      ...makeMockPost(),
      slug: "smartwatch-per-anziani-guida",
    };
    expect(isBlogVariantIndexable(elderlyPost, "en")).toBe(false);

    const withdrawnPost: BlogPost = {
      ...makeMockPost(),
      slug: "dove-sono-i-tuoi-dati-server-ue",
    };
    expect(isBlogVariantIndexable(withdrawnPost, "it")).toBe(false);
    expect(isBlogVariantIndexable(withdrawnPost, "es")).toBe(false);
  });

  it("5. le 32 varianti in attesa di revisione linguistica restano escluse da isBlogVariantIndexable (noindex)", () => {
    const realHc = BLOG_POSTS.find((p) => p.slug === "health-connect-not-syncing");
    expect(realHc).toBeDefined();
    // Completo strutturalmente per tr e ko
    expect(isPostLocaleComplete(realHc!, "tr")).toBe(true);
    expect(isPostLocaleComplete(realHc!, "ko")).toBe(true);
    // Ma protetto da noindex fino a revisione linguistica esplicita
    expect(isBlogVariantIndexable(realHc!, "tr")).toBe(false);
    expect(isBlogVariantIndexable(realHc!, "ko")).toBe(false);
  });
});

describe("guide sugli anelli: lingue pubblicate (1/01/2027)", () => {
  it("le due guide escono in it/en/es/de/fr con slug propri; le altre lingue vanno alla versione inglese", () => {
    for (const slug of ["anello-smart-galaxy-watch-dati-insieme", "app-anello-smart-senza-abbonamento"]) {
      const post = BLOG_POSTS.find((p) => p.slug === slug)!;
      expect(locales.filter((lc) => isBlogVariantIndexable(post, lc)).sort(), slug).toEqual(["de", "en", "es", "fr", "it"]);
      expect(new Set(["it", "en", "es", "de", "fr"].map((lc) => blogLinkHref(post, lc as Locale)!.split("/blog/")[1])).size, slug).toBe(5);
      expect(blogLinkHref(post, "ja"), slug).toBe(blogLinkHref(post, "en"));
    }
  });
});
