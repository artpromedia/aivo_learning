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
 *
 * That clamp is OPERATIONAL only (implementation contract §5.3–5.4): the
 * policy is `delivery-policy/1`, and `projectOperationalBand` records when
 * it clamped, so the measurement record (θ, the measurement claim) is never
 * clamped to enrollment — only the band lessons are delivered at is.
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
  if (
    raw === "k" ||
    raw === "0" ||
    raw === "kindergarten" ||
    raw === "pre-k" ||
    raw === "prek" ||
    // The platform's own stored GradeBand spellings (B23/C5): a learner
    // provisioned as PRE_K/PreK/PK previously normalized to null and got no
    // plan or contract at all. Every PreK spelling floors to K, exactly as
    // "pre-k" always has.
    raw === "pre_k" ||
    raw === "pre k" ||
    raw === "pk" ||
    raw === "preschool"
  ) {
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

// ---------------------------------------------------------------------------
// Grade band GROUPS (B23/C2/C4) — the platform's coarse K-2 / 3-5 / 6-8 /
// 9-12 vocabulary. Content (lesson templates, tutor-svc content packs) is
// authored per group; a learner may be served content from their own group,
// never a grade-3 lesson under a grade-12 goal.
// ---------------------------------------------------------------------------

export const GRADE_BAND_GROUPS = ["K-2", "3-5", "6-8", "9-12"] as const;
export type GradeBandGroup = (typeof GRADE_BAND_GROUPS)[number];

const GROUP_BOUNDS: Record<GradeBandGroup, { lo: number; hi: number }> = {
  "K-2": { lo: 0, hi: 2 },
  "3-5": { lo: 3, hi: 5 },
  "6-8": { lo: 6, hi: 8 },
  "9-12": { lo: 9, hi: 12 },
};

/**
 * The band group a grade belongs to. PRE_K groups with K-2 (it delivers at
 * K); ADULT groups with 9-12 (it delivers at 12), mirroring
 * `deliveryBandForExtended`.
 */
export function gradeBandGroupOf(band: GradeBand | ExtendedGradeBand): GradeBandGroup {
  const delivered = band === "PRE_K" || band === "ADULT" ? deliveryBandForExtended(band) : band;
  const idx = gradeBandIndex(delivered as GradeBand);
  for (const group of GRADE_BAND_GROUPS) {
    const { lo, hi } = GROUP_BOUNDS[group];
    if (idx >= lo && idx <= hi) return group;
  }
  // Unreachable for a valid GradeBand; keep the top group as the honest cap.
  return "9-12";
}

/** Index of a group in the K-2 → 9-12 ladder (K-2 = 0). */
export function gradeBandGroupIndex(group: GradeBandGroup): number {
  return GRADE_BAND_GROUPS.indexOf(group);
}

/** Inclusive grade-index bounds ([K..12] as 0..12) of a band group. */
export function gradeBandGroupBounds(group: GradeBandGroup): { lo: number; hi: number } {
  return GROUP_BOUNDS[group];
}

/**
 * Parse a grade SPAN label ("K", "3", "K-2", "3-5", "K-8", "PRE_K") into
 * inclusive grade-index bounds (K = 0 … 12 = 12). PreK endpoints floor to K
 * and ADULT endpoints cap at 12, as everywhere else. Null for anything
 * unparseable — a span must say what it is, never be assumed.
 */
export function parseGradeSpan(input: string | null | undefined): { lo: number; hi: number } | null {
  if (input == null) return null;
  const raw = String(input).trim();
  if (raw.length === 0) return null;
  const endpointIndex = (part: string): number | null => {
    const extended = normalizeExtendedGradeBand(part);
    if (!extended) return null;
    return gradeBandIndex(deliveryBandForExtended(extended));
  };
  // A range is "<endpoint>-<endpoint>" — but endpoints themselves may carry
  // hyphens ("pre-k"), so try the whole string as one endpoint first.
  const single = endpointIndex(raw);
  if (single != null) return { lo: single, hi: single };
  const m = raw.match(/^(.+?)\s*-\s*(.+)$/);
  if (!m) return null;
  const lo = endpointIndex(m[1]!);
  const hi = endpointIndex(m[2]!);
  if (lo == null || hi == null) return null;
  return { lo: Math.min(lo, hi), hi: Math.max(lo, hi) };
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

/** The policy's largest offset: its open-ended bottom class (θ < -1.0). */
const MAX_THETA_OFFSET = THETA_OFFSETS[THETA_OFFSETS.length - 1]!.offset;

/** The operational delivery policy above — the one lessons are served by. */
export const DELIVERY_POLICY_VERSION = "delivery-policy/1";

/**
 * An estimate projected onto the whole-grade band instruction is delivered
 * at. Keeps the source θ and says whether the policy clamped, so the
 * measurement itself never has to be.
 */
export interface OperationalBandProjection {
  band: GradeBand;
  policyVersion: string;
  /**
   * The band sits at the target (enrolled) ceiling: θ is in the policy's
   * open-ended top class, so an ability ABOVE the target is served at it.
   */
  clampedAtTarget: boolean;
  /**
   * The band sits at the policy floor: θ is in the open-ended bottom class
   * (three bands below), or the K floor cut the offset short — an ability
   * further below is served at this band.
   */
  clampedAtFloor: boolean;
  /** The θ that was projected, unchanged. */
  sourceTheta: number;
}

function projectWithPolicy(
  caller: string,
  theta: number,
  enrolledBand: GradeBand,
  policyVersion: string,
  sourceTheta: number,
): OperationalBandProjection {
  if (!Number.isFinite(theta)) {
    // A non-finite θ is a caller bug, not a learner signal — fail loudly
    // rather than silently placing the learner at an arbitrary level.
    throw new Error(`${caller}: theta must be finite, got ${theta}`);
  }
  const { offset } = THETA_OFFSETS.find((t) => theta >= t.minTheta)!;
  const unclampedIdx = gradeBandIndex(enrolledBand) - offset;
  const idx = Math.max(0, unclampedIdx);
  return {
    band: GRADE_BANDS[idx] as GradeBand,
    policyVersion,
    clampedAtTarget: offset === 0,
    clampedAtFloor: offset === MAX_THETA_OFFSET || unclampedIdx < 0,
    sourceTheta,
  };
}

/**
 * Project a baseline θ onto the operational delivery band under
 * `delivery-policy/1` (relative to the enrolled band, clamped to
 * [K, enrolled]), recording the clamps. The only operational projection.
 */
export function projectOperationalBand(theta: number, enrolledBand: GradeBand): OperationalBandProjection {
  return projectWithPolicy("projectOperationalBand", theta, enrolledBand, DELIVERY_POLICY_VERSION, theta);
}

/**
 * Map a baseline θ to the delivery grade band, relative to the enrolled
 * grade band and clamped to [K, enrolled]. The band of
 * `projectOperationalBand` — every consumer is unchanged.
 */
export function deliveryLevelFromTheta(theta: number, enrolledBand: GradeBand): GradeBand {
  return projectWithPolicy("deliveryLevelFromTheta", theta, enrolledBand, DELIVERY_POLICY_VERSION, theta).band;
}

/**
 * A bank whose item-parameter scale IS an authored grade ladder:
 * b ≈ (grade − anchorGrade) · logitsPerGrade.
 */
export interface AuthoredGradeLadder {
  anchorGrade: number;
  logitsPerGrade: number;
}

/**
 * baseline-core v2's documented ladder (assessment-bank-v2.json
 * `calibration.note`: "b = (grade-4)*0.55"; the same ladder seeds the
 * server run in assessment-svc baseline-run). Authored, not field-calibrated.
 */
export const BASELINE_CORE_V2_GRADE_LADDER: Readonly<AuthoredGradeLadder> = Object.freeze({
  anchorGrade: 4,
  logitsPerGrade: 0.55,
});

/**
 * SHADOW ONLY — never served (contract §5.3, §9 Q2: no cutover without
 * product + psychometric sign-off). Provisional policy.
 */
export const DELIVERY_POLICY_V2_SHADOW_VERSION = "delivery-policy/2";

/**
 * delivery-policy/2, computed in shadow for banks whose parameter scale is
 * an authored grade ladder: θ is first made enrollment-relative on the
 * ladder (θ − (enrolled − anchor)·logitsPerGrade), then the v1 offsets and
 * clamps apply. v1 reads the ABSOLUTE ladder θ as if it were an offset from
 * enrollment (review S3: a Grade-7 learner with ladder ability 5.5 is served
 * on grade 7 under v1, grade 5 here). Persist it as `operational.shadow`;
 * nothing operational may read it.
 */
export function projectOperationalBandShadowV2(
  theta: number,
  enrolledBand: GradeBand,
  ladder: Readonly<AuthoredGradeLadder>,
): OperationalBandProjection {
  if (!Number.isFinite(ladder.anchorGrade) || !(Number.isFinite(ladder.logitsPerGrade) && ladder.logitsPerGrade > 0)) {
    throw new Error("projectOperationalBandShadowV2: ladder must have a finite anchor and a positive step");
  }
  const relative = theta - (gradeBandIndex(enrolledBand) - ladder.anchorGrade) * ladder.logitsPerGrade;
  return projectWithPolicy(
    "projectOperationalBandShadowV2",
    relative,
    enrolledBand,
    DELIVERY_POLICY_V2_SHADOW_VERSION,
    theta,
  );
}

/**
 * BX02 item 7 — which delivery policy the deployment SERVES. Default 1
 * (`delivery-policy/1`, today's behaviour). `AIVO_DELIVERY_POLICY=2` serves
 * the enrollment-relative ladder policy below. The cutover is a product +
 * psychometric decision (contract §5.3) — code never flips the default.
 */
export function resolveDeliveryPolicyVersion(
  env: Record<string, string | undefined> = process.env,
): 1 | 2 {
  return String(env.AIVO_DELIVERY_POLICY ?? "").trim() === "2" ? 2 : 1;
}

/** The operational version string of `delivery-policy/2` when SERVED. */
export const DELIVERY_POLICY_V2_VERSION = "delivery-policy/2";

/**
 * delivery-policy/2 as the OPERATIONAL projection (served only under
 * `AIVO_DELIVERY_POLICY=2`): the authored ladder is read as what it is — an
 * absolute grade scale (ability grade = anchor + θ/step) — and the band is
 * that ability grade, clamped to [K, enrolled]. Unlike v1 there is NO fixed
 * 3-band cap: a grade-7 learner whose measured ability sits at grade 3 is
 * served at grade 3 (v1 serves them at grade 5 and can never go below
 * grade 4); the only floor is K. Above-grade ability still clamps to the
 * enrolled band (stretch stays with the parent-approved upward loop).
 */
export function projectOperationalBandV2(
  theta: number,
  enrolledBand: GradeBand,
  ladder: Readonly<AuthoredGradeLadder>,
): OperationalBandProjection {
  if (!Number.isFinite(theta)) {
    throw new Error(`projectOperationalBandV2: theta must be finite, got ${theta}`);
  }
  if (!Number.isFinite(ladder.anchorGrade) || !(Number.isFinite(ladder.logitsPerGrade) && ladder.logitsPerGrade > 0)) {
    throw new Error("projectOperationalBandV2: ladder must have a finite anchor and a positive step");
  }
  const enrolledIdx = gradeBandIndex(enrolledBand);
  // Grade number ↔ GRADE_BANDS index (K = 0 … 12 = 12), so the ladder's
  // ability grade is directly an index on the band scale.
  const abilityIdx = ladder.anchorGrade + theta / ladder.logitsPerGrade;
  const unclampedIdx = Math.min(enrolledIdx, Math.round(abilityIdx));
  const idx = Math.max(0, unclampedIdx);
  return {
    band: GRADE_BANDS[idx] as GradeBand,
    policyVersion: DELIVERY_POLICY_V2_VERSION,
    clampedAtTarget: Math.round(abilityIdx) >= enrolledIdx,
    clampedAtFloor: unclampedIdx <= 0,
    sourceTheta: theta,
  };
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
  // Harmony's SEL domain spellings that predate this table folded to the
  // slug "social-emotional"; canonicalise them to the persisted "social"
  // key so an SEL placement is never split across two delivery_levels keys
  // (four-area Discovery, contract §2.5; alias-drift fix).
  "social emotional": "social",
  // Harmony's REGISTRY subject (B23/C3). It slugged to "feelings-and-sel",
  // which matched no skill graph, so Harmony's planner contract never had a
  // target and its SEL placement split from the persisted "social" key.
  "feelings & sel": "social",
  "feelings and sel": "social",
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
  history: "social-studies", // Chrono's history domain is the social-studies curriculum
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

/**
 * BX02 item 7 — `deliveryLevelsFromThetas` under delivery-policy/2: the same
 * per-subject map, projected with the authored ladder (uncapped below grade,
 * floor K). Only a ladder bank may be projected this way.
 */
export function deliveryLevelsFromThetasV2(
  subjectThetas: Record<string, number>,
  enrolledBand: GradeBand,
  ladder: Readonly<AuthoredGradeLadder>,
): Record<string, GradeBand> {
  const out: Record<string, GradeBand> = {};
  for (const [rawSubject, theta] of Object.entries(subjectThetas)) {
    if (!Number.isFinite(theta)) continue;
    const key = canonicalSubjectKey(rawSubject);
    if (!key) continue;
    out[key] = projectOperationalBandV2(theta, enrolledBand, ladder).band;
  }
  return out;
}
