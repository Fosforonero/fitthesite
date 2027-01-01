import type { BlogPost } from "@/lib/blog/types";
import { PRICE_CHANGE_ARTICLE_SLUG, PRICE_CHANGE_NOTICE_POSTS } from "@/lib/price-change";

/**
 * Avviso breve a fine articolo: solo dove il modulo editoriale toglie
 * ProTrialFunnelBanner (che lo contiene gia'), mai insieme all'avviso completo
 * ne' nell'articolo che annuncia i prezzi.
 */
export function showsShortPriceNotice(post: Pick<BlogPost, "slug" | "body">): boolean {
  return (
    post.slug !== PRICE_CHANGE_ARTICLE_SLUG &&
    !PRICE_CHANGE_NOTICE_POSTS.has(post.slug) &&
    post.body.some((s) => s.type === "fitmesh-editorial-cta")
  );
}
