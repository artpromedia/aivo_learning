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
  { path: "/families", priority: 0.7, changeFrequency: "monthly" },
  { path: "/families/pricing", priority: 0.8, changeFrequency: "weekly" },
  { path: "/family-experiences", priority: 0.7, changeFrequency: "monthly" },
  { path: "/institutions/schools-districts", priority: 0.7, changeFrequency: "monthly" },
  { path: "/institutions/special-education", priority: 0.7, changeFrequency: "monthly" },
  { path: "/institutions/discovery", priority: 0.7, changeFrequency: "monthly" },
  { path: "/partners", priority: 0.7, changeFrequency: "monthly" },
  { path: "/partners/enquiry", priority: 0.7, changeFrequency: "monthly" },
  { path: "/platform", priority: 0.7, changeFrequency: "monthly" },
  { path: "/platform/tour", priority: 0.7, changeFrequency: "monthly" },
  { path: "/tutors", priority: 0.8, changeFrequency: "monthly" },
  { path: "/aivo-pad", priority: 0.9, changeFrequency: "weekly" },
  { path: "/aivo-pad/reserve", priority: 0.8, changeFrequency: "weekly" },
  { path: "/about", priority: 0.5, changeFrequency: "monthly" },
  { path: "/blog", priority: 0.5, changeFrequency: "weekly" },
  { path: "/contact", priority: 0.5, changeFrequency: "yearly" },
  { path: "/trust", priority: 0.6, changeFrequency: "monthly" },
  { path: "/trust/accessibility", priority: 0.7, changeFrequency: "monthly" },
  { path: "/trust/security", priority: 0.7, changeFrequency: "monthly" },
  { path: "/trust/privacy-child-data", priority: 0.7, changeFrequency: "monthly" },
  { path: "/trust/ai-governance", priority: 0.7, changeFrequency: "monthly" },
  { path: "/trust/subprocessors", priority: 0.7, changeFrequency: "monthly" },
  { path: "/trust/evidence", priority: 0.7, changeFrequency: "monthly" },
  { path: "/legal", priority: 0.7, changeFrequency: "monthly" },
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
