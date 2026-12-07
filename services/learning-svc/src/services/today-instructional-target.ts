/**
 * CC5 (audit S1): the instructional target the Lesson Shell planner would
 * teach a learner in one subject today, for the web Today composer.
 *
 * The Today composer used to order subjects by recency and mastery alone and
 * never asked the resolver, so a class objective could be current while
 * Today scheduled something else. This module answers with the same
 * resolution a plain lesson launch in `POST /api/learning/lesson-shell/prepare`
 * uses:
 *   - `resolveInstructionalTarget` with the plain-launch options (today's
 *     holiday-plan item found implicitly);
 *   - the planner run on the inputs prepare assembles for a plain lesson
 *     launch (stored alignment with placement deferral and any applied
 *     variation, governed profile inputs, durable skill evidence, recent
 *     skills, prerequisite evidence with the baseline, the foundation policy
 *     and the persisted prerequisite walk);
 *   - prepare's learner-copy rule for `classClaimAllowed` (an authoritative
 *     class source and `learnerMayNameClassGoal`).
 *
 * It is read-only: no placement marker, frontier or holiday-progress write.
 * Like `routes/adaptive.ts` (access plan), it mirrors prepare's input
 * assembly instead of moving it out of lesson-shell.ts. The parity test
 * (tests/cc5-instructional-target.test.ts) runs the real prepare beside this
 * module on the same fixture; if the assembly changes there, mirror it here.
 *
 * Two known differences from a prepare, both on the first lesson only: a
 * placement deferral prepare has not yet recorded (it asks assessment-svc
 * for bank coverage; this module only reads a recorded marker), and
 * prepare's per-request inputs (concept, intake objective, open topic,
 * assignment, holiday item id, supplemental), which a Today slot does not
 * carry.
 */
import { and, desc, eq } from "drizzle-orm";
import { brainStates, districtSettings, learnerProfiles, learners, lessonSessions } from "@aivo/db";
import { TUTOR_KEY_TO_SKU } from "@aivo/billing-entitlements";
import { getTutorShell } from "@aivo/lesson-shell";
import {
  canonicalizeSubject,
  tutorForSubject,
  type InstructionalTargetBinding,
  type InstructionalTargetResponse,
} from "@aivo/aivo-intelligence-contracts";
import { instructionalTargetResponseSchema } from "@aivo/aivo-intelligence-contracts/schema";
import { PROGRESSION_POLICY, type PrerequisiteEvidenceStatus } from "@aivo/pedagogy";
import { readStoredSupportProfile, supportProfileOrNull } from "./learner-support-profile.js";
import { canonicalSubjectKey } from "@aivo/scoring";
import {
  canonicalFocusSets,
  planAdaptiveLesson,
  prerequisiteEvidenceFromSkillState,
  type PlannedAdaptiveLesson,
} from "./adaptive-lesson-planner.js";
import { loadPriorWalk } from "./adaptive-teaching-prepare.js";
import {
  activeAppliedVariation,
  alignmentWithAppliedVariation,
  appliedVariationRecordedAt,
  completedLessonsSince,
} from "./applied-variations.js";
import { loadBaselinePrerequisiteEvidence } from "./baseline-skill-evidence.js";
import { medianSessionGain, resolveFoundationPolicy } from "./foundation-plan.js";
import { lookupGoverningProfile } from "./governing-profile-lookup.js";
import { governedPlanningInputs, readLearnerAccessibilityPrefs } from "./governed-planning-inputs.js";
import { learnerMayNameClassGoal } from "./holiday-target.js";
import { AUTHORITATIVE_CURRICULUM_SOURCES, resolveInstructionalTarget } from "./instructional-target.js";
import { effectiveLessonScriptModeForTenant } from "./lesson-script-mode.js";
import { placementFreeAlignment, readPlacementDeferralMarker } from "./placement-deferral.js";
import type { ScaffoldLevels } from "./scaffold-fading.js";
import { deriveSkillEvidenceState, masteredSkillIdsFrom } from "./skill-evidence-state.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DbLike = any;

interface Log {
  warn: (obj: unknown, msg: string) => void;
}

