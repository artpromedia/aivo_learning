import { and, eq, inArray } from "drizzle-orm";
import { adaptiveEventOutbox, learnerRecognitionGrants, lessonSessionSummaries, xpEvents } from "@aivo/db";
import type { Database } from "@aivo/db";
import { splitIndependentEvidence, type StepOutcome } from "@aivo/lesson-shell";
import { PROGRESSION_POLICY } from "@aivo/pedagogy";
import {
  CompletionReceiptSchema,
  CompletionReceiptV2Schema,
  LearnerRecognitionProjectionSchema,
  LearnerRecognitionProjectionV2Schema,
  RecognitionGrantSchema,
  deriveCompletionId,
  type AccommodationTreatment,
  type CompletionReceipt as LearnerCompletionReceipt,
  type GovernedEvidenceOutcome,
  type LearnerRecognitionProjection,
  type LearnerRecognitionProjectionV2,
} from "@aivo/tutor-surface-protocol";
import { taskObservationFields } from "./task-support/runtime.js";

type Session = {
  id: string;
  tenantId: string;
  learnerId: string;
  status: string;
  completedAt: Date | null;
  sessionData: unknown;
};

export interface GovernedCompletionContext {
  evidenceOutcome?: GovernedEvidenceOutcome;
  masteryCriterionMet?: boolean;
  objectiveId?: string | null;
  graphSkillId?: string | null;
  targetSkillIds?: string[];
  accommodationTreatment?: AccommodationTreatment;
  contentVersion?: string | null;
  policyVersion?: string | null;
  taskOccurrenceId?: string | null;
  practiceOnly?: boolean;
  scoringMode?: "graded" | "gentle" | "unscored_reflective" | null;
  servedRole?: string | null;
  targetStatus?: string | null;
  targetStandardTaught?: boolean;
  totalTargetScoredSteps?: number;
  targetIndependentAttempted?: number;
  hasQualifyingCheck?: boolean;
  targetMasteryOutcome?: string | null;
  targetHints?: number;
  targetSupports?: number;
  scaffoldRung?: number;
  alreadyMasteredBeforeSession?: boolean;
}

type Summary = {
  masteryDerived?: boolean;
  masteryFrom?: number;
  masteryTo?: number;
  governedCompletion?: GovernedCompletionContext;
};

export interface DerivedCompletionEvidence {
  evidenceOutcome: GovernedEvidenceOutcome;
  masteryStatus: LearnerCompletionReceipt["masteryStatus"];
  masteryCriterionMet: boolean;
  objectiveId: string | null;
  graphSkillId: string | null;
  targetSkillIds: string[];
  accommodationTreatment: AccommodationTreatment;
  contentVersion: string | null;
  policyVersion: string;
  taskOccurrenceId: string | null;
}

function v1StatusForOutcome(outcome: GovernedEvidenceOutcome): LearnerCompletionReceipt["masteryStatus"] {
  if (outcome === "mastered") return "mastered";
  if (outcome === "pending_evidence") return "pending";
  return "practice-completed";
}

/**
 * G3: Governed objective-level completion evidence classifier.
 * Replaces the legacy `masteryTo > masteryFrom` shortcut so sub-criterion
 * gains (e.g. 20 -> 21), already-attained skills (`retained_learning`),
 * bridge work (`prerequisite_built`), assisted/construct-altered practice
 * (`supported_practice`), access barriers, and unscored reflections never
 * claim newly attained mastery or unlock knowledge cards.
 */
