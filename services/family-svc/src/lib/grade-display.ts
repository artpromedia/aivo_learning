/**
 * Grade display for learner-facing family surfaces.
 *
 * learners.gradeLevel holds heterogeneous forms by design: "4" (district CSV),
 * "Grade 4" (the web BFF's band map + @aivo/scoring's own scheme label),
 * "PreK", "Kindergarten", "Grade R". Render sites must therefore be
 * IDEMPOTENT — the 2026-08-21 fixture-health failures were this route
 * prefixing an already-prefixed value into "Grade Grade 4". Mirrors the
 * client-side contract in apps/mobile/src/presentation.ts (formatGradeBand):
 * never double-prefix, never fabricate.
 */
export function gradeBandLabel(raw: string | null | undefined): string {
  const s = (raw ?? "").trim();
  if (!s) return "";
  const hadPrefix = /^grades?\s+/i.test(s);
  // Collapse repeated prefixes so an already-corrupt stored row still renders sane.
  const bare = s.replace(/^(grades?\s+)+/i, "").trim();
  // A prefix with no rung ("Grade", "Grade ") carries no information.
  if (!bare || /^grades?$/i.test(bare)) return "";
  const num = /^(\d{1,2})(st|nd|rd|th)?$/i.exec(bare);
  if (num) return `Grade ${num[1]}`;
  // Non-numeric rungs: keep a single prefix when one was present ("Grade R"),
  // pass already-human labels through untouched ("PreK", "Kindergarten").
  return hadPrefix ? `Grade ${bare}` : bare;
}

/**
 * How a stored grade was chosen (learners.grade_source, migration 0382). The
 * same set as @aivo/grade-placement's GradeSource, identity-svc's
 * GRADE_SOURCES and apps/web learner-onboarding.ts; anything else (NULL for a
 * row written before 0382, or an unknown spelling) is unknown.
 */
export const GRADE_SOURCES = [
  "suggested_auto",
  "suggested_confirmed",
  "parent_selected",
  "parent_override",
  "legacy_band",
  "legacy_default",
] as const;
export type GradeSource = (typeof GRADE_SOURCES)[number];

export function isGradeSource(value: unknown): value is GradeSource {
  return typeof value === "string" && (GRADE_SOURCES as readonly string[]).includes(value);
}
