import { MAIN_SITE_URL, SIGNIN_URL } from "./site";

/**
 * Resolve an authoring link token to a real href. Articles reference other
 * content (and the few external destinations) with stable tokens so they never
 * hardcode production URLs:
 *   article:<slug>   → /articles/<slug>
 *   category:<slug>  → /<slug>
 *   contact          → /contact
 *   pricing          → <main site>/pricing   (env-driven; current prices live there)
 *   signin           → <app sign-in>          (env-driven)
 *   http(s)://…      → external
 *   /path            → internal path as-is
 */
export function resolveLinkHref(href: string): { href: string; external: boolean } {
  if (href.startsWith("article:")) return { href: `/articles/${href.slice(8)}`, external: false };
  if (href.startsWith("category:")) return { href: `/${href.slice(9)}`, external: false };
  if (href === "contact") return { href: "/contact", external: false };
  if (href === "pricing") return { href: `${MAIN_SITE_URL}/pricing`, external: true };
  if (href === "signin") return { href: SIGNIN_URL, external: true };
  if (/^https?:\/\//.test(href)) return { href, external: true };
  return { href: href.startsWith("/") ? href : `/${href}`, external: false };
}
