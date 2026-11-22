import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";
import { TUTORS } from "@/lib/tutors";
import { locales, defaultLocale, hreflang, localePath } from "@/i18n/config";

/** hreflang alternates for a logical path: every locale (default unprefixed) + x-default. */
function languagesFor(path: string): Record<string, string> {
  const languages: Record<string, string> = {};
  for (const l of locales) languages[hreflang[l]] = `${SITE_URL}${localePath(l, path)}`;
  languages["x-default"] = `${SITE_URL}${localePath(defaultLocale, path)}`;
  return languages;
}

/** Public marketing routes, highest-value first. Mirrors src/app/(marketing). */
const ROUTES: { path: string; priority: number; changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"] }[] = [
  { path: "/", priority: 1.0, changeFrequency: "weekly" },
  { path: "/how-it-works", priority: 0.9, changeFrequency: "monthly" },
  { path: "/aivo-pad", priority: 0.9, changeFrequency: "weekly" },
  { path: "/aivo-pad/reserve", priority: 0.8, changeFrequency: "weekly" },
  { path: "/features", priority: 0.8, changeFrequency: "monthly" },
  { path: "/focus", priority: 0.8, changeFrequency: "monthly" },
  { path: "/virtual-brain", priority: 0.8, changeFrequency: "monthly" },
  { path: "/functioning-levels", priority: 0.7, changeFrequency: "monthly" },
  { path: "/tutors", priority: 0.8, changeFrequency: "monthly" },
  { path: "/for-families", priority: 0.8, changeFrequency: "monthly" },
  { path: "/for-schools", priority: 0.8, changeFrequency: "monthly" },
  { path: "/for-districts", priority: 0.8, changeFrequency: "monthly" },
  { path: "/for-special-education", priority: 0.8, changeFrequency: "monthly" },
  { path: "/for-iep-integration", priority: 0.7, changeFrequency: "monthly" },
  { path: "/pricing", priority: 0.8, changeFrequency: "weekly" },
  { path: "/families/pricing", priority: 0.8, changeFrequency: "weekly" },
  { path: "/testimonials", priority: 0.8, changeFrequency: "monthly" },
  { path: "/about", priority: 0.5, changeFrequency: "monthly" },
  { path: "/blog", priority: 0.5, changeFrequency: "weekly" },
  { path: "/careers", priority: 0.4, changeFrequency: "weekly" },
  { path: "/contact", priority: 0.5, changeFrequency: "yearly" },
  // Help center is its own Next.js app at https://help.aivolearning.com with its own sitemap.
  { path: "/trust", priority: 0.6, changeFrequency: "monthly" },
  { path: "/security", priority: 0.6, changeFrequency: "monthly" },
  { path: "/accessibility", priority: 0.5, changeFrequency: "monthly" },
  { path: "/privacy", priority: 0.5, changeFrequency: "monthly" },
  { path: "/terms", priority: 0.4, changeFrequency: "monthly" },
  { path: "/cookie", priority: 0.3, changeFrequency: "yearly" },
  { path: "/coppa", priority: 0.4, changeFrequency: "monthly" },
  { path: "/ferpa", priority: 0.4, changeFrequency: "monthly" },
  { path: "/delete-account", priority: 0.4, changeFrequency: "monthly" },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  const base = ROUTES.map((r) => ({
    url: `${SITE_URL}${r.path}`,
    lastModified,
    changeFrequency: r.changeFrequency,
    priority: r.priority,
    alternates: { languages: languagesFor(r.path) },
  }));
  const tutors = TUTORS.map((t) => ({
    url: `${SITE_URL}/tutors/${t.slug}`,
    lastModified,
    changeFrequency: "monthly" as const,
    priority: 0.7,
    alternates: { languages: languagesFor(`/tutors/${t.slug}`) },
  }));
  return [...base, ...tutors];
}
