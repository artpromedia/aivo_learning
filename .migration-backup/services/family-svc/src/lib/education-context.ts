/**
 * Resolved education context (CTX delta) — THE one runtime read.
 *
 * Derives `ResolvedEducationContext` exclusively from canonical learner
 * fields (learners.schooling_mode / affiliation / subject_source_policies
 * / schedule_rhythm / academic_year / curriculum_framework / jurisdiction)
 * plus the normalized learner_subject_programs rows. Raw parent-assessment
 * answers are NEVER consulted here — the assessment is the capture
 * experience, the canonical record is the truth, and every consumer
 * (assistants, planners, builders) calls this instead of re-asking.
 *
 * Honesty rules encoded:
 *   - NULL schooling_mode = "needs review" — reported as missing, never
 *     inferred from the absence of a school (an unaffiliated learner is
 *     NOT silently homeschool);
 *   - affiliation counts only when parent/admin-CONFIRMED;
 *   - hybrid completeness requires every mapped subject's source to be
 *     parent-resolved (confirmed), and any live two-primary conflict
 *     (blocked by a partial unique index, but disputed rows surface here)
 *     keeps the context incomplete;
 *   - facts that do not apply to the mode report not_applicable, never
 *     silently pass.
 */

import { and, eq, isNull } from "drizzle-orm";
import { learners, learnerSubjectPrograms } from "@aivo/db";
import type {
  ContextFactState,
  EducationContextFact,
  ResolvedEducationContext,
  SubjectSourceEntry,
} from "@aivo/aivo-intelligence-contracts";

export type { ResolvedEducationContext } from "@aivo/aivo-intelligence-contracts";

const MODES = new Set(["in_school", "homeschool", "hybrid", "not_in_school"]);
const RHYTHMS = new Set([
  "traditional_year",
  "year_round",
  "semesters",
  "trimesters",
  "quarters",
  "custom_cycles",
  "rolling",
]);

