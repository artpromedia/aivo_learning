/**
 * Grade-band normalization + the theta → delivery-level placement policy.
 *
 * Single source of truth for how a learner's baseline ability estimate
 * (logit θ from `learner_profiles.thetaPlacement`) maps onto the grade band
 * their lesson content is DELIVERED at, relative to their enrolled grade.
 * Consumed by assessment-svc (writes `curriculum_alignment.delivery_level`
 * on baseline finalization) and learning-svc (reads it for generation, and
 * falls back to the enrolled grade when a learner predates the baseline).
 *
 * Placement policy (product decision, adaptive-learning E2E Sprint 2):
 *   θ ≥  0.4          → on grade          (offset 0)
 *   -0.3 ≤ θ < 0.4    → one band below    (offset 1)
 *   -1.0 ≤ θ < -0.3   → two bands below   (offset 2)
 *   θ < -1.0          → three bands below (offset 3)
 * The result is clamped to [K, enrolled grade] — delivery level never
 * exceeds the enrolled grade (stretch beyond grade level is handled by the
 * upward-progression recommendation loop, not by the baseline placement).
 */

/** Canonical grade bands, foundational → advanced. */
export const GRADE_BANDS = [
  "K",
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "11",
  "12",
] as const;

export type GradeBand = (typeof GRADE_BANDS)[number];

const ORDINAL_WORDS: Record<string, GradeBand> = {
  kindergarten: "K",
  first: "1",
  second: "2",
  third: "3",
  fourth: "4",
  fifth: "5",
  sixth: "6",
  seventh: "7",
  eighth: "8",
  ninth: "9",
  tenth: "10",
  eleventh: "11",
  twelfth: "12",
};

/**
 * Extended grade bands (GL-A5-4). `@aivo/skill-graphs` targets content at
 * PRE_K and ADULT in addition to K-12; `normalizeGradeBand` collapses both
 * into the K-12 domain (PRE_K floors to K, ADULT is unparseable), which
 * silently makes PRE_K-targeted and adult content unreachable through
 * normalized routing. `ExtendedGradeBand` is the LOSSLESS vocabulary — the
 * same set skill-graphs authors against.
 */
export const EXTENDED_GRADE_BANDS = ["PRE_K", ...GRADE_BANDS, "ADULT"] as const;
export type ExtendedGradeBand = (typeof EXTENDED_GRADE_BANDS)[number];

/**
 * Lossless normalization to the skill-graphs band vocabulary: PRE_K and
 * ADULT survive as themselves instead of being floored or dropped. Use this
 * wherever content targeting is at stake (pack/skill selection); use
 * `normalizeGradeBand` only where a K-12 delivery level is genuinely
 * required. Returns null for unparseable input — never a substituted
 * constant.
 */
export function normalizeExtendedGradeBand(
  input: string | null | undefined,
): ExtendedGradeBand | null {
  if (input == null) return null;
  const raw = String(input).trim().toLowerCase();
  if (raw.length === 0) return null;
  if (
    raw === "pre-k" ||
    raw === "prek" ||
    raw === "pre_k" ||
    raw === "pre k" ||
    raw === "preschool" ||
    raw === "pk"
  ) {
    return "PRE_K";
  }
  if (raw === "adult" || raw === "adult-ed" || raw === "adult education" || raw === "post-secondary") {
    return "ADULT";
  }
  return normalizeGradeBand(input);
}

/**
 * The K-12 delivery band an extended band maps onto, for the paths that
 * genuinely need one. PRE_K delivers at K and ADULT at 12 — but this is an
 * EXPLICIT, named projection at the point of use, not a silent loss inside
 * parsing.
 */
export function deliveryBandForExtended(band: ExtendedGradeBand): GradeBand {
  if (band === "PRE_K") return "K";
  if (band === "ADULT") return "12";
  return band;
}

/**
 * Normalize a free-form grade string ("K", "k", "0", "3", "Grade 3",
 * "3rd", "THIRD", "Year 4") to a canonical K-12 band, or null when it
 * cannot be parsed. Callers must treat null as "grade unknown" and surface
 * it — never substitute a constant.
 *
 * NOTE (GL-A5-4): this deliberately floors PRE_K to K, because its result
 * feeds K-12 delivery-level selection. For CONTENT TARGETING use
 * `normalizeExtendedGradeBand`, which preserves PRE_K and ADULT.
 */
