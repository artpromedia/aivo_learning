import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/** Allow public help content; keep API, admin, search results, and per-user
 *  request pages out of the index. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/admin", "/admin/", "/search", "/contact/success", "/requests/"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
