/**
 * "Why this lesson?" — the pure sentence/gating logic behind the mobile
 * learner chip (mobile twin of apps/web/src/components/learner/lesson-shell/
 * WhyLessonChip.tsx). The web component does not export its helpers from a
 * shared lib, so this module mirrors that source of truth verbatim; the
 * node-test suite pins both the behavior and the mirror so they cannot drift.
 *
 * Learner-surface rules (identical to web):
 *   - class plan — provenance names a unit AND the source is the teacher's /
 *     school's / district's plan;
 *   - standards  — jurisdictional standards resolved for the learner's grade;
 *   - fallback   — anything else (including no provenance): a warm, honest
 *     line that claims no school connection.
 *   - a unit title that reads as a file name or address falls back (no admin
 *     vocabulary, no emails, no file names on a learner surface);
 *   - the chip is HIDDEN entirely for Pre-Symbolic functioning (the sentence
 *     forms assume symbolic reading).
 *
 * No React, no native imports, no path aliases — unit-tested under plain
 * `node --test` (src/__tests__/why-lesson-chip.test.ts).
 */

const CLASS_PLAN_SOURCES: ReadonlySet<string> = new Set([
  "teacher_uploaded_plan",
  "school_curriculum",
  "district_curriculum",
]);

/** Served-lesson relation to the bound objective (server `lessonGoal.role`). */
export type ObjectiveRole = "target" | "bridge" | "unbound" | "open_topic" | null | undefined;

/**
 * FX07: a class claim needs BOTH a class-plan source and the server binding
 * the served lesson to that objective (target) or to a bridge toward it.
 * Provenance alone never claims class alignment.
 */
export function classAlignmentOf(source: string | null | undefined, role: ObjectiveRole): "target" | "bridge" | null {
  if (!source || !CLASS_PLAN_SOURCES.has(source)) return null;
  return role === "target" || role === "bridge" ? role : null;
}

/** The objective role a goal card actually claims: practice/probe serves claim none. */
export function goalObjectiveRole(goal: { kind?: string | null; role?: string | null } | null | undefined): ObjectiveRole {
  if (!goal || goal.kind === "practice" || goal.kind === "probe") return null;
  return goal.role === "target" || goal.role === "bridge" ? goal.role : null;
}

/** Unit titles must read as learning content — never a file name or address. */
export function learnerSafeUnit(unit: unknown): string | null {
  if (typeof unit !== "string") return null;
  const s = unit.trim();
  if (!s || s.length > 80) return null;
  if (s.includes("@")) return null;
  if (/\.(pdf|docx?|xlsx?|pptx?|csv|txt|png|jpe?g)$/i.test(s)) return null;
  return s;
}

export type WhyLessonSentence =
  | { kind: "classTarget"; unit: string }
  | { kind: "classBridge"; unit: string }
  | { kind: "standards"; grade: string }
  | { kind: "fallback" };

export function pickWhyLessonSentence(session: {
  curriculumSource?: string | null;
  curriculumProvenance?: Record<string, unknown> | null;
}, objectiveRole?: ObjectiveRole): WhyLessonSentence {
  const source = session.curriculumSource ?? null;
  const prov = session.curriculumProvenance ?? null;
  const unit = learnerSafeUnit(prov?.unit);
  const aligned = classAlignmentOf(source, objectiveRole);
  if (aligned && unit) {
    return { kind: aligned === "target" ? "classTarget" : "classBridge", unit };
  }
  const grade =
    typeof prov?.gradeLevel === "string" && prov.gradeLevel.trim() ? prov.gradeLevel.trim() : null;
  if (source === "jurisdictional_curriculum" && grade) {
    return { kind: "standards", grade };
  }
  return { kind: "fallback" };
}

/** Pre-Symbolic learners never see the chip (same test as the web component). */
export function isPreSymbolic(functioningLevel: string | null | undefined): boolean {
  return /pre[_-]?symbolic/i.test(functioningLevel ?? "");
}

/* ------------------ WhyLessonPanel parity helpers (Slice 1) ----------------- */

export const KNOWN_DEGRADATION_REASONS = [
  "learner_not_found",
  "no_authoritative_curriculum_source",
  "no_catalogue_units_for_grade",
  "no_next_grade_catalogue_units",
  "resolver_unavailable",
  "feature_disabled",
] as const;

export type KnownDegradationReason = (typeof KNOWN_DEGRADATION_REASONS)[number];

export function degradationReasonKey(reason: string | null | undefined): string {
  if (!reason) return "generic";
  return (KNOWN_DEGRADATION_REASONS as readonly string[]).includes(reason) ? reason : "generic";
}

export type FreshnessBucket =
  | { kind: "today" }
  | { kind: "days"; days: number }
  | { kind: "staleDays"; days: number };

export function freshnessBucket(checkedAt: string | null | undefined, now: Date = new Date()): FreshnessBucket | null {
  if (!checkedAt) return null;
  const at = new Date(checkedAt);
  if (Number.isNaN(at.getTime())) return null;
  const ms = now.getTime() - at.getTime();
  if (ms < 0) return { kind: "today" };
  const days = Math.floor(ms / 86_400_000);
  if (days < 1) return { kind: "today" };
  if (days < 7) return { kind: "days", days };
  return { kind: "staleDays", days };
}

export const WHY_LESSON_PROVIDER_NAMES: Record<string, string> = {
  google_classroom: "Google Classroom",
  canvas_lms: "Canvas",
  schoology: "Schoology",
};

const LEARNER_SOURCE_KEYS: Record<string, string> = {
  teacher_uploaded_plan: "schoolPlan",
  school_curriculum: "schoolPlan",
  district_curriculum: "schoolPlan",
  jurisdictional_curriculum: "standards",
  homeschool_framework: "homeschool",
  grade_level_fallback: "gradeLevel",
  holiday_plan: "holidayPlan",
  summer_bridge: "summerBridge",
};

export interface LearnerSourceProvenanceModel {
  sourceKey:
    | { kind: "gradeLevelWithGrade"; grade: string }
    | { kind: "simple"; key: string };
  freshness: FreshnessBucket | null;
  stale: boolean;
}

export function resolveLearnerSourceProvenance(input: {
  source: string | null | undefined;
  checkedAt?: string | null;
  degradationReason?: string | null;
  gradeBand?: string | null;
  now?: Date;
}): LearnerSourceProvenanceModel | null {
  const { source, checkedAt, degradationReason, gradeBand, now } = input;
  const trimmedGrade = typeof gradeBand === "string" && gradeBand.trim() ? gradeBand.trim() : null;
  let sourceKey: LearnerSourceProvenanceModel["sourceKey"] | null = null;
  if (degradationReason === "no_authoritative_curriculum_source" || source === "grade_level_fallback") {
    sourceKey = trimmedGrade
      ? { kind: "gradeLevelWithGrade", grade: trimmedGrade }
      : { kind: "simple", key: "gradeLevel" };
  } else {
    const mapped = source ? LEARNER_SOURCE_KEYS[source] : null;
    if (mapped) sourceKey = { kind: "simple", key: mapped };
  }
  if (!sourceKey) return null;
  const freshness = freshnessBucket(checkedAt ?? null, now);
  return {
    sourceKey,
    freshness,
    stale: freshness?.kind === "staleDays",
  };
}

