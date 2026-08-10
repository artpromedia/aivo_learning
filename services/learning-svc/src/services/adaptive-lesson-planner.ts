/**
 * Adaptive lesson planner (spec §8) — the single assembly point where the
 * three concepts meet for one lesson:
 *
 *   CURRICULUM TARGET (resolveCurriculumTarget — never lowered by access)
 *   × ACCESS PLAN     (resolveAccessLevel — evidence-based presentation)
 *   × MASTERY STATE   (durable session evidence + scaffold ladder)
 *
 * plus the prerequisite bridge: unmastered prerequisites of the target
 * skill are taught AS A BRIDGE inside the lesson walk — the target is
 * never abandoned for unrelated lower-grade content.
 *
 * Every prepared adaptive lesson persists its plan (adaptive_lesson_plans)
 * and its explanations (adaptive_explainability_events): adaptation is
 * data, not vibes. The planner is deterministic; the LLM only writes the
 * words inside the plan the policy layer resolved.
 */
import { and, desc, eq } from "drizzle-orm";
import {
  adaptiveExplainabilityEvents,
  adaptiveLessonPlans,
  adaptiveMasteryEvidence,
  adaptiveNextActionDecisions,
} from "@aivo/db";
import {
  resolveAccessLevel,
  resolveCurriculumTarget,
  type AccessPlan,
  type AdaptationExplanation,
  type CurriculumTarget,
  type MasteryEvidenceOutcome,
} from "@aivo/pedagogy";
import { canonicalSubjectKey } from "@aivo/scoring";
import {
  decideNextSkill,
  graphsForSubject,
  type NextSkillChoice,
  type SkillSequencerDecision,
} from "./skill-sequencer.js";
import { resolveGradeTargets, type GradeTargetResolution } from "./grade-target.js";
import { scaffoldLevelFor, type ScaffoldLevels } from "./scaffold-fading.js";

export const PLANNER_VERSION = "adaptive-planner/1";

export interface PrerequisiteBridgeEntry {
  skillId: string;
  title: string;
  reason: string;
}

export interface PlanAdaptiveLessonInput {
  learnerId: string;
  tenantId: string;
  tutorSlug: string;
  subject: string;
  /** brain_states.curriculum_alignment (grade_band, delivery_level[s]). */
  alignment: unknown;
  learnerGradeLevel: string | null;
  functioningLevel: string;
  activeAccommodations: readonly string[];
  scaffoldLevels: ScaffoldLevels | null;
  /** Baseline learning-profile evidence, when on file. */
  baseline?: {
    readingDifficulty?: boolean;
    modalityOrder?: readonly string[];
    frustrationTolerance?: "low" | "moderate" | "high";
  } | null;
  masteredSkillIds: ReadonlySet<string>;
  recentSkillIds: ReadonlySet<string>;
  schoolingMode?: "in_school" | "homeschool" | "hybrid" | "not_in_school";
  teacherPlan?: { title?: string; topics?: readonly string[]; standards?: readonly string[] } | null;
}

export interface PlannedAdaptiveLesson {
  targets: Extract<GradeTargetResolution, { ok: true }>;
  skill: NextSkillChoice | null;
  /** Workstream A7: the complete decision record behind `skill`. */
  skillDecision: SkillSequencerDecision;
  curriculumTarget: CurriculumTarget | null;
  accessPlan: AccessPlan;
  prerequisiteBridge: PrerequisiteBridgeEntry[];
  scaffoldRung: number;
  explanations: AdaptationExplanation[];
  plannerVersion: typeof PLANNER_VERSION;
}

/**
 * Plan one adaptive lesson. Returns null only when the grade context is
 * unresolvable (the route's explicit 422 path) — a plan ALWAYS exists for a
 * placed learner, even when the skill walk has nothing new (the caller then
 * reinforces the authored skill under the same plan).
 */
