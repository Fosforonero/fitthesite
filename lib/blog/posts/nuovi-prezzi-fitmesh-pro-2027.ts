import type { BlogPost } from "../types";
import {
  priceChangeAmountRow,
  priceChangeList as list,
  priceChangeLocalized as text,
} from "@/lib/price-change";

// Annuncio del cambio prezzi del 15 gennaio 2027. Testi e importi stanno in
// lib/price-change: qui c'e' solo la struttura dell'articolo.
export const post: BlogPost = {
  slug: "nuovi-prezzi-fitmesh-pro-2027",
  category: "news",
  publishedAt: "2026-12-23",
  updatedAt: "2026-12-24",
  readMinutes: 3,
  hero: {
    kicker: text("article.kicker"),
    title: text("article.title"),
    subtitle: text("article.subtitle"),
  },
  metaDescription: text("article.meta"),
  primaryKeyword: text("article.keyword"),
  secondaryKeywords: list("article.keywords.1", "article.keywords.2", "article.keywords.3"),
  coverAlt: text("article.coverAlt"),
  tldr: list("article.tldr.1", "article.tldr.2", "article.tldr.3"),
  related: ["fitmesh-gratis-prezzo-founder", "come-funziona-fitmesh"],
  body: [
    { type: "paragraph", text: text("article.intro") },
    { type: "heading", level: 2, text: text("article.cost.heading") },
    { type: "paragraph", text: text("article.cost.answer") },
    {
      type: "table",
      compact: true,
      caption: text("article.table.caption"),
      headers: list(
        "article.table.head.option",
        "article.table.head.before",
        "article.table.head.after",
      ),
      rows: [
        priceChangeAmountRow("article.table.lifetimeAndroid", "oldLifetimeAndroid"),
        priceChangeAmountRow("article.table.lifetimeIos", "oldLifetimeIos"),
        list(
          "article.table.subAndroid",
          "article.table.subAndroid.before",
          "article.table.subAndroid.after",
        ),
        list("article.table.subIos", "article.table.subIos.before", "article.table.subIos.after"),
      ],
    },
    { type: "paragraph", text: text("article.cost.note") },
    { type: "heading", level: 2, text: text("article.why.heading") },
    { type: "paragraph", text: text("article.why.answer") },
    { type: "heading", level: 2, text: text("article.owners.heading") },
    { type: "paragraph", text: text("article.owners.answer") },
    { type: "heading", level: 2, text: text("article.trial.heading") },
    { type: "paragraph", text: text("article.trial.answer") },
    { type: "heading", level: 2, text: text("article.buy.heading") },
    { type: "paragraph", text: text("article.buy.answer") },
    {
      type: "list",
      ordered: true,
      items: list("article.buy.step.1", "article.buy.step.2", "article.buy.step.3"),
    },
    { type: "paragraph", text: text("article.buy.pillar") },
  ],
  faq: [
    { q: text("article.faq.1.q"), a: text("article.faq.1.a") },
    { q: text("article.faq.2.q"), a: text("article.faq.2.a") },
    { q: text("article.faq.3.q"), a: text("article.faq.3.a") },
    { q: text("article.faq.4.q"), a: text("article.faq.4.a") },
    { q: text("article.faq.5.q"), a: text("article.faq.5.a") },
  ],
};
