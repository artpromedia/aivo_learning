import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

/** Allow crawling of marketing pages; keep authenticated app areas out of the index. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/signin", "/signup", "/learner/", "/parent/", "/onboarding/", "/admin/"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