export function planAdaptiveLesson(input: PlanAdaptiveLessonInput): PlannedAdaptiveLesson | null {
  const targets = resolveGradeTargets({
    alignment: input.alignment,
    learnerGradeLevel: input.learnerGradeLevel,
    subject: input.subject,
  });
  if (!targets.ok) return null;

  const skillDecision = decideNextSkill({
    subject: input.subject,
    deliveryLevel: targets.deliveryLevel,
    gradeTarget: targets.gradeTarget,
    masteredSkillIds: input.masteredSkillIds,
    recentSkillIds: input.recentSkillIds,
  });
  const skill = skillDecision.selected;

  const curriculumTarget = skill
    ? resolveCurriculumTarget({
        subjectId: input.subject,
        enrolledGrade: targets.gradeTarget,
        schoolingMode: input.schoolingMode,
        skill: {
          id: skill.skillId,
          title: skill.title,
          description: skill.description,
          gradeBand: skill.gradeBand,
          prerequisites: skill.prerequisites,
          frameworkRefs: skill.frameworkRefs,
        },
        graphTitle: skill.graphTitle,
        graphFramework: skill.graphFramework,
        teacherPlan: input.teacherPlan,
      })
    : null;

  // Prerequisite bridge: the target's unmastered prerequisites become
  // explicit bridge entries — taught on the way to the target, never as a
  // detour that replaces it.
  const prerequisiteBridge: PrerequisiteBridgeEntry[] = [];
  if (skill) {
    const graphSkills = new Map(
      graphsForSubject(input.subject).flatMap((g) => g.skills.map((s) => [s.id, s] as const)),
    );
    for (const prereqId of skill.prerequisites) {
      if (input.masteredSkillIds.has(prereqId)) continue;
      const node = graphSkills.get(prereqId);
      if (!node) continue;
      prerequisiteBridge.push({
        skillId: prereqId,
        title: node.title,
        reason: `needed for ${skill.title}`,
      });
      if (prerequisiteBridge.length >= 2) break; // a bridge, not a detour
    }
  }

  const skillCodeForScaffold = skill?.skillId ?? `${canonicalSubjectKey(input.subject)}.authored`;
  const scaffoldRung = scaffoldLevelFor(
    input.scaffoldLevels,
    skillCodeForScaffold,
    difficultyBandOf(targets),
  );

  const { plan: accessPlan, explanations } = resolveAccessLevel({
    subjectKey: canonicalSubjectKey(input.subject) ?? input.subject,
    targetGrade: targets.gradeTarget,
    deliveryLevel: targets.deliveryLevel,
    functioningLevel: input.functioningLevel,
    activeAccommodations: input.activeAccommodations,
    baseline: input.baseline,
    scaffoldRung,
  });

  if (curriculumTarget) {
    explanations.unshift({
      decision: `curriculum target: grade ${curriculumTarget.targetGrade} standard ${curriculumTarget.standardCode}`,
      reason:
        targets.deliveryLevel !== targets.gradeTarget
          ? `the learner is enrolled in grade ${curriculumTarget.targetGrade}; placement delivers this subject at grade ${targets.deliveryLevel}, so the objective stays on grade while the presentation adapts`
          : `the learner is enrolled in grade ${curriculumTarget.targetGrade} and this subject is delivered on grade`,
      evidenceSources: [
        { source: "baseline", detail: `curriculum_alignment (source: ${targets.source})`, at: new Date().toISOString() },
      ],
      confidence: 0.85,
      learnerFacingSummary: `Today we're working on: ${curriculumTarget.lessonObjective}.`,
      parentFacingSummary: `This lesson teaches the grade-${curriculumTarget.targetGrade} objective “${curriculumTarget.lessonObjective}” (${curriculumTarget.framework} ${curriculumTarget.standardCode}).`,
      teacherFacingSummary: `Target: ${curriculumTarget.framework} ${curriculumTarget.standardCode} (grade ${curriculumTarget.targetGrade}); delivery band ${targets.deliveryLevel}; source ${curriculumTarget.curriculumSource}.`,
    });
  }
  if (prerequisiteBridge.length > 0) {
    explanations.push({
      decision: "prerequisite bridge added",
      reason: `${prerequisiteBridge.length} prerequisite(s) of the target skill lack mastery evidence — they are bridged inside this lesson, not substituted for the target`,
      evidenceSources: [
        { source: "lesson", detail: prerequisiteBridge.map((b) => b.skillId).join(", "), at: new Date().toISOString() },
      ],
      confidence: 0.75,
      learnerFacingSummary: "We'll warm up with something this builds on.",
      parentFacingSummary: `Before the main goal, the lesson revisits: ${prerequisiteBridge.map((b) => b.title).join("; ")} — the stepping stones for it.`,
      teacherFacingSummary: `Prerequisite bridge: ${prerequisiteBridge.map((b) => `${b.skillId} (${b.reason})`).join("; ")}.`,
    });
  }

  return {
    targets,
    skill,
    skillDecision,
    curriculumTarget,
    accessPlan,
    prerequisiteBridge,
    scaffoldRung,
    explanations,
    plannerVersion: PLANNER_VERSION,
  };
}

function difficultyBandOf(targets: Extract<GradeTargetResolution, { ok: true }>): string {
  return targets.deliveryLevel === targets.gradeTarget ? "on_grade" : "below_grade";
}

// ---------------------------------------------------------------------------
// Persistence — adaptation is data
// ---------------------------------------------------------------------------

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DbLike = any;

/** Confirmed durable-state proof for a persisted plan + decision (A7):
 *  ids exist iff the corresponding row committed. */