export type TodayInstructionalTargetResult =
  | { kind: "ok"; body: InstructionalTargetResponse }
  | { kind: "unknown_subject" }
  | { kind: "learner_not_found" }
  | { kind: "profile_temporarily_unavailable" }
  | { kind: "profile_authority_withdrawn"; reason: string };

type PlanInput = Parameters<typeof planAdaptiveLesson>[0];

interface ShellBlob {
  lesson?: { skillCode?: unknown };
  graphSkillIds?: unknown;
}

const ISO_DAY_RE = /^\d{4}-\d{2}-\d{2}/;

function isoDay(value: unknown): string | null {
  return typeof value === "string" && ISO_DAY_RE.test(value) ? value.slice(0, 10) : null;
}

function nonEmpty(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

/** The skills recent sessions taught: display skillCode and graph ids (BX01), as prepare reads them. */
function recentSkillsOf(rows: ReadonlyArray<{ sessionData: unknown }>): Set<string> {
  const out = new Set<string>();
  for (const row of rows.slice(0, 3)) {
    const shell = ((row.sessionData as { lessonShell?: ShellBlob } | null)?.lessonShell ?? null) as ShellBlob | null;
    const ids = [shell?.lesson?.skillCode, ...(Array.isArray(shell?.graphSkillIds) ? shell!.graphSkillIds : [])];
    for (const id of ids) if (typeof id === "string") out.add(id);
  }
  return out;
}

/** Subject → tutor and the Lesson Shell subject label prepare resolves with; null for an unknown subject. */
export function subjectRouting(raw: string): { subjectKey: string; tutorSlug: string; shellSubject: string } | null {
  const subjectKey = canonicalizeSubject(raw);
  if (!subjectKey) return null;
  const tutorSlug = tutorForSubject(subjectKey);
  const shell = getTutorShell(tutorSlug);
  if (!shell) return null;
  return { subjectKey, tutorSlug, shellSubject: shell.subject };
}

export async function computeTodayInstructionalTarget(
  db: DbLike,
  args: { tenantId: string; learnerId: string; subject: string; log: Log; now?: Date; correlationId?: string },
): Promise<TodayInstructionalTargetResult> {
  const routing = subjectRouting(args.subject);
  if (!routing) return { kind: "unknown_subject" };
  const { subjectKey, tutorSlug, shellSubject } = routing;
  const { tenantId, learnerId, log } = args;
  const now = args.now ?? new Date();

  const [learnerRow] = await db
    .select({ gradeLevel: learners.gradeLevel, curriculumAlignment: learners.curriculumAlignment })
    .from(learners)
    .where(and(eq(learners.id, learnerId), eq(learners.tenantId, tenantId)))
    .limit(1);
  if (!learnerRow) return { kind: "learner_not_found" };

  // The governing profile: prepare refuses to plan when it is unreadable or
  // its authority was withdrawn, so this answer does too.
  const profileLookup = await lookupGoverningProfile(db, { tenantId, learnerId });
  if (profileLookup.status === "temporarily_unavailable") return { kind: "profile_temporarily_unavailable" };
  if (profileLookup.status === "authority_withdrawn") {
    return { kind: "profile_authority_withdrawn", reason: String(profileLookup.reason) };
  }

  const bundle = await resolveInstructionalTarget({
    learnerId,
    subject: shellSubject,
    tenantId,
    db,
    ctx: { learnerId, correlationId: args.correlationId },
    // A Today slot launches a plain lesson: today's approved holiday-plan item wins, as in prepare.
    implicitHolidayItem: true,
  });

  // Rule F (prepare): an implicit holiday item is always a valid ACTIVE launch and pins the item's objective.
  const holidayLaunch = bundle.holidayLaunch?.ok ? bundle.holidayLaunch.launch : null;
  const canonical: PlanInput["canonicalCurriculumTarget"] = holidayLaunch
    ? {
        curriculumVersionId: holidayLaunch.versionId,
        unitId: holidayLaunch.unitId,
        unitTitle: bundle.canonicalForPlanner?.unitTitle ?? null,
        objectiveId: holidayLaunch.objectiveIds[0] ?? null,
        objectiveText: holidayLaunch.objectiveText,
        standardCodes: bundle.canonicalForPlanner?.unboundReason ? [] : (bundle.canonicalForPlanner?.standardCodes ?? []),
        framework: bundle.canonicalForPlanner?.framework ?? null,
        gradeTarget: bundle.canonicalForPlanner?.gradeTarget ?? learnerRow.gradeLevel ?? null,
        sourceType: bundle.canonicalForPlanner?.sourceType ?? "teacher_uploaded_plan",
        skillRefs: [],
      }
    : (bundle.canonicalForPlanner ?? null);

  let plan: PlannedAdaptiveLesson | null = null;
  if (canonical) {
    plan = await planLikePrepare(db, {
      tenantId,
      learnerId,
      tutorSlug,
      shellSubject,
      learnerRow,
      canonical,
      bundle,
      holiday: holidayLaunch !== null,
      profileLookup: profileLookup as Parameters<typeof governedPlanningInputs>[0]["lookup"],
      now,
      log,
    });
  }

  // Binding and the class claim, as prepare's learner wire states them.
  let binding: InstructionalTargetBinding = "none";
  let classClaimAllowed = false;
  if (canonical) {
    const verdict = plan?.objectiveBinding ?? null;
    binding = verdict ? verdict.state : "unbound";
    if (verdict) {
      const weeklyPlanProv =
        bundle.plannerTargetSource === "weekly_plan" && bundle.weeklyPlan ? { weeklyPlan: { id: bundle.weeklyPlan.id } } : {};
      const holidayProv = holidayLaunch ? { holiday: { planId: holidayLaunch.planId, itemId: holidayLaunch.itemId } } : {};
      const prov: Record<string, unknown> = {
        ...bundle.provenance.curriculumProvenance,
        ...holidayProv,
        ...weeklyPlanProv,
        objectiveBinding: verdict,
        ...(plan?.breakPreview ? { breakPreview: plan.breakPreview } : {}),
      };
      classClaimAllowed =
        verdict.classClaimAllowed &&
        AUTHORITATIVE_CURRICULUM_SOURCES.has(String(bundle.provenance.curriculumSource ?? "")) &&
        learnerMayNameClassGoal(prov, { holidayLaunch: holidayLaunch !== null });
    }
  }

  const steeringRefs = (canonical?.skillRefs ?? []).filter((r): r is string => typeof r === "string" && r.length > 0);
  const focus = canonicalFocusSets(canonical ?? null);
  const steers = Boolean(focus.focusSkillIds?.size || focus.focusStandardCodes?.size);
  const target = bundle.target;
  const source =
    nonEmpty(canonical?.sourceType) ?? (target.resolutionState === "unavailable" ? null : nonEmpty(target.curriculum.sourceType));
  const teacherReason = bundle.teacherTarget && !bundle.teacherTarget.steering ? bundle.teacherTarget.reason : null;
  const degradedReason =
    target.degradation?.code ?? teacherReason ?? (canonical && !plan ? "grade_unresolvable" : null);
  const pacingWeekStart =
    bundle.plannerTargetSource === "weekly_plan" && bundle.weeklyPlan
      ? isoDay(bundle.weeklyPlan.weekStart)
      : isoDay(target.pacing.weekStart);

  const body: InstructionalTargetResponse = {
    learnerId,
    subject: subjectKey,
    source,
    steers,
    objectiveId: nonEmpty(canonical?.objectiveId),
    objectiveText: nonEmpty(canonical?.objectiveText),
    unitId: nonEmpty(canonical?.unitId),
    unitTitle: nonEmpty(canonical?.unitTitle),
    skillIds: [...new Set(steeringRefs)],
    binding,
    classClaimAllowed,
    pacingWeekStart,
    degradedReason,
  };
  return { kind: "ok", body: instructionalTargetResponseSchema.parse(body) };
}

/** The planner run prepare makes for a plain lesson launch (lesson-shell.ts, mode "lesson"). */
async function planLikePrepare(
  db: DbLike,
  a: {
    tenantId: string;
    learnerId: string;
    tutorSlug: string;
    shellSubject: string;
    learnerRow: { gradeLevel: string | null; curriculumAlignment: unknown };
    canonical: NonNullable<PlanInput["canonicalCurriculumTarget"]>;
    bundle: Awaited<ReturnType<typeof resolveInstructionalTarget>>;
    holiday: boolean;
    profileLookup: Parameters<typeof governedPlanningInputs>[0]["lookup"];
    now: Date;
    log: Log;
  },
): Promise<PlannedAdaptiveLesson | null> {
  const { tenantId, learnerId, tutorSlug, shellSubject, learnerRow, now, log } = a;
  const subjectKey = canonicalSubjectKey(shellSubject) ?? shellSubject;

  const [brainRow] = await db
    .select({
      curriculumAlignment: brainStates.curriculumAlignment,
      functioningLevelProfile: brainStates.functioningLevelProfile,
      activeAccommodations: brainStates.activeAccommodations,
      scaffoldLevels: brainStates.scaffoldLevels,
    })
    .from(brainStates)
    .where(eq(brainStates.learnerId, learnerId))
    .orderBy(desc(brainStates.version))
    .limit(1);

  // Alignment: a recorded placement deferral plans placement-free; otherwise an approved variation applies.
  const storedAlignment = (brainRow?.curriculumAlignment ?? learnerRow.curriculumAlignment ?? {}) as Record<string, unknown>;
  const [profileRow] = await db
    .select({
      baselineCompletedAt: learnerProfiles.baselineCompletedAt,
      modalityFit: learnerProfiles.modalityFit,
      frustrationTolerance: learnerProfiles.frustrationTolerance,
    })
    .from(learnerProfiles)
    .where(eq(learnerProfiles.learnerId, learnerId));
  const marker = readPlacementDeferralMarker(learnerRow.curriculumAlignment);
  const enrolledGrade = typeof learnerRow.gradeLevel === "string" ? learnerRow.gradeLevel.trim() : "";
  const placementDeferral =
    marker && marker.status === "deferred" && !profileRow?.baselineCompletedAt && marker.enrolledGrade === enrolledGrade ? marker : null;
  const variationSubject = canonicalSubjectKey(shellSubject);
  const variationRecordedAt = appliedVariationRecordedAt(learnerRow.curriculumAlignment, variationSubject);
  const appliedVariation = placementDeferral
    ? null
    : activeAppliedVariation(
        learnerRow.curriculumAlignment,
        variationSubject,
        now,
        variationRecordedAt ? await completedLessonsSince(db, learnerId, shellSubject, variationRecordedAt) : null,
      );
  const alignment = placementDeferral
    ? placementFreeAlignment(storedAlignment, placementDeferral)
    : alignmentWithAppliedVariation(storedAlignment, appliedVariation);

  const brainAccommodations = Array.isArray(brainRow?.activeAccommodations)
    ? (brainRow.activeAccommodations as unknown[]).filter((x): x is string => typeof x === "string")
    : [];
  const governed = governedPlanningInputs({
    lookup: a.profileLookup,
    tutorSlug,
    brainAccommodations,
    prefs: await readLearnerAccessibilityPrefs(db, learnerId, log),
  });

  const tutorSku = TUTOR_KEY_TO_SKU[tutorSlug as keyof typeof TUTOR_KEY_TO_SKU];
  const recent = tutorSku
    ? await db
        .select({ sessionData: lessonSessions.sessionData, masteryAfter: lessonSessions.masteryAfter, completedAt: lessonSessions.completedAt })
        .from(lessonSessions)
        .where(and(eq(lessonSessions.learnerId, learnerId), eq(lessonSessions.tutorSku, tutorSku), eq(lessonSessions.status, "COMPLETED")))
        .orderBy(desc(lessonSessions.completedAt))
        .limit(50)
    : [];
  const skillEvidence = deriveSkillEvidenceState(recent as Array<{ masteryAfter: unknown; completedAt: Date | string | null }>, { now });
  const masteredSkillIds = masteredSkillIdsFrom(skillEvidence);
  const recentSkillIds = recentSkillsOf(recent as Array<{ sessionData: unknown }>);

  const [districtRow] = await db
    .select({ featureOverrides: districtSettings.featureOverrides })
    .from(districtSettings)
    .where(eq(districtSettings.tenantId, tenantId))
    .limit(1);
  const foundationPolicy = resolveFoundationPolicy(districtRow?.featureOverrides ?? null);

  // Prerequisite evidence: session evidence first, then the baseline where sessions say nothing.
  const prerequisiteEvidence = new Map<string, PrerequisiteEvidenceStatus>();
  for (const [id, st] of skillEvidence) prerequisiteEvidence.set(id, prerequisiteEvidenceFromSkillState(st.status));
  try {
    const fromBaseline = await loadBaselinePrerequisiteEvidence(db, { learnerId, subject: subjectKey });
    for (const [id, st] of fromBaseline) {
      if (!prerequisiteEvidence.has(id) || prerequisiteEvidence.get(id) === "unknown") prerequisiteEvidence.set(id, st);
    }
  } catch (err) {
    log.warn({ event: "instructional_target.baseline_skill_evidence_read_failed", err }, "baseline skill evidence unreadable; those skills stay unknown");
  }
  const gapSkillIds = new Set([...prerequisiteEvidence].filter(([, st]) => st === "gap").map(([id]) => id));

  const functioning = (brainRow?.functioningLevelProfile as { level?: unknown } | null)?.level;
  // CC5 (D1): the support profile decides choice and reading load; the
  // legacy level is read only without one.
  const [profileSource] = await db
    .select({ supportProfile: learners.supportProfile })
    .from(learners)
    .where(eq(learners.id, learnerId))
    .limit(1);
  const storedSupportProfile = readStoredSupportProfile(profileSource?.supportProfile, learnerId);
  if (storedSupportProfile.state === "invalid") {
    log.warn({ event: "instructional_target.support_profile_invalid", reason: storedSupportProfile.reason }, "learners.support_profile does not validate; planning without it");
  }
  const planInput: PlanInput = {
    learnerId,
    tenantId,
    tutorSlug,
    scriptMode: effectiveLessonScriptModeForTenant(tenantId),
    subject: shellSubject,
    alignment,
    canonicalCurriculumTarget: a.canonical,
    previewWindow: a.holiday ? null : a.bundle.previewWindow,
    stateOrder: a.holiday ? null : a.bundle.stateOrder,
    scopeSkillStrand: appliedVariation?.kind === "narrower_scope" ? appliedVariation.skillStrand : null,
    schoolingMode: (a.bundle.provenance.schoolingMode as PlanInput["schoolingMode"]) ?? undefined,
    learnerGradeLevel: learnerRow.gradeLevel ?? null,
    functioningLevel: typeof functioning === "string" ? functioning : "STANDARD",
    supportProfile: supportProfileOrNull(storedSupportProfile),
    scaffoldLevels: (brainRow?.scaffoldLevels ?? null) as ScaffoldLevels | null,
    ...governed.plannerInputs,
    baseline: profileRow
      ? {
          modalityOrder: Array.isArray(profileRow.modalityFit)
            ? (profileRow.modalityFit as Array<{ modality?: string }>).map((m) => m?.modality).filter((m): m is string => typeof m === "string")
            : undefined,
          frustrationTolerance: (profileRow.frustrationTolerance as "low" | "moderate" | "high" | null) ?? undefined,
        }
      : null,
    masteredSkillIds,
    recentSkillIds,
    prerequisiteEvidence,
    gapSkillIds,
    conceptTarget: null,
    intakeObjectiveSkillId: null,
    foundation: {
      evidenceBySkill: skillEvidence,
      medianGainPerSession: medianSessionGain(recent as Array<{ masteryAfter: unknown; completedAt: unknown }>),
      policy: foundationPolicy,
      masteryThreshold: PROGRESSION_POLICY.masteryScoreThreshold,
    },
  };
  let plan = planAdaptiveLesson(planInput);
  // Continue the persisted walk (spent probe and session budgets), read only.
  if (plan?.skill) {
    try {
      const prior = await loadPriorWalk(db, { tenantId, learnerId, subjectKey, targetSkillId: plan.skill.skillId });
      if (prior.prior) plan = planAdaptiveLesson({ ...planInput, priorWalk: prior.prior }) ?? plan;
    } catch (err) {
      log.warn({ event: "instructional_target.prior_frontier_read_failed", err }, "persisted prerequisite frontier unreadable; planned without it");
    }
  }
  return plan;
}