export function deriveCompletionEvidenceOutcome(
  summary: Summary,
  outcomes: readonly StepOutcome[],
  overrideContext?: GovernedCompletionContext,
): DerivedCompletionEvidence {
  const ctx = overrideContext ?? summary.governedCompletion;
  const policyVersion = ctx?.policyVersion ?? PROGRESSION_POLICY.version;
  const objectiveId = ctx?.objectiveId ?? null;
  const targetSkillIds = ctx?.targetSkillIds ?? [];
  const graphSkillId = ctx?.graphSkillId ?? targetSkillIds[0] ?? null;
  const accommodationTreatment: AccommodationTreatment = ctx?.accommodationTreatment ?? "none";
  const contentVersion = ctx?.contentVersion ?? null;
  const taskOccurrenceId = ctx?.taskOccurrenceId ?? null;

  const pack = (
    evidenceOutcome: GovernedEvidenceOutcome,
    masteryCriterionMet = false,
  ): DerivedCompletionEvidence => ({
    evidenceOutcome,
    masteryStatus: v1StatusForOutcome(evidenceOutcome),
    masteryCriterionMet,
    objectiveId,
    graphSkillId,
    targetSkillIds,
    accommodationTreatment,
    contentVersion,
    policyVersion,
    taskOccurrenceId,
  });

  if (summary.masteryDerived === false) {
    return pack("participation_only", false);
  }
  if (ctx?.evidenceOutcome) {
    return pack(
      ctx.evidenceOutcome,
      ctx.masteryCriterionMet ?? (ctx.evidenceOutcome === "mastered" || ctx.evidenceOutcome === "retained_learning"),
    );
  }
  if (ctx?.practiceOnly || ctx?.scoringMode === "unscored_reflective") {
    return pack("participation_only", false);
  }
  if (accommodationTreatment === "construct_altering") {
    return pack("supported_practice", false);
  }
  if (ctx?.servedRole === "bridge" || ctx?.targetStatus === "bridge_only") {
    return pack("prerequisite_built", false);
  }
  if (ctx?.servedRole === "unbound" || ctx?.servedRole === "open_topic") {
    return pack("participation_only", false);
  }
  if (
    ctx?.targetMasteryOutcome === "access_barrier" ||
    outcomes.some((o) => (o as { validity?: string }).validity === "access_barrier")
  ) {
    return pack("access_barrier", false);
  }

  const split = splitIndependentEvidence(outcomes);
  if (split.graded.length === 0) {
    return pack("participation_only", false);
  }
  if (split.independent.length === 0) {
    return pack("supported_practice", false);
  }
  if (typeof summary.masteryTo !== "number") {
    return pack("pending_evidence", false);
  }

  if (ctx && typeof ctx.totalTargetScoredSteps === "number") {
    if (ctx.totalTargetScoredSteps <= 0) {
      return pack("participation_only", false);
    }
    const targetAttempted = ctx.targetIndependentAttempted ?? 0;
    const fullCheckCompleted = targetAttempted >= ctx.totalTargetScoredSteps;
    const qualifyingCheck =
      ctx.hasQualifyingCheck === true ||
      (ctx.hasQualifyingCheck === undefined && summary.masteryTo >= PROGRESSION_POLICY.masteryScoreThreshold);
    if (
      fullCheckCompleted &&
      qualifyingCheck &&
      ctx.targetMasteryOutcome === "mastered_independent" &&
      ctx.targetStandardTaught !== false
    ) {
      if (ctx.alreadyMasteredBeforeSession === true) {
        return pack("retained_learning", true);
      }
      return pack("mastered", true);
    }
    if (
      ctx.targetMasteryOutcome === "mastered_with_support" ||
      (ctx.targetHints ?? 0) > 0 ||
      (ctx.targetSupports ?? 0) > 0 ||
      (ctx.scaffoldRung ?? 1) > 1
    ) {
      return pack("supported_practice", false);
    }
    if (ctx.targetMasteryOutcome === "prerequisite_gap") {
      return pack("prerequisite_built", false);
    }
    return pack("progress", false);
  }

  const unaidedCorrect = split.independent.filter(
    (o) => o.result === "correct" && (o.hintsUsed ?? 0) === 0 && !taskObservationFields(o).supported,
  ).length;
  const hasSupportOrHint = split.independent.some(
    (o) => o.result === "support" || (o.hintsUsed ?? 0) > 0 || Boolean(taskObservationFields(o).supported),
  );
  const ratio = unaidedCorrect / split.independent.length;
  const threshold = PROGRESSION_POLICY.masteryScoreThreshold;

  if (
    summary.masteryTo >= threshold &&
    ratio >= PROGRESSION_POLICY.fadeMinCorrectRatio &&
    !hasSupportOrHint
  ) {
    if (typeof summary.masteryFrom === "number" && summary.masteryFrom >= threshold) {
      return pack("retained_learning", true);
    }
    if (typeof summary.masteryFrom === "number" && summary.masteryTo > summary.masteryFrom) {
      return pack("mastered", true);
    }
  }
  if (hasSupportOrHint) {
    return pack("supported_practice", false);
  }
  return pack("progress", false);
}

export function learnerMasteryStatus(
  summary: Summary,
  outcomes: readonly StepOutcome[],
  overrideContext?: GovernedCompletionContext,
): LearnerCompletionReceipt["masteryStatus"] {
  return deriveCompletionEvidenceOutcome(summary, outcomes, overrideContext).masteryStatus;
}