export interface PersistedPlanReceipt {
  planPersisted: true;
  /** NULL only when the plan had no decision to record (no adaptive walk). */
  decisionId: string | null;
}

export async function persistAdaptiveLessonPlan(
  db: DbLike,
  args: {
    plan: PlannedAdaptiveLesson;
    lessonSessionId: string;
    learnerId: string;
    tenantId: string;
    tutorSlug: string;
    subject: string;
    profileVersion?: number;
    /** AIVO-P1-11: the authoritative UUID revision id — NULL means "no
     * approved revision existed", visibly, unlike the integer's default. */
    profileRevisionId?: string | null;
    adaptationsApplied: string[];
    /** Brain revision pins (teach-gated identity) — NULL = truthfully unknown. */
    brainStateId?: string | null;
    brainVersion?: number | null;
    brainApprovalStatus?: string | null;
    accessPlanVersion?: string | null;
    observedStateVersion?: number | null;
  },
): Promise<PersistedPlanReceipt> {
  await db.insert(adaptiveLessonPlans).values({
    tenantId: args.tenantId,
    learnerId: args.learnerId,
    lessonSessionId: args.lessonSessionId,
    subjectId: args.subject,
    tutorKey: args.tutorSlug,
    profileVersion: args.profileVersion ?? 1,
    profileRevisionId: args.profileRevisionId ?? null,
    plannerVersion: args.plan.plannerVersion,
    targetStandard: args.plan.curriculumTarget ?? {
      subjectId: args.subject,
      targetGrade: args.plan.targets.gradeTarget,
      framework: "AIVO",
      standardCode: "authored",
      standardDescription: "authored template lesson",
      unit: args.subject,
      lessonObjective: "authored template lesson",
      prerequisiteSkills: [],
      targetSkillId: "authored",
      curriculumSource: "aivo_default",
    },
    accessPlan: args.plan.accessPlan,
    prerequisiteBridge: args.plan.prerequisiteBridge,
    scaffoldStart: args.plan.scaffoldRung,
    masteryEvidencePlan: args.plan.skill
      ? [{ skillId: args.plan.skill.skillId, standardCode: args.plan.curriculumTarget?.standardCode, kind: "isCheck_steps" }]
      : [],
    adaptationsApplied: args.adaptationsApplied,
  });
  if (args.plan.explanations.length > 0) {
    await db.insert(adaptiveExplainabilityEvents).values(
      args.plan.explanations.map((e) => ({
        tenantId: args.tenantId,
        learnerId: args.learnerId,
        lessonSessionId: args.lessonSessionId,
        decision: e.decision,
        reason: e.reason,
        evidenceSources: e.evidenceSources,
        confidence: e.confidence,
        learnerFacingSummary: e.learnerFacingSummary,
        parentFacingSummary: e.parentFacingSummary,
        teacherFacingSummary: e.teacherFacingSummary,
      })),
    );
  }

  // Workstream A7: the decision row — the complete candidate set, exclusion
  // tallies, reason codes, and pins behind this lesson's skill selection.
  // Persisted even when no skill was eligible: "nothing was eligible" is a
  // decision too, and its reasons must be answerable later.
  const decision = args.plan.skillDecision;
  const [decisionRow] = await db
    .insert(adaptiveNextActionDecisions)
    .values({
      tenantId: args.tenantId,
      learnerId: args.learnerId,
      lessonSessionId: args.lessonSessionId,
      subjectId: args.subject,
      tutorKey: args.tutorSlug,
      actionKind: "lesson",
      selectionMethod: "deterministic-scorer",
      sequencerVersion: decision.sequencerVersion,
      plannerVersion: args.plan.plannerVersion,
      selectedSkillId: decision.selected?.skillId ?? null,
      selectionReasonCodes: decision.selectionReasonCodes,
      candidates: decision.candidates,
      excludedCounts: decision.excludedCounts,
      totalConsidered: decision.totalConsidered,
      candidateDetailTruncated: decision.candidateDetailTruncated,
      usedNearestBandFallback: decision.usedNearestBandFallback,
      deliveryLevel: args.plan.targets.deliveryLevel,
      gradeTarget: args.plan.targets.gradeTarget,
      profileVersion: args.profileVersion ?? null,
      profileRevisionId: args.profileRevisionId ?? null,
      brainStateId: args.brainStateId ?? null,
      brainVersion: args.brainVersion ?? null,
      brainApprovalStatus: args.brainApprovalStatus ?? null,
      observedStateVersion: args.observedStateVersion ?? null,
      accessPlanVersion: args.accessPlanVersion ?? null,
    })
    .returning({ id: adaptiveNextActionDecisions.id });

  return { planPersisted: true, decisionId: decisionRow?.id ?? null };
}

