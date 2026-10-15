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
  type AccessProfile,
  type AdaptationExplanation,
  type CanonicalCurriculumTargetLike,
  type CognitiveLearningProfile,
  type CurriculumTarget,
  type MasteryEvidenceOutcome,
} from "@aivo/pedagogy";
import { canonicalSubjectKey } from "@aivo/scoring";
import {
  LESSON_INSTRUCTION_CONTRACT_VERSION, instructionContractIssues, lessonInstructionDigest,
  type LessonInstructionContract, type LessonInstructionScope, type InstructionContractUnresolved,
} from "@aivo/aivo-intelligence-contracts";
import {
  decideNextSkill,
  graphsForSubject,
  type NextSkillChoice,
  type SkillSequencerDecision,
} from "./skill-sequencer.js";
import { resolveGradeTargets, type GradeTargetResolution } from "./grade-target.js";
import { scaffoldLevelFor, type ScaffoldLevels } from "./scaffold-fading.js";

export const PLANNER_VERSION = "adaptive-planner/2";

export interface PrerequisiteBridgeEntry {
  skillId: string;
  title: string;
  reason: string;
}

export interface PlanAdaptiveLessonInput {
  instructionScope?: LessonInstructionScope | null;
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
  /**
   * Governed access/cognitive evidence from the approved
   * learner_adaptive_profiles revision. Absent = no approved revision on
   * file: the resolver then derives reading demand from the delivery level
   * alone — the readingAccessLevel written by assessment is honoured ONLY
   * when its revision is actually passed in.
   */
  accessProfile?: Partial<AccessProfile> | null;
  cognitiveProfile?: Partial<CognitiveLearningProfile> | null;
  /** The exact approved revision the profiles above came from (pinned as
   * INPUT, not re-read after the fact). Null = truthfully none. */
  profileRevision?: { id: string; profileVersion: number } | null;
  /** Baseline learning-profile evidence, when on file. */
  baseline?: {
    readingDifficulty?: boolean;
    modalityOrder?: readonly string[];
    frustrationTolerance?: "low" | "moderate" | "high";
  } | null;
  masteredSkillIds: ReadonlySet<string>;
  recentSkillIds: ReadonlySet<string>;
  revisitSkillIds?: ReadonlySet<string>;
  schoolingMode?: "in_school" | "homeschool" | "hybrid" | "not_in_school";
  teacherPlan?: { title?: string; topics?: readonly string[]; standards?: readonly string[] } | null;
  /**
   * The canonical published instructional target from the live resolver
   * (syllabus-sync WS3). When supplied it is PRESERVED: the objective/unit/
   * standard/grade come from here; the skill walk sequences WITHIN it
   * (focus sets below) and supplies the mapping + prerequisite bridge only.
   */
  canonicalCurriculumTarget?: CanonicalCurriculumTargetLike | null;
}

export interface PlannedAdaptiveLesson {
  instructionContract: LessonInstructionContract | null;
  unresolved: InstructionContractUnresolved | null;
  targets: Extract<GradeTargetResolution, { ok: true }>;
  skill: NextSkillChoice | null;
  /** Workstream A7: the complete decision record behind `skill`. */
  skillDecision: SkillSequencerDecision;
  curriculumTarget: CurriculumTarget | null;
  accessPlan: AccessPlan;
  prerequisiteBridge: PrerequisiteBridgeEntry[];
  scaffoldRung: number;
  explanations: AdaptationExplanation[];
  /** The approved profile revision this plan was built FROM (input pin). */
  profileRevision: { id: string; profileVersion: number } | null;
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

  const canonical = input.canonicalCurriculumTarget ?? null;
  const instructionGrade = input.instructionScope?.curriculum.path === "authorized_modified"
    ? canonical?.gradeTarget ?? targets.gradeTarget : targets.gradeTarget;
  const skillDecision = decideNextSkill({
    targetOnly: true,
    subject: input.subject,
    deliveryLevel: targets.deliveryLevel,
    gradeTarget: instructionGrade,
    masteredSkillIds: input.masteredSkillIds,
    recentSkillIds: input.recentSkillIds,
    revisitSkillIds: input.revisitSkillIds,
    // Canonical-target focus: sequence WITHIN the published objective's
    // skill refs / validated standards instead of the generic next skill.
    focusSkillIds: canonical?.skillRefs?.length ? new Set(canonical.skillRefs) : undefined,
    focusStandardCodes: canonical?.standardCodes?.length
      ? new Set(canonical.standardCodes)
      : undefined,
  });
  const skill = skillDecision.selected;

