import type { MetadataRoute } from "next";

/**
 * SEO §16 — the Platform Admin app must never be publicly discoverable. Disallow
 * everything. (This is hygiene, not a security control: Cloudflare Access + app
 * RBAC remain mandatory.)
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", disallow: "/" }],
  };
}