export function normalizeGradeBand(input: string | null | undefined): GradeBand | null {
  if (input == null) return null;
  const raw = String(input).trim().toLowerCase();
  if (raw.length === 0) return null;
  if (raw === "k" || raw === "0" || raw === "kindergarten" || raw === "pre-k" || raw === "prek") {
    // Pre-K floors to K: the catalogue's lowest band.
    return "K";
  }
  if (ORDINAL_WORDS[raw]) return ORDINAL_WORDS[raw];
  // "grade 3" / "year 4" / "g3" / "3rd" / plain "3"
  const m = raw.match(/^(?:grade|year|gr|g)?\s*(\d{1,2})(?:st|nd|rd|th)?$/);
  if (m) {
    const n = Number(m[1]);
    if (n >= 1 && n <= 12) return GRADE_BANDS[n] as GradeBand;
    if (n === 0) return "K";
  }
  return null;
}

/** Index of a band in the K→12 ladder (K = 0). */
export function gradeBandIndex(band: GradeBand): number {
  return GRADE_BANDS.indexOf(band);
}

/**
 * θ thresholds separating the placement bands, sorted descending. The single
 * source the adaptive-baseline stop rule (placement stability) shares with
 * the offset mapping below — keep both derived from this constant.
 */
export const DELIVERY_THETA_BOUNDARIES = [0.4, -0.3, -1.0] as const;

/** Theta thresholds for the placement offsets, most-supported first. */
const THETA_OFFSETS: ReadonlyArray<{ minTheta: number; offset: number }> = [
  { minTheta: DELIVERY_THETA_BOUNDARIES[0], offset: 0 },
  { minTheta: DELIVERY_THETA_BOUNDARIES[1], offset: 1 },
  { minTheta: DELIVERY_THETA_BOUNDARIES[2], offset: 2 },
  { minTheta: Number.NEGATIVE_INFINITY, offset: 3 },
];

/**
 * Map a baseline θ to the delivery grade band, relative to the enrolled
 * grade band and clamped to [K, enrolled].
 */
export function deliveryLevelFromTheta(theta: number, enrolledBand: GradeBand): GradeBand {
  if (!Number.isFinite(theta)) {
    // A non-finite θ is a caller bug, not a learner signal — fail loudly
    // rather than silently placing the learner at an arbitrary level.
    throw new Error(`deliveryLevelFromTheta: theta must be finite, got ${theta}`);
  }
  const { offset } = THETA_OFFSETS.find((t) => theta >= t.minTheta)!;
  const idx = Math.max(0, gradeBandIndex(enrolledBand) - offset);
  return GRADE_BANDS[idx] as GradeBand;
}

/**
 * Canonical subject key for per-subject placement (Wave C, G1).
 *
 * Producers (assessment finalize, recommendation apply) and consumers
 * (learning-svc grade-target, web skill selection) name subjects in
 * different vocabularies: brand tutor domains ("Mathematics",
 * "English Language Arts"), ai-svc chapter domains ("ela", "sel",
 * "executive_function"), and web subject slugs ("reading", "social").
 * `curriculum_alignment.delivery_levels` is keyed by THIS function's
 * output — every reader and writer must round-trip through it, or a
 * subject silently falls back to the global level.
 */