async function resolveCompletionGrant(
  db: Pick<Database, "select">,
  session: Session,
  completionId: string,
  summary: Summary,
  echoGrant?: unknown,
): Promise<LearnerRecognitionProjection["grant"]> {
  if (summary.masteryDerived === false) return "ineligible";
  const echo = RecognitionGrantSchema.safeParse(echoGrant);
  if (echo.success && echo.data.completionId === completionId) return echo.data;
  const [persisted] = await db
    .select({ grant: learnerRecognitionGrants, xpAwarded: xpEvents.xpAmount })
    .from(learnerRecognitionGrants)
    .leftJoin(xpEvents, eq(learnerRecognitionGrants.xpEventId, xpEvents.id))
    .where(
      and(
        eq(learnerRecognitionGrants.tenantId, session.tenantId),
        eq(learnerRecognitionGrants.learnerId, session.learnerId),
        eq(learnerRecognitionGrants.completionId, completionId),
        eq(learnerRecognitionGrants.sessionId, session.id),
      ),
    )
    .limit(1);
  if (persisted) {
    if (persisted.grant.retractedAt !== null) return "ineligible";
    return {
      completionId: persisted.grant.completionId,
      grantedAt: persisted.grant.grantedAt.toISOString(),
      effortStars: persisted.grant.effortStars,
      ...(persisted.xpAwarded === null ? {} : { xpAwarded: persisted.xpAwarded }),
      earnedCardIds: persisted.grant.earnedCardIds,
      avatarUnlockIds: persisted.grant.avatarUnlockIds,
    };
  }
  const [legacyXp] = await db
    .select({ id: xpEvents.id })
    .from(xpEvents)
    .where(
      and(
        eq(xpEvents.tenantId, session.tenantId),
        eq(xpEvents.learnerId, session.learnerId),
        eq(xpEvents.sourceSessionId, session.id),
        inArray(xpEvents.eventType, ["lesson_completed", "homework_completed"]),
      ),
    )
    .limit(1);
  const [event] = await db
    .select({ payload: adaptiveEventOutbox.payload })
    .from(adaptiveEventOutbox)
    .where(
      and(
        eq(adaptiveEventOutbox.tenantId, session.tenantId),
        eq(adaptiveEventOutbox.learnerId, session.learnerId),
        eq(adaptiveEventOutbox.idempotencyKey, `lesson-completed:${session.id}`),
        eq(adaptiveEventOutbox.audience, "engagement-svc"),
      ),
    )
    .limit(1);
  const payload = event?.payload as { completionId?: string } | undefined;
  return legacyXp || payload?.completionId !== completionId ? "ineligible" : "pending";
}

export async function projectLearnerCompletion(
  db: Pick<Database, "select">,
  session: Session,
  echoGrant?: unknown,
): Promise<LearnerRecognitionProjection | null> {
  const data = session.sessionData as { lessonShell?: { state?: { outcomes?: StepOutcome[] } } } | null;
  if (session.status !== "COMPLETED" || !session.completedAt || !data?.lessonShell) return null;
  const [stored] = await db
    .select({ summary: lessonSessionSummaries.summary })
    .from(lessonSessionSummaries)
    .where(eq(lessonSessionSummaries.lessonSessionId, session.id))
    .limit(1);
  const summary = (stored?.summary ?? {}) as Summary;
  const derived = deriveCompletionEvidenceOutcome(summary, data.lessonShell.state?.outcomes ?? []);
  const completionId = deriveCompletionId(session.tenantId, session.learnerId, session.id);
  const receipt = CompletionReceiptSchema.parse({
    completionId,
    sessionId: session.id,
    completedAt: session.completedAt.toISOString(),
    masteryStatus: derived.masteryStatus,
  });
  const grant = await resolveCompletionGrant(db, session, completionId, summary, echoGrant);
  return LearnerRecognitionProjectionSchema.parse({ receipt, grant });
}

