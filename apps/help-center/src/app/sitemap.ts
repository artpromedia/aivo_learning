import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";
import { locales, defaultLocale, hreflang, localePath } from "@/i18n/config";
import { CATEGORIES } from "@/content/categories";
import { listPublicArticles } from "@/content/source";

/** hreflang alternates for a logical path: every locale (default unprefixed) + x-default. */
function languagesFor(path: string): Record<string, string> {
  const languages: Record<string, string> = {};
  for (const l of locales) languages[hreflang[l]] = `${SITE_URL}${localePath(l, path)}`;
  languages["x-default"] = `${SITE_URL}${localePath(defaultLocale, path)}`;
  return languages;
}

/**
 * Sitemap of public, published help pages only. Draft/internal articles and
 * non-indexed routes (search, contact/success, requests, admin) are excluded.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  const staticRoutes: { path: string; priority: number; freq: MetadataRoute.Sitemap[number]["changeFrequency"] }[] = [
    { path: "/", priority: 1.0, freq: "weekly" },
    { path: "/privacy", priority: 0.6, freq: "monthly" },
    { path: "/safety", priority: 0.6, freq: "monthly" },
    { path: "/contact", priority: 0.6, freq: "yearly" },
    { path: "/status", priority: 0.4, freq: "daily" },
  ];

  const base: MetadataRoute.Sitemap = staticRoutes.map((r) => ({
    url: `${SITE_URL}${r.path}`,
    lastModified: now,
    changeFrequency: r.freq,
    priority: r.priority,
    alternates: { languages: languagesFor(r.path) },
  }));

  const categories: MetadataRoute.Sitemap = CATEGORIES.map((c) => ({
    url: `${SITE_URL}/${c.slug}`,
    lastModified: now,
    changeFrequency: "weekly",
    priority: c.featured ? 0.8 : 0.6,
    alternates: { languages: languagesFor(`/${c.slug}`) },
  }));

  const articles: MetadataRoute.Sitemap = listPublicArticles().map((a) => ({
    url: `${SITE_URL}/articles/${a.slug}`,
    lastModified: a.updatedAt ? new Date(a.updatedAt) : now,
    changeFrequency: "monthly",
    priority: 0.6,
    alternates: { languages: languagesFor(`/articles/${a.slug}`) },
  }));

  return [...base, ...categories, ...articles];
}