/**
 * Honest mastery-evidence classification (spec §12): support level and
 * failure type are part of the verdict. A grade-4 skill is never credited
 * via a bridge skill; an access-signal failure is never labelled low
 * ability.
 */
export function classifyMasteryOutcome(args: {
  correct: number;
  attempted: number;
  supports: number;
  scaffoldRung: number;
  isBridgeSkill: boolean;
  accessibilityFallbackEvents: number;
}): MasteryEvidenceOutcome {
  if (args.attempted === 0) return "not_assessed";
  const ratio = args.correct / args.attempted;
  if (ratio >= 0.8 && args.supports === 0 && args.scaffoldRung <= 1) return "mastered_independent";
  if (ratio >= 0.8) return "mastered_with_support";
  if (ratio < 0.4 && args.accessibilityFallbackEvents > 0) return "access_barrier";
  if (ratio < 0.4 && args.isBridgeSkill) return "prerequisite_gap";
  return "emerging";
}

export async function persistMasteryEvidence(
  db: DbLike,
  args: {
    tenantId: string;
    learnerId: string;
    lessonSessionId: string;
    subject: string;
    targetGrade: string | null;
    standardCode: string | null;
    scaffoldRung: number;
    bridgeSkillIds: ReadonlySet<string>;
    accessibilityFallbackEvents: number;
    /** Per-skill outcomes; `hints` is the REAL per-skill hint total (Phase 3
     *  fix — this was hardcoded 0 before). */
    perSkill: ReadonlyMap<
      string,
      { correct: number; n: number; supports: number; hints?: number }
    >;
    /** Governed profile version that shaped this lesson (Phase 4). */
    profileVersion?: number | null;
    /** AIVO-P1-11: the authoritative UUID revision id (null = unknown). */
    profileRevisionId?: string | null;
    /** Observed-state checkpoint version in force at lesson time. */
    observedStateVersion?: number | null;
    /** Dominant client input mode for the session (captured, not inferred). */
    inputMode?: string | null;
    /** Mean client response latency across graded steps, when captured. */
    responseLatencyMs?: number | null;
    /** Producing surface: web_lesson_shell | mobile_lesson_shell. */
    sourceSurface?: string;
    modelVersion?: string;
  },
): Promise<void> {
  const rows = [...args.perSkill.entries()].map(([skillId, s]) => ({
    tenantId: args.tenantId,
    learnerId: args.learnerId,
    lessonSessionId: args.lessonSessionId,
    subjectKey: canonicalSubjectKey(args.subject) ?? args.subject,
    skillId,
    standardCode: args.bridgeSkillIds.has(skillId) ? null : args.standardCode,
    targetGrade: args.targetGrade,
    supportLevel: args.scaffoldRung,
    // Captured, never fabricated: modality stays null (nothing captures it
    // yet); inputMode is the client-witnessed value.
    inputMode: args.inputMode ?? null,
    attempted: s.n,
    correct: s.correct,
    hintsUsed: s.hints ?? 0,
    responseLatencyMs: args.responseLatencyMs ?? null,
    outcome: classifyMasteryOutcome({
      correct: s.correct,
      attempted: s.n,
      supports: s.supports,
      scaffoldRung: args.scaffoldRung,
      isBridgeSkill: args.bridgeSkillIds.has(skillId),
      accessibilityFallbackEvents: args.accessibilityFallbackEvents,
    }),
    confidence: Math.min(0.95, 0.4 + 0.1 * s.n),
    profileVersion: args.profileVersion ?? null,
    profileRevisionId: args.profileRevisionId ?? null,
    observedStateVersion: args.observedStateVersion ?? null,
    sourceSurface: args.sourceSurface ?? "lesson_shell",
    sourceService: "learning-svc",
    modelVersion: args.modelVersion ?? null,
  }));
  if (rows.length > 0) await db.insert(adaptiveMasteryEvidence).values(rows);
}

/** Close out the plan row at completion. */
export async function completeAdaptiveLessonPlan(
  db: DbLike,
  args: { lessonSessionId: string; scaffoldEnd: number },
): Promise<void> {
  const [row] = await db
    .select({ id: adaptiveLessonPlans.id })
    .from(adaptiveLessonPlans)
    .where(eq(adaptiveLessonPlans.lessonSessionId, args.lessonSessionId))
    .orderBy(desc(adaptiveLessonPlans.createdAt))
    .limit(1);
  if (!row) return;
  await db
    .update(adaptiveLessonPlans)
    .set({ scaffoldEnd: args.scaffoldEnd, completedAt: new Date() })
    .where(and(eq(adaptiveLessonPlans.id, row.id)));
}