const SUBJECT_KEY_ALIASES: Record<string, string> = {
  math: "math",
  mathematics: "math",
  reading: "reading",
  ela: "reading",
  english: "reading",
  "english language arts": "reading",
  // Sage's umbrella domain spans the reading AND writing curricula. Its
  // placement/mastery key stays "reading" — the key every persisted
  // delivery_levels / mastery row for this tutor already uses (the domain
  // was previously "English Language Arts") — mirroring how Compass's
  // umbrella collapses to "life-skills" below. Graph-level consumers that
  // want BOTH curricula expand via `umbrellaSubjectKeys`.
  "reading & writing": "reading",
  "reading and writing": "reading",
  writing: "writing",
  science: "science",
  social: "social",
  sel: "social",
  "social-emotional learning": "social",
  "social emotional learning": "social",
  speech: "speech",
  "speech & language therapy": "speech",
  "speech and language therapy": "speech",
  "executive function": "executive-function",
  "life skills": "life-skills",
  "life skills & executive function": "life-skills",
  "life skills and executive function": "life-skills",
  // Compass's umbrella domain (renamed from "Life Skills & Executive
  // Function") keeps the same historical placement/mastery key.
  "executive function & life skills": "life-skills",
  "executive function and life skills": "life-skills",
  "social studies": "social-studies",
  "history & social studies": "social-studies",
  "history and social studies": "social-studies",
  coding: "coding",
  "coding & computational thinking": "coding",
  "coding and computational thinking": "coding",
  geography: "geography",
  "geography & world cultures": "geography",
  "geography and world cultures": "geography",
  music: "music",
  "music & rhythm": "music",
  "music and rhythm": "music",
  "physical education": "physical-education",
  "physical education & health": "physical-education",
  "physical education and health": "physical-education",
  "pe health": "physical-education", // skill-graphs seeds: subject "pe_health"
  pe: "physical-education",
  "world languages": "world-languages",
  engineering: "engineering",
  "stem & engineering": "engineering",
  "stem and engineering": "engineering",
  "stem engineering": "engineering", // skill-graphs seeds: subject "stem_engineering"
  art: "art",
  "creative arts": "art",
  "creative arts & expression": "art",
  "creative arts and expression": "art",
};

export function canonicalSubjectKey(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const lowered = String(raw).trim().toLowerCase().replace(/[_]+/g, " ");
  if (lowered.length === 0) return null;
  const direct = SUBJECT_KEY_ALIASES[lowered] ?? SUBJECT_KEY_ALIASES[lowered.replace(/-+/g, " ")];
  if (direct) return direct;
  // Slugify fallback so an unknown subject still gets a stable key.
  const slug = lowered
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug.length > 0 ? slug : null;
}

/**
 * Umbrella tutor domains that span TWO curriculum subjects: Sage teaches
 * "Reading & Writing", Compass teaches "Executive Function & Life Skills".
 * `canonicalSubjectKey` maps each umbrella to its single historical
 * placement/mastery key (continuity with persisted `delivery_levels` and
 * mastery rows), so consumers that want the umbrella's FULL curriculum —
 * e.g. skill-graph sequencing — expand the raw label here instead. Keys of
 * this map are the normalized umbrella labels; values are the canonical
 * keys of the constituent subjects.
 */
const UMBRELLA_SUBJECT_CONSTITUENTS: Readonly<Record<string, readonly string[]>> = {
  "reading & writing": ["reading", "writing"],
  "executive function & life skills": ["executive-function", "life-skills"],
  // The pre-rename Compass label, so historical records expand identically.
  "life skills & executive function": ["life-skills", "executive-function"],
};

/**
 * Canonical subject key(s) a raw subject label spans: the umbrella domains
 * above expand to both constituent keys; every other label resolves to the
 * single `canonicalSubjectKey`. Never empty for a non-empty label.
 */
export function umbrellaSubjectKeys(raw: string | null | undefined): readonly string[] {
  if (raw == null) return [];
  const lowered = String(raw)
    .trim()
    .toLowerCase()
    .replace(/[_]+/g, " ")
    .replace(/\s+and\s+/g, " & ")
    .replace(/\s+/g, " ");
  const umbrella = UMBRELLA_SUBJECT_CONSTITUENTS[lowered];
  if (umbrella) return umbrella;
  const key = canonicalSubjectKey(raw);
  return key ? [key] : [];
}

/**
 * Per-subject θ → per-subject delivery bands (keys canonicalised).
 * Subjects whose θ is non-finite are skipped (a caller passing garbage
 * for one subject must not lose the others' placement).
 */
export function deliveryLevelsFromThetas(
  subjectThetas: Record<string, number>,
  enrolledBand: GradeBand,
): Record<string, GradeBand> {
  const out: Record<string, GradeBand> = {};
  for (const [rawSubject, theta] of Object.entries(subjectThetas)) {
    if (!Number.isFinite(theta)) continue;
    const key = canonicalSubjectKey(rawSubject);
    if (!key) continue;
    out[key] = deliveryLevelFromTheta(theta, enrolledBand);
  }
  return out;
}
