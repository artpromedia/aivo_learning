/**
 * levelVocabulary: the one mapping from a learner's level facts to copy.
 *
 * Parents used to meet four "level" vocabularies (presented-at grade,
 * placement band, mastery enum, mastery %). Every surface now goes through
 * `describeLevel`, which returns i18n key descriptors under `levels.*` (the
 * package embeds no copy; apps translate). Zero dependency: no React, no DOM,
 * so React Native can bundle it through "@aivo/learner-ui/level-vocabulary".
 *
 * Learner copy never compares to grade ("Level 3"); parent copy names both
 * the level and the enrolled grade it climbs toward.
 */

export type LevelAudience = "learner" | "parent";

/** How the current level was established. */
export type LevelPlacementStatus =
  | "placed"
  | "finding"
  | "observation"
  | "unknown";

export type LevelConfidence = "high" | "medium" | "low";

export interface LevelFacts {
  /** Band the material is presented at (delivery level). */
  deliveryBand: string | null | undefined;
  /** Enrolled grade band: the curriculum target. */
  gradeBand: string | null | undefined;
  placementStatus?: LevelPlacementStatus | null;
  confidence?: LevelConfidence | null;
}

export interface LevelCopy {
  key: string;
  values: Record<string, string>;
}

export interface LevelDescription {
  primary: LevelCopy;
  qualifier: LevelCopy | null;
  /** Delivery level has reached the enrolled grade. */
  caughtUp: boolean;
  /** Canonical bands ("PreK" | "K" | "1".."12"), null when unknown. */
  level: string | null;
  grade: string | null;
}

const PLACEMENT_STATUSES: readonly LevelPlacementStatus[] = [
  "placed",
  "finding",
  "observation",
  "unknown",
];

/** "Grade 3", "grade-3", "3", "K", "kindergarten", "PRE_K", "PreK" → canonical. */
export function normalizeLevelBand(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const s = input.trim().toLowerCase().replace(/[\s_-]+/g, "");
  if (!s) return null;
  if (s === "prek" || s === "pk" || s === "prekindergarten") return "PreK";
  if (s === "k" || s === "kindergarten" || s === "gradek") return "K";
  const m = /^(?:grade|g)?(\d{1,2})$/.exec(s);
  if (m) {
    const n = Number(m[1]);
    if (n >= 1 && n <= 12) return String(n);
  }
  return null;
}

/** PreK = -1, K = 0, grades 1..12 as themselves; null when unknown. */
export function levelBandIndex(band: string | null): number | null {
  if (band === null) return null;
  if (band === "PreK") return -1;
  if (band === "K") return 0;
  const n = Number(band);
  return Number.isInteger(n) ? n : null;
}

export function normalizePlacementStatus(input: unknown): LevelPlacementStatus {
  return typeof input === "string" &&
    (PLACEMENT_STATUSES as readonly string[]).includes(input)
    ? (input as LevelPlacementStatus)
    : "unknown";
}

function qualifierFor(
  status: LevelPlacementStatus,
  confidence: LevelConfidence | null | undefined,
  audience: LevelAudience,
  hasLevel: boolean,
): LevelCopy | null {
  if (status === "unknown") return null;
  if (status === "finding") {
    // The learner's primary copy already says "finding your level".
    return audience === "learner" && !hasLevel
      ? null
      : { key: `levels.status.${audience}.finding`, values: {} };
  }
  if (status === "placed" && confidence === "low") {
    return { key: `levels.status.${audience}.placedEarly`, values: {} };
  }
  return { key: `levels.status.${audience}.${status}`, values: {} };
}

export function describeLevel(
  facts: LevelFacts,
  audience: LevelAudience,
): LevelDescription {
  const level = normalizeLevelBand(facts.deliveryBand);
  const grade = normalizeLevelBand(facts.gradeBand);
  const status = normalizePlacementStatus(facts.placementStatus);
  const li = levelBandIndex(level);
  const gi = levelBandIndex(grade);
  const caughtUp = li !== null && gi !== null && li >= gi;
  const qualifier = qualifierFor(status, facts.confidence, audience, level !== null);

  let primary: LevelCopy;
  if (audience === "learner") {
    primary = level
      ? { key: "levels.learner.level", values: { level } }
      : { key: "levels.learner.finding", values: {} };
  } else if (level && grade) {
    primary = caughtUp
      ? { key: "levels.parent.atGrade", values: { grade } }
      : { key: "levels.parent.workingToward", values: { level, grade } };
  } else if (level) {
    primary = { key: "levels.parent.levelOnly", values: { level } };
  } else if (grade) {
    primary = { key: "levels.parent.gradeOnly", values: { grade } };
  } else {
    primary = { key: "levels.parent.notMeasured", values: {} };
  }
  return { primary, qualifier, caughtUp, level, grade };
}

/** Skill-mastery enum (common.mastery) leaves, reworded to the vocabulary. */
export const MASTERY_LEVELS = ["new", "building", "on_grade", "advanced"] as const;
export type MasteryLevel = (typeof MASTERY_LEVELS)[number];
