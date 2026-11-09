/**
 * Canonical tutor registry — the 14 AIVO tutors and their billing SKUs.
 *
 * This is the single source of truth for tutor *identity* consumed by
 * billing-svc, tutor-svc, learning-svc, the web app, the mobile app,
 * lesson generation, and marketing. Presentation metadata (avatars,
 * colours, taglines) lives in `@aivo/brand`; that package aligns to the
 * keys defined here (see `tests/catalog-alignment.test.ts`).
 *
 * Do NOT maintain a second tutor list anywhere. If a tutor changes,
 * change it here.
 */

export type TutorKey =
  | "nova"
  | "sage"
  | "spark"
  | "chrono"
  | "pixel"
  | "echo"
  | "harmony"
  | "atlas"
  | "cadence"
  | "vigor"
  | "lingua"
  | "forge"
  | "compass"
  | "muse";

/**
 * Legacy per-tutor add-on SKUs. Add-ons are no longer sold (plans bundle
 * tutors by subject), but the SKU↔key mapping is retained because Stripe
 * line items, `tutor_subscriptions` rows, and the AI persona registry are
 * keyed by SKU. The mapping is stable; do not renumber.
 */
export type TutorSku =
  | "ADDON_TUTOR_MATH"
  | "ADDON_TUTOR_ELA"
  | "ADDON_TUTOR_SCIENCE"
  | "ADDON_TUTOR_HISTORY"
  | "ADDON_TUTOR_CODING"
  | "ADDON_TUTOR_SPEECH"
  | "ADDON_TUTOR_SEL"
  | "ADDON_TUTOR_SOCIAL_STUDIES"
  | "ADDON_TUTOR_ARTS"
  | "ADDON_TUTOR_PE_HEALTH"
  | "ADDON_TUTOR_LANGUAGES"
  | "ADDON_TUTOR_STEM_DESIGN"
  | "ADDON_TUTOR_LIFE_SKILLS"
  | "ADDON_TUTOR_CREATIVE_WRITING";

export interface TutorMeta {
  key: TutorKey;
  sku: TutorSku;
  /** Display name used by parent/admin/marketing surfaces. */
  displayName: string;
  /** Primary domain headline (from the canonical product spec). */
  primaryDomain: string;
}

/**
 * The 14 tutors. Order is the canonical catalog order (used by tutor
 * shelves and the entitlement matrix).
 */
export const TUTOR_CATALOG: Record<TutorKey, TutorMeta> = {
  nova: { key: "nova", sku: "ADDON_TUTOR_MATH", displayName: "Nova", primaryDomain: "Mathematics" },
  sage: {
    key: "sage",
    sku: "ADDON_TUTOR_ELA",
    displayName: "Sage",
    primaryDomain: "English Language Arts",
  },
  spark: {
    key: "spark",
    sku: "ADDON_TUTOR_SCIENCE",
    displayName: "Spark",
    primaryDomain: "Science",
  },
  chrono: {
    key: "chrono",
    sku: "ADDON_TUTOR_HISTORY",
    displayName: "Chrono",
    primaryDomain: "History and Social Studies",
  },
  pixel: {
    key: "pixel",
    sku: "ADDON_TUTOR_CODING",
    displayName: "Pixel",
    primaryDomain: "Coding and Computational Thinking",
  },
  echo: {
    key: "echo",
    sku: "ADDON_TUTOR_SPEECH",
    displayName: "Echo",
    primaryDomain: "Speech and Language",
  },
  harmony: {
    key: "harmony",
    sku: "ADDON_TUTOR_SEL",
    displayName: "Harmony",
    primaryDomain: "Social-Emotional Learning",
  },
  atlas: {
    key: "atlas",
    sku: "ADDON_TUTOR_SOCIAL_STUDIES",
    displayName: "Atlas",
    primaryDomain: "Geography and World Cultures",
  },
  cadence: {
    key: "cadence",
    sku: "ADDON_TUTOR_ARTS",
    displayName: "Cadence",
    primaryDomain: "Music and Rhythm",
  },
  vigor: {
    key: "vigor",
    sku: "ADDON_TUTOR_PE_HEALTH",
    displayName: "Vigor",
    primaryDomain: "Physical Education and Health",
  },
  lingua: {
    key: "lingua",
    sku: "ADDON_TUTOR_LANGUAGES",
    displayName: "Lingua",
    primaryDomain: "World Languages",
  },
  forge: {
    key: "forge",
    sku: "ADDON_TUTOR_STEM_DESIGN",
    displayName: "Forge",
    primaryDomain: "STEM and Engineering",
  },
  compass: {
    key: "compass",
    sku: "ADDON_TUTOR_LIFE_SKILLS",
    displayName: "Compass",
    primaryDomain: "Life Skills and Executive Function",
  },
  muse: {
    key: "muse",
    sku: "ADDON_TUTOR_CREATIVE_WRITING",
    displayName: "Muse",
    primaryDomain: "Creative Arts and Expression",
  },
};

export const TUTOR_KEY_TO_SKU: Record<TutorKey, TutorSku> = Object.fromEntries(
  Object.values(TUTOR_CATALOG).map((t) => [t.key, t.sku]),
) as Record<TutorKey, TutorSku>;

export const TUTOR_SKU_TO_KEY: Record<TutorSku, TutorKey> = Object.fromEntries(
  Object.values(TUTOR_CATALOG).map((t) => [t.sku, t.key]),
) as Record<TutorSku, TutorKey>;

export const ALL_TUTOR_KEYS: readonly TutorKey[] = Object.keys(TUTOR_CATALOG) as TutorKey[];
export const ALL_TUTOR_SKUS: readonly TutorSku[] = ALL_TUTOR_KEYS.map((k) => TUTOR_KEY_TO_SKU[k]);

export function isTutorKey(value: string): value is TutorKey {
  return Object.prototype.hasOwnProperty.call(TUTOR_KEY_TO_SKU, value);
}

export function isTutorSku(value: string): value is TutorSku {
  return Object.prototype.hasOwnProperty.call(TUTOR_SKU_TO_KEY, value);
}

export function getTutorSkuForTutorKey(key: TutorKey): TutorSku {
  return TUTOR_KEY_TO_SKU[key];
}

export function getTutorKeyForTutorSku(sku: TutorSku): TutorKey {
  return TUTOR_SKU_TO_KEY[sku];
}

export function getTutorMeta(key: TutorKey): TutorMeta {
  return TUTOR_CATALOG[key];
}