export async function projectLearnerCompletionV2(
  db: Pick<Database, "select">,
  session: Session,
  echoGrant?: unknown,
): Promise<LearnerRecognitionProjectionV2 | null> {
  const data = session.sessionData as {
    lessonShell?: {
      taskOccurrenceId?: string | null;
      entry?: { taskOccurrenceId?: string | null };
      lesson?: { skillCode?: string | null };
      state?: { outcomes?: StepOutcome[] };
    };
  } | null;
  if (session.status !== "COMPLETED" || !session.completedAt || !data?.lessonShell) return null;
  const [stored] = await db
    .select({ summary: lessonSessionSummaries.summary })
    .from(lessonSessionSummaries)
    .where(eq(lessonSessionSummaries.lessonSessionId, session.id))
    .limit(1);
  const summary = (stored?.summary ?? {}) as Summary;
  const derived = deriveCompletionEvidenceOutcome(summary, data.lessonShell.state?.outcomes ?? []);
  const completionId = deriveCompletionId(session.tenantId, session.learnerId, session.id);
  const taskOccurrenceId =
    derived.taskOccurrenceId ??
    data.lessonShell.taskOccurrenceId ??
    data.lessonShell.entry?.taskOccurrenceId ??
    null;
  const fallbackSkill = data.lessonShell.lesson?.skillCode || null;
  const receipt = CompletionReceiptV2Schema.parse({
    schemaVersion: 2,
    completionId,
    sessionId: session.id,
    taskOccurrenceId,
    completedAt: session.completedAt.toISOString(),
    masteryStatus: derived.masteryStatus,
    evidenceOutcome: derived.evidenceOutcome,
    objectiveId: derived.objectiveId ?? fallbackSkill,
    graphSkillId: derived.graphSkillId ?? fallbackSkill,
    accommodationTreatment: derived.accommodationTreatment,
    policyVersion: derived.policyVersion,
    sourceVersion: derived.contentVersion ?? "authored-v1",
    effortEligible: summary.masteryDerived !== false,
    masteryCardEligible: derived.evidenceOutcome === "mastered",
  });
  const grant = await resolveCompletionGrant(db, session, completionId, summary, echoGrant);
  return LearnerRecognitionProjectionV2Schema.parse({ schemaVersion: 2, receipt, grant });
}

const grantJsonSchema = {
  anyOf: [
    { type: "string", enum: ["pending", "ineligible"] },
    {
      type: "object",
      additionalProperties: false,
      required: ["completionId", "grantedAt", "effortStars", "earnedCardIds", "avatarUnlockIds"],
      properties: {
        completionId: { type: "string", format: "uuid" },
        grantedAt: { type: "string", format: "date-time" },
        effortStars: { type: "integer", minimum: 0, maximum: 3 },
        xpAwarded: { type: "integer", minimum: 0 },
        earnedCardIds: { type: "array", items: { type: "string" } },
        avatarUnlockIds: { type: "array", items: { type: "string" } },
      },
    },
  ],
} as const;

export const learnerRecognitionResponseSchema = {
  type: "object",
  additionalProperties: false,
  required: ["receipt", "grant"],
  properties: {
    receipt: {
      type: "object",
      additionalProperties: false,
      required: ["completionId", "sessionId", "completedAt", "masteryStatus"],
      properties: {
        completionId: { type: "string", format: "uuid" },
        sessionId: { type: "string" },
        completedAt: { type: "string", format: "date-time" },
        masteryStatus: { type: "string", enum: ["mastered", "practice-completed", "pending"] },
      },
    },
    grant: grantJsonSchema,
  },
} as const;

export const learnerRecognitionV2ResponseSchema = {
  type: "object",
  additionalProperties: false,
  required: ["schemaVersion", "receipt", "grant"],
  properties: {
    schemaVersion: { type: "integer", enum: [2] },
    receipt: {
      type: "object",
      additionalProperties: false,
      required: [
        "schemaVersion",
        "completionId",
        "sessionId",
        "taskOccurrenceId",
        "completedAt",
        "masteryStatus",
        "evidenceOutcome",
        "objectiveId",
        "graphSkillId",
        "accommodationTreatment",
        "policyVersion",
        "sourceVersion",
        "effortEligible",
        "masteryCardEligible",
      ],
      properties: {
        schemaVersion: { type: "integer", enum: [2] },
        completionId: { type: "string", format: "uuid" },
        sessionId: { type: "string" },
        taskOccurrenceId: { anyOf: [{ type: "string" }, { type: "null" }] },
        completedAt: { type: "string", format: "date-time" },
        masteryStatus: { type: "string", enum: ["mastered", "practice-completed", "pending"] },
        evidenceOutcome: {
          type: "string",
          enum: [
            "mastered",
            "retained_learning",
            "progress",
            "supported_practice",
            "access_barrier",
            "prerequisite_built",
            "participation_only",
            "pending_evidence",
          ],
        },
        objectiveId: { anyOf: [{ type: "string" }, { type: "null" }] },
        graphSkillId: { anyOf: [{ type: "string" }, { type: "null" }] },
        accommodationTreatment: {
          type: "string",
          enum: ["none", "construct_preserving", "construct_altering"],
        },
        policyVersion: { type: "string" },
        sourceVersion: { type: "string" },
        effortEligible: { type: "boolean" },
        masteryCardEligible: { type: "boolean" },
      },
    },
    grant: grantJsonSchema,
  },
} as const;

