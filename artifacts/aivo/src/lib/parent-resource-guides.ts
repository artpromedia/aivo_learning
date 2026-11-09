/**
 * Stable keys for the parent resource-guide catalog.
 *
 * The catalog text (titles/descs/articles) lives in the i18n messages under
 * `parent.resources` so translators own it — but ROUTING must not depend on
 * translated text. Deriving the slug from the localized title collapses for
 * non-Latin locales (ja/zh/ar titles slugify to "" or ambiguous stems), which
 * broke "Read guide" links off-English. These keys are the canonical slugs:
 * index-aligned with the `recommended` / `list` catalog arrays, identical in
 * every locale, and equal to the slugified ENGLISH titles so pre-existing
 * URLs and saved_resources rows keep resolving.
 */
export const RECOMMENDED_GUIDE_KEYS = [
  "building-reading-stamina-at-home",
  "understanding-your-child-s-iep",
  "sensory-friendly-study-spaces",
  "talking-about-feelings",
] as const;

export const LIBRARY_GUIDE_KEYS = [
  "visual-schedules-that-stick",
  "phonics-games-for-ages-6-8",
  "preparing-for-an-iep-meeting",
  "movement-breaks-that-refocus",
  "reading-together-10-minutes-a-day",
  "celebrating-small-wins",
] as const;

export type GuideKey =
  | (typeof RECOMMENDED_GUIDE_KEYS)[number]
  | (typeof LIBRARY_GUIDE_KEYS)[number];

export const ALL_GUIDE_KEYS: readonly GuideKey[] = [
  ...RECOMMENDED_GUIDE_KEYS,
  ...LIBRARY_GUIDE_KEYS,
];

/** Shape of one written guide in the catalog (`parent.resources.articles.<key>`). */
export interface GuideArticle {
  intro: string;
  sections: { heading: string; body: string }[];
  takeaway: string;
}

export function slugifyGuideTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

/**
 * Attach the stable key to catalog items by array position. Falls back to the
 * slugified title for any item beyond the known lists (a locale must never
 * change routing, but a future EN-only addition still gets a usable key until
 * its stable key lands here).
 */
export function withStableKeys<T extends { title: string }>(
  items: T[],
  keys: readonly string[],
): (T & { key: string })[] {
  return items.map((item, i) => ({
    ...item,
    key: keys[i] ?? slugifyGuideTitle(item.title),
  }));
}

/**
 * Resolve a /parent/resources/[slug] segment against the localized catalog.
 * Matches the stable key first; falls back to the slugified localized title so
 * any historical locale-derived link keeps landing on its guide.
 */
export function resolveGuide<T extends { title: string; key: string }>(
  slug: string,
  items: T[],
): T | undefined {
  return (
    items.find((r) => r.key === slug) ??
    items.find((r) => slugifyGuideTitle(r.title) === slug)
  );
}
