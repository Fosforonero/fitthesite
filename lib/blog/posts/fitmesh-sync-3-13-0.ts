import { locales } from "@/lib/i18n";
import { launchList as list, launchRow as row, launchText as text } from "@/lib/launch-3130-article";
import { PUSH_COUNT_SOURCE } from "@/lib/release-article";
import type { BlogPost } from "../types";

// Schermate in italiano solo nella pagina italiana, in inglese nelle altre.
const NOT_ITALIAN = locales.filter((lc) => lc !== "it");

// Articolo di lancio della 3.13.0 (build 201). Testi in lib/launch-3130-article/copy.
// 31/12/2026: su Google Play c'e' la 3.13.1, che contiene la 3.13.0; su iPhone la sostituisce la 3.13.1, in attesa
// di Apple (subtitle, status, faq.1.a, changelog.10). DOPO L'APPROVAZIONE di Apple si
// aggiornano quelle chiavi e si uniscono i prezzi iPhone (ramo 3131/prezzi-iphone).
export const post: BlogPost = {
  slug: "fitmesh-sync-3-13-0",
  category: "news",
  publishedAt: "2026-12-29",
  updatedAt: "2026-12-31",
  readMinutes: 6,
  hero: { kicker: text("kicker"), title: text("title"), subtitle: text("subtitle") },
  seoTitle: text("seoTitle"),
  metaDescription: text("meta"),
  primaryKeyword: text("keyword"),
  secondaryKeywords: list("keywords.1", "keywords.2", "keywords.3", "keywords.4"),
  coverAlt: text("coverAlt"),
  tldr: list("tldr.1", "tldr.2", "tldr.3", "tldr.4"),
  sources: [PUSH_COUNT_SOURCE],
  sourcesRenderedInline: true,
  brandsMentioned: ["Apple", "Google", "Samsung", "Huawei", "Strava", "Garmin", "Polar", "Suunto", "Colmi"],
  related: ["fitmesh-sync-build-194", "nuovi-prezzi-fitmesh-pro-2027", "colmi-ring-fitmesh"],
  body: [
    { type: "paragraph", text: text("intro") },
    { type: "paragraph", text: text("status") },
    {
      type: "table",
      compact: true,
      caption: text("table.caption"),
      headers: list("table.head.what", "table.head.where"),
      rows: [
        row("table.home", "where.both"),
        row("table.logbook", "where.both"),
        row("table.sync", "where.bothPro"),
        row("table.backup", "where.bothPro"),
        row("table.pushes", "iPhone"),
        row("table.samsung", "Android"),
        row("table.huawei", "where.huawei"),
      ],
    },
    { type: "heading", level: 2, text: text("update.h") },
    { type: "list", items: list("update.1", "update.2", "update.3") },
    { type: "heading", level: 2, text: text("home.h") },
    { type: "paragraph", text: text("home.p1") },
    { type: "image", locales: ["it"], src: "/blog/screenshots/3-13-0/recovery-it.webp", alt: text("home.alt"), caption: text("caption"), width: 824, height: 2225, narrow: true },
    { type: "image", locales: NOT_ITALIAN, src: "/blog/screenshots/3-13-0/recovery-en.webp", alt: text("home.alt"), caption: text("caption"), width: 824, height: 2225, narrow: true },
    { type: "paragraph", text: text("home.p2") },
    { type: "heading", level: 2, text: text("logbook.h") },
    { type: "paragraph", text: text("logbook.p1") },
    { type: "image", locales: ["it"], src: "/blog/screenshots/3-13-0/logbook-it.webp", alt: text("logbook.alt"), caption: text("caption"), width: 824, height: 958, narrow: true },
    { type: "image", locales: NOT_ITALIAN, src: "/blog/screenshots/3-13-0/logbook-en.webp", alt: text("logbook.alt"), caption: text("caption"), width: 824, height: 990, narrow: true },
    { type: "paragraph", text: text("logbook.p2") },
    { type: "heading", level: 2, text: text("sync.h") },
    { type: "paragraph", text: text("sync.p1") },
    { type: "paragraph", text: text("sync.p2") },
    { type: "heading", level: 2, text: text("changelog.h") },
    {
      type: "list",
      items: list(
        "changelog.1", "changelog.2", "changelog.3", "changelog.4", "changelog.5",
        "changelog.6", "changelog.7", "changelog.8", "changelog.9", "changelog.10",
      ),
    },
    { type: "heading", level: 2, text: text("direct.h") },
    { type: "paragraph", text: text("direct.p1") },
    { type: "paragraph", text: text("direct.p2") },
    { type: "heading", level: 2, text: text("huawei.h") },
    { type: "paragraph", text: text("huawei.p1") },
    { type: "list", items: list("huawei.p2", "huawei.p3", "huawei.p4") },
  ],
  faq: [
    { q: text("faq.1.q"), a: text("faq.1.a") },
    { q: text("faq.2.q"), a: text("faq.2.a") },
    { q: text("faq.3.q"), a: text("faq.3.a") },
    { q: text("faq.4.q"), a: text("faq.4.a") },
    { q: text("faq.5.q"), a: text("faq.5.a") },
    { q: text("faq.6.q"), a: text("faq.6.a") },
  ],
};