  let curriculumTarget: CurriculumTarget | null = null;
  try {
    const targetNode = skill ?? (canonical?.objectiveId && canonical.objectiveText ? {
      skillId: canonical.skillRefs?.[0] ?? `objective:${canonical.objectiveId}`,
      title: canonical.objectiveText, description: canonical.objectiveText,
      gradeBand: canonical.gradeTarget ?? targets.gradeTarget, prerequisites: [],
      frameworkRefs: [], graphTitle: canonical.unitTitle ?? input.subject,
      graphFramework: canonical.framework ?? "",
    } : null);
    curriculumTarget = targetNode ? resolveCurriculumTarget({
        subjectId: input.subject,
        enrolledGrade: targets.gradeTarget,
        schoolingMode: input.schoolingMode,
        skill: {
          id: targetNode.skillId,
          title: targetNode.title,
          description: targetNode.description,
          gradeBand: targetNode.gradeBand,
          prerequisites: targetNode.prerequisites,
          frameworkRefs: targetNode.frameworkRefs,
        },
        graphTitle: targetNode.graphTitle,
        graphFramework: targetNode.graphFramework,
        teacherPlan: input.teacherPlan,
        canonicalTarget: canonical,
        authorizedModifiedTarget: input.instructionScope?.curriculum.path === "authorized_modified" && input.instructionScope.curriculum.authorization
          ? { grade: canonical?.gradeTarget ?? targets.gradeTarget, authorizedBy: input.instructionScope.curriculum.authorization.kind } : null,
      })
    : null;
  } catch {
    curriculumTarget = null;
  }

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
    accessProfile: input.accessProfile ?? null,
    cognitiveProfile: input.cognitiveProfile ?? null,
    functioningLevel: input.functioningLevel,
    activeAccommodations: input.activeAccommodations,
    baseline: input.baseline,
    scaffoldRung,
  });

  // Reading-demand adaptation, in plain language (spec §17): the enrolled-
  // grade goal is kept while the reading load adapts — emitted only when the
  // two actually differ, so an on-grade reader sees no adaptation claimed.
  if (accessPlan.readingDemand !== targets.gradeTarget) {
    const readingLabel = accessPlan.readingDemand.includes("-")
      ? `Grades ${accessPlan.readingDemand}`
      : `Grade ${accessPlan.readingDemand}`;
    explanations.push({
      decision: "reading_demand_variant",
      reason: `content for the grade-${targets.gradeTarget} objective is served at a ${readingLabel} reading demand (delivery band ${targets.deliveryLevel}${input.accessProfile?.readingAccessLevel ? `, reading access ${input.accessProfile.readingAccessLevel}` : ""})`,
      evidenceSources: [
        {
          source: "baseline",
          detail: `readingDemand=${accessPlan.readingDemand}, targetGrade=${targets.gradeTarget}`,
          at: new Date().toISOString(),
        },
      ],
      confidence: 0.85,
      learnerFacingSummary: "The words are comfortable on purpose — the thinking is the real challenge.",
      parentFacingSummary: `Target: Grade ${targets.gradeTarget} standards. Independent reading access: ${readingLabel}. AIVO kept the Grade ${targets.gradeTarget} learning goal and adjusted language, chunking, examples, and supports.`,
      teacherFacingSummary: `Reading demand ${accessPlan.readingDemand} against target grade ${targets.gradeTarget}; objective unchanged, presentation adapted.`,
    });
  }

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

  const scope = input.instructionScope;
  let instructionContract: LessonInstructionContract | null = null;
  const contractReasons: string[] = [];
  if (!canonical) contractReasons.push("canonical_objective_missing");
  if (!curriculumTarget) contractReasons.push("validated_target_missing");
  if (!scope) contractReasons.push("instruction_scope_missing");
  if (scope && (scope.profileRevision.id !== input.profileRevision?.id || scope.profileRevision.version !== input.profileRevision?.profileVersion)) contractReasons.push("profile_revision_mismatch");
  if (scope && canonical && (scope.curriculum.objectiveId !== canonical.objectiveId || scope.curriculum.versionId !== canonical.curriculumVersionId || scope.curriculum.unitId !== canonical.unitId)) contractReasons.push("curriculum_scope_mismatch");
  if (scope && curriculumTarget && contractReasons.length === 0) {
    const body: Omit<LessonInstructionContract, "digest"> = {
      contractVersion: LESSON_INSTRUCTION_CONTRACT_VERSION,
      tenantId: input.tenantId, learnerId: input.learnerId, tutorSlug: input.tutorSlug, subject: input.subject, scope,
      target: { grade: curriculumTarget.targetGrade, skillId: curriculumTarget.targetSkillId, objective: curriculumTarget.lessonObjective, standardCode: curriculumTarget.standardCode },
      access: { readingDemand: accessPlan.readingDemand, languageComplexity: accessPlan.languageComplexity,
        responseModes: [accessPlan.responseMode], accommodations: [...input.activeAccommodations],
        essentialConstraints: { ...accessPlan, ...input.accessProfile } },
      scaffold: { policy: "temporary-scaffold/1", rung: scaffoldRung, temporarySupportsOnly: true },
      objectives: [...prerequisiteBridge.map(b => ({ role: "bridge" as const, skillId: b.skillId, objective: b.title, targetCredit: false })),
        { role: "target", skillId: curriculumTarget.targetSkillId, objective: curriculumTarget.lessonObjective, targetCredit: true }],
      independentChecks: [{ objectiveId: scope.curriculum.objectiveId, skillId: curriculumTarget.targetSkillId, required: true, supportsAllowed: false }],
      measurement: { policy: "independent-target-check/1", separateSupportedEvidence: true, bridgeEarnsTargetCredit: false },
      retention: { policy: "retention-evidence-required/1", state: "not_scheduled", dueAt: null },
      provenance: { plannerVersion: PLANNER_VERSION, reasonCodes: skillDecision.selectionReasonCodes, evidenceIds: scope.domain.evidenceIds },
    };
    const candidate = { ...body, digest: lessonInstructionDigest(body) };
    contractReasons.push(...instructionContractIssues(candidate));
    if (!contractReasons.length) instructionContract = candidate;
  }
  return {
    instructionContract,
    unresolved: instructionContract ? null : { code: "instruction_contract_unresolved", reasons: contractReasons,
      remediation: "Resolve a complete published on-grade curriculum objective, approved profile revision and effective consent; prerequisite work cannot replace the target." },
    targets,
    skill,
    skillDecision,
    curriculumTarget,
    accessPlan,
    prerequisiteBridge,
    scaffoldRung,
    explanations,
    profileRevision: input.profileRevision ?? null,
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
    /**
     * Content provenance (migration 0232). Nullable = honestly unknown —
     * a failed readability measurement persists null, never a guess.
     * readingDemand itself always comes from the plan's access plan.
     */
    contentSource?: string | null;
    contentVersion?: string | null;
    contentLocale?: string | null;
    actualReadability?: number | null;
    readabilityBand?: string | null;
  },
): Promise<PersistedPlanReceipt> {
  if (!args.plan.curriculumTarget || !args.plan.instructionContract || instructionContractIssues(args.plan.instructionContract).length) {
    throw new Error("instruction_contract_unresolved: cannot persist an unbound plan");
  }
  await db.insert(adaptiveLessonPlans).values({
    tenantId: args.tenantId,
    learnerId: args.learnerId,
    lessonSessionId: args.lessonSessionId,
    subjectId: args.subject,
    tutorKey: args.tutorSlug,
    profileVersion: args.profileVersion ?? 1,
    profileRevisionId: args.profileRevisionId ?? null,
    plannerVersion: args.plan.plannerVersion,
    targetStandard: { ...args.plan.curriculumTarget, instructionContractDigest: args.plan.instructionContract.digest },
    accessPlan: args.plan.accessPlan,
    prerequisiteBridge: args.plan.prerequisiteBridge,
    scaffoldStart: args.plan.scaffoldRung,
    masteryEvidencePlan: args.plan.instructionContract.independentChecks.map(check => ({ ...check,
      standardCode: args.plan.curriculumTarget?.standardCode, kind: "independent_target_check",
      instructionContractDigest: args.plan.instructionContract!.digest })),
    adaptationsApplied: args.adaptationsApplied,
    // Content provenance (migration 0232): the reading demand the plan
    // resolved plus the measured/served facts the caller could establish.
    readingDemand: args.plan.accessPlan.readingDemand ?? null,
    actualReadability: args.actualReadability ?? null,
    readabilityBand: args.readabilityBand ?? null,
    contentSource: args.contentSource ?? null,
    contentVersion: args.contentVersion ?? null,
    contentLocale: args.contentLocale ?? null,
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
      gradeTarget: args.plan.curriculumTarget?.targetGrade ?? args.plan.targets.gradeTarget,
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
  // Per-session summaries are not mastery qualification. Current response
  // evidence + reviewed policy govern promotion (current-skill-evidence/1).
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
