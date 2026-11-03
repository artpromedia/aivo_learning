import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

export const dynamic = "force-dynamic";

/** Allow crawling of marketing pages; keep authenticated app areas out of the index. */
export default function robots(): MetadataRoute.Robots {
  if (process.env.AIVO_DEPLOY_ENV !== "production") {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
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
