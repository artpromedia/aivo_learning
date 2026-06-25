/**
 * Resolve an authoring link token to a real href. Articles reference other
 * content with stable tokens so links never hardcode routes:
 *   article:<slug>   → /articles/<slug>
 *   category:<slug>  → /<slug>
 *   contact          → /contact
 *   http(s)://…      → external
 *   /path            → internal path as-is
 */
export function resolveLinkHref(href: string): { href: string; external: boolean } {
  if (href.startsWith("article:")) return { href: `/articles/${href.slice(8)}`, external: false };
  if (href.startsWith("category:")) return { href: `/${href.slice(9)}`, external: false };
  if (href === "contact") return { href: "/contact", external: false };
  if (/^https?:\/\//.test(href)) return { href, external: true };
  return { href: href.startsWith("/") ? href : `/${href}`, external: false };
}