export async function resolveEducationContext(
  db: any,
  learnerId: string,
  now: Date = new Date(0),
): Promise<ResolvedEducationContext | null> {
  const [learner] = await db.select().from(learners).where(eq(learners.id, learnerId));
  if (!learner) return null;

  // Live normalized subject programs (effective_to IS NULL = in force).
  const programRows = await db
    .select()
    .from(learnerSubjectPrograms)
    .where(
      and(
        eq(learnerSubjectPrograms.learnerId, learnerId),
        isNull(learnerSubjectPrograms.effectiveTo),
      ),
    );
  const subjectPrograms: SubjectSourceEntry[] = programRows.map((r: any) => ({
    subject: r.subject,
    providerKind: r.providerKind,
    providerName: r.providerName ?? null,
    curriculumAuthority: r.curriculumAuthority,
    authorityRole: r.authorityRole,
    confirmationStatus: r.confirmationStatus,
    effectiveFrom: r.effectiveFrom ? String(r.effectiveFrom) : null,
    effectiveTo: null,
  }));

  const mode =
    typeof learner.schoolingMode === "string" && MODES.has(learner.schoolingMode)
      ? (learner.schoolingMode as ResolvedEducationContext["schoolingMode"])
      : null;
  const policies = (learner.subjectSourcePolicies ?? {}) as Record<string, string>;

  const facts = {} as Record<EducationContextFact, ContextFactState>;

  facts.schooling_mode = mode ? "confirmed" : "missing";

  // Affiliation applies to in_school and hybrid; homeschool/not_in_school
  // never require (or ask for) a school.
  if (mode === "in_school" || mode === "hybrid") {
    const hasSchool = Boolean(learner.schoolId || learner.externalSchool);
    facts.affiliation =
      learner.affiliationStatus === "confirmed" && hasSchool
        ? "confirmed"
        : learner.affiliationStatus === "disputed"
          ? "disputed"
          : hasSchool || learner.affiliationStatus === "unconfirmed"
            ? "unconfirmed"
            : "missing";
  } else if (mode === null) {
    facts.affiliation = "missing";
  } else {
    facts.affiliation = "not_applicable";
  }

  // Subject sources: required for hybrid (every mapped subject resolved);
  // informative elsewhere.
  if (mode === "hybrid") {
    const mappedSubjects = new Set([
      ...Object.keys(policies),
      ...subjectPrograms.map((p) => p.subject),
    ]);
    if (mappedSubjects.size === 0) {
      facts.subject_sources = "missing";
    } else if (subjectPrograms.some((p) => p.confirmationStatus === "disputed")) {
      facts.subject_sources = "disputed";
    } else {
      // A subject represented ONLY by the fast-path map counts as
      // parent-resolved (the map is written on explicit confirmation);
      // normalized rows must each be confirmed.
      const unconfirmed = subjectPrograms.filter((p) => p.confirmationStatus !== "confirmed");
      facts.subject_sources = unconfirmed.length === 0 ? "confirmed" : "unconfirmed";
    }
  } else if (mode === null) {
    facts.subject_sources = "missing";
  } else {
    facts.subject_sources =
      subjectPrograms.length > 0
        ? subjectPrograms.every((p) => p.confirmationStatus === "confirmed")
          ? "confirmed"
          : "unconfirmed"
        : "not_applicable";
  }

  facts.academic_year = learner.academicYear ? "confirmed" : mode === null ? "missing" : "unconfirmed";
  facts.curriculum_framework = learner.curriculumFramework
    ? "confirmed"
    : mode === "homeschool" || mode === "not_in_school"
      ? "unconfirmed"
      : "not_applicable";
  facts.schedule_rhythm =
    typeof learner.scheduleRhythm === "string" && RHYTHMS.has(learner.scheduleRhythm)
      ? "confirmed"
      : "unconfirmed";

  // Completeness = the authority-bearing facts are settled. academic_year,
  // framework and rhythm inform planning but do not block the assistants.
  const blocking: EducationContextFact[] = ["schooling_mode", "affiliation", "subject_sources"];
  const missing = blocking.filter(
    (f) => facts[f] === "missing" || facts[f] === "disputed" || facts[f] === "unconfirmed",
  );
  // not_applicable never blocks; unconfirmed affiliation/subjects DO block
  // (the parent has not confirmed the authority-bearing selection).
  const complete = mode !== null && missing.length === 0;

  const alignment = (learner.curriculumAlignment ?? {}) as Record<string, unknown>;
  return {
    learnerId,
    schoolingMode: mode,
    affiliationStatus: learner.affiliationStatus ?? null,
    schoolId: learner.schoolId ?? null,
    districtId: learner.districtId ?? null,
    externalSchool: (learner.externalSchool as Record<string, unknown>) ?? null,
    academicYear: learner.academicYear ?? null,
    curriculumFramework: learner.curriculumFramework ?? null,
    jurisdiction: learner.jurisdiction ?? null,
    scheduleRhythm:
      typeof learner.scheduleRhythm === "string" && RHYTHMS.has(learner.scheduleRhythm)
        ? (learner.scheduleRhythm as ResolvedEducationContext["scheduleRhythm"])
        : null,
    subjectSourcePolicies: policies,
    subjectPrograms,
    facts,
    complete,
    missing,
    sourceRef: typeof alignment.educationContextSourceRef === "string"
      ? alignment.educationContextSourceRef
      : null,
    resolvedAt: now.toISOString(),
  };
}

/** One-line human summary for assistant context (no re-asking). */
export function educationContextSummaryLine(ctx: ResolvedEducationContext): string {
  if (!ctx.schoolingMode) return "educationContext=missing (needs review — link to the assessment)";
  const parts = [`mode=${ctx.schoolingMode}`];
  if (ctx.schoolingMode === "in_school" || ctx.schoolingMode === "hybrid") {
    parts.push(`affiliation=${ctx.facts.affiliation}`);
  }
  if (ctx.schoolingMode === "hybrid") {
    const bySource = Object.entries(ctx.subjectSourcePolicies)
      .map(([s, v]) => `${s}:${v}`)
      .concat(ctx.subjectPrograms.map((p) => `${p.subject}:${p.providerKind}(${p.authorityRole})`));
    parts.push(`subjects=${bySource.join(",") || "unmapped"}`);
  }
  if (ctx.academicYear) parts.push(`year=${ctx.academicYear}`);
  if (ctx.curriculumFramework) parts.push(`framework=${ctx.curriculumFramework}`);
  if (ctx.scheduleRhythm) parts.push(`rhythm=${ctx.scheduleRhythm}`);
  parts.push(ctx.complete ? "context=confirmed" : `context=incomplete(${ctx.missing.join("|")})`);
  return parts.join(" ");
}
