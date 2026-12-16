/**
 * The server-held journey of an accepted aivo.lesson.v1 sequence
 * (`LessonJourneyHost.load` and `.advance`), and the completion it ends in
 * (order LS-3).
 *
 * The cursor is in the lesson session (`session_data.studio.cursor`) and
 * moves only here. An advance:
 *   - is authorized like every studio route, for the step it names;
 *   - must name the step the cursor is on, else `stale_cursor` (nothing
 *     changes); an advance the server already applied is a replay and
 *     returns the current cursor (`outcome: "replayed"`);
 *   - needs a checked attempt of the work as it is saved now, whose check
 *     the screens advance on (`matched` or `review`). Without one the reply
 *     is 200 with `outcome: "held"` and the cursor and the work unchanged.
 *     The client's `checkStatus` is a claim and is never read;
 *   - on the last step completes the journey, once.
 *
 * Completion. The existing lesson-shell completion route reads a lesson-shell
 * state and cannot run over a studio session, so the studio completion is
 * its own conditional transition of the same `lesson_sessions` row (status
 * COMPLETED, `completed_at`, `xp_earned`, `mastery_after`), applied once
 * (`WHERE status <> 'COMPLETED'`), with the same writers the lesson-shell
 * completion uses for the evidence: `persistMasteryEvidence`
 * (`adaptive_mastery_evidence`) and `completeUsageForLessonSession` (usage).
 * Credit counts ONLY steps whose current work has a counted verdict from a
 * real scorer (`countsTowardMastery`); a held, practice-only, review-pending,
 * observed or unscored step adds nothing, and a sequence with none of them
 * completes with no evidence row and no XP.
 *
 * Mastery credit is independent work only, as in the Lesson Shell: a counted
 * `supported` step (a hint, revision after feedback, guided practice) is an
 * attempt, never a correct answer, in `mastery_after` and in the evidence
 * row's `correct`; the evidence row still reports it in `supports`. XP counts
 * every counted step, supported ones included, as the Shell's stars do.
 */
import { eq, and, ne } from "drizzle-orm";
import { lessonSessions, lessonShellEvents } from "@aivo/db";
import { completeUsageForLessonSession } from "@aivo/entitlement-runtime";
import { LESSON_JOURNEY_CONTRACT, journeyStepStateFor, studioCheckStatusFor, type LessonJourneyDocument } from "@aivo/lesson-studio";
import { canonicalSubjectKey } from "@aivo/scoring";
import { persistMasteryEvidence } from "../services/adaptive-lesson-planner.js";
import { recordLessonEngagement } from "../services/completion-rollup.js";
import {
  applyStudioCompletionEffects,
  deriveRecommendationSignalContext,
  studioCompletionRecord,
  studioCompletionSessionOf,
  studioLearnerFacts,
  type StudioScoredStep,
} from "../services/lesson-completion-effects.js";
import type { StudioSessionData } from "../services/lesson-studio-generation.js";
import type { StudioObjective, StudioPlanRecord } from "../services/lesson-studio-plan.js";
import { STUDIO_ADVANCE_EVENT, STUDIO_COMPLETION_EVENT, currentReceipt, ledgerOf, stepAdvanceable, type StudioStepFacts } from "../services/lesson-studio-work.js";
import { learningRouteLog } from "../lib/route-log.js";
import type { LessonStudioRefusal } from "../services/lesson-studio-generation.js";
import { sessionForStep, type StudioStepContext } from "./lesson-studio-work.js";
import { occurrencePinOf } from "./lesson-studio.js";

type JourneyOutcome = LessonJourneyDocument["outcome"];

export function tallyStudioMasterySteps(scoredSteps: readonly StudioScoredStep[]): {
  scored: number;
  counted: number;
  supported: number;
  hinted: number;
} {
  let scored = 0;
  let counted = 0;
  let supported = 0;
  let hinted = 0;
  for (const step of scoredSteps) {
    scored += 1;
    // Any hint on a scored step marks the completion supported, even when that step
    // did not count toward mastery (e.g. submitted / criteria_not_met after a hint).
    if (step.hintUsed) hinted += 1;
    if (step.counts) {
      counted += 1;
      if (step.status === "supported") supported += 1;
    }
  }
  return { scored, counted, supported, hinted };
}

function factsFor(ctx: StudioStepContext, index: number): StudioStepFacts {
  return {
    delivery: (ctx.compiled?.steps[index] ?? { occurrenceId: ctx.occurrences[index]!, generationId: ctx.generation.generationId }) as StudioStepFacts["delivery"],
    stepIndex: index,
    evidence: ctx.evidence[index] ?? "review",
    lessonSessionId: ctx.lessonSessionId,
    planVersion: ctx.assignment.approvalVersion,
  };
}

/** The journey document from the session's own records. */
export function journeyDocumentFor(ctx: StudioStepContext, data: StudioSessionData, outcome: JourneyOutcome, heldReason?: "evidence_not_verified" | "next_step_not_released"): LessonJourneyDocument {
  const now = new Date().toISOString();
  const cursor = data.studio.cursor;
  return {
    contract: LESSON_JOURNEY_CONTRACT,
    generationId: ctx.generation.generationId,
    assignment: { assignmentId: ctx.assignment.assignmentId, occurrenceId: occurrencePinOf(ctx.assignment) },
    cursor: { stepIndex: cursor.stepIndex, complete: cursor.complete },
    currentStep: { stepIndex: cursor.stepIndex, occurrenceId: ctx.occurrences[cursor.stepIndex]! },
    steps: ctx.occurrences.map((occurrenceId, stepIndex) => {
      const ledger = ledgerOf(data.studio.steps, occurrenceId);
      const receipt = currentReceipt(factsFor(ctx, stepIndex), ledger, now);
      const state = journeyStepStateFor(receipt);
      const status = receipt ? studioCheckStatusFor(receipt) : null;
      const checkStatus = (state === "submitted" || state === "revised") && (status === "matched" || status === "review") ? status : null;
      return { stepIndex, occurrenceId, state, workRevision: ledger.revision, checkStatus };
    }),
    outcome,
    ...(heldReason ? { heldReason } : {}),
    updatedAt: data.studio.updatedAt,
  };
}

interface StudioJourneyState {
  advanced?: number[];
}

/** One advance, decided under the session lock. */
export async function advanceStudioJourney(db: any, ctx: StudioStepContext): Promise<LessonJourneyDocument | LessonStudioRefusal> {
  let completedSessionId: string | null = null;
  const result = await db.transaction(async (tx: any) => {
    const locked = await sessionForStep(tx, ctx, "update");
    if (!locked) return { code: "generation_not_found" as const };
    const { row, data } = locked;
    const studio = data.studio as StudioSessionData["studio"] & StudioJourneyState;
    const cursor = studio.cursor;
    const last = ctx.occurrences.length - 1;
    const advanced = new Set(studio.advanced ?? []);
    if (advanced.has(ctx.stepIndex)) return journeyDocumentFor(ctx, data, "replayed");
    if (ctx.stepIndex !== cursor.stepIndex || cursor.complete) {
      return {
        refusal: {
          code: "stale_cursor" as const,
          reason: "not_the_current_step",
          extra: { cursor: { stepIndex: cursor.stepIndex, complete: cursor.complete }, currentStep: { stepIndex: cursor.stepIndex, occurrenceId: ctx.occurrences[cursor.stepIndex]! } },
        },
      };
    }
    const occurrenceId = ctx.occurrences[ctx.stepIndex]!;
    const ledger = ledgerOf(studio.steps, occurrenceId);
    // The evidence: an attempt receipt for the work as it is saved now. Otherwise held; the work stays.
    if (!stepAdvanceable(ledger)) return journeyDocumentFor(ctx, data, "held", "evidence_not_verified");

    const now = new Date();
    const completing = ctx.stepIndex === last;
    const nextCursor = completing ? { stepIndex: last, complete: true } : { stepIndex: ctx.stepIndex + 1, complete: false };
    await tx.insert(lessonShellEvents).values({
      lessonSessionId: ctx.lessonSessionId,
      tenantId: ctx.assignment.tenantId,
      learnerId: ctx.assignment.learnerId,
      tutorSlug: ctx.assignment.tutorSlug,
      eventType: STUDIO_ADVANCE_EVENT,
      stepId: occurrenceId,
      clientEventId: `lsa:${ctx.stepIndex}`,
      payload: { format: "LESSON_STUDIO_V1", generationId: ctx.generation.generationId, from: ctx.stepIndex, to: nextCursor, attemptKey: ledger.checked!.attemptKey, revision: ledger.revision, workDigest: ledger.workDigest },
    });
    const nextStudio = { ...studio, cursor: nextCursor, advanced: [...advanced, ctx.stepIndex].sort((a, b) => a - b), updatedAt: now.toISOString(), ...(completing ? { completedAt: now.toISOString() } : {}) };
    const nextData: StudioSessionData = { ...data, studio: nextStudio };

    if (!completing) {
      await tx.update(lessonSessions).set({ sessionData: nextData, ...(row.status === "CONTENT_READY" ? { status: "IN_PROGRESS" } : {}) }).where(eq(lessonSessions.id, ctx.lessonSessionId));
      return journeyDocumentFor(ctx, nextData, "advanced");
    }

    // Completion, once: credit from counted verdicts of a real scorer only.
    const objective = ctx.assignment.objective as StudioObjective;
    const planRecord = ctx.assignment.plan as StudioPlanRecord;
    const skillId = (objective.graphSkillId ?? objective.id).slice(0, 128);
    const perStep: Array<{ occurrenceId: string; status: string | null; counts: boolean; scorer: string | null }> = [];
    const scoredSteps: StudioScoredStep[] = [];
    for (const [index, occ] of ctx.occurrences.entries()) {
      const stepLedger = ledgerOf(nextStudio.steps, occ);
      const receipt = stepLedger.checked && stepLedger.checked.workDigest === stepLedger.workDigest ? stepLedger.checked.receipt : null;
      const scorer = receipt?.evidence?.scorer ?? null;
      perStep.push({ occurrenceId: occ, status: receipt?.status ?? null, counts: Boolean(receipt?.countsTowardMastery), scorer });
      if (!receipt || !scorer || (ctx.evidence[index] ?? "review") !== "review") continue;
      if (receipt.status !== "independent" && receipt.status !== "supported" && !(receipt.status === "submitted" && receipt.reasonCode === "criteria_not_met")) continue;
      scoredSteps.push({ occurrenceId: occ, status: receipt.status, counts: Boolean(receipt.countsTowardMastery), hintUsed: Boolean(stepLedger.checked?.hintUsed) });
    }
    const { scored, counted, supported, hinted } = tallyStudioMasterySteps(scoredSteps);
    // CC4: the learning effects a Shell completion leaves (fold, signals,
    // observations, lesson-completed event, adult summary), from the same
    // scored steps. The record is persisted with the claim so the reconciler
    // re-applies a lost effect with the same numbers.
    const subjectKey = canonicalSubjectKey(row.subject) ?? canonicalSubjectKey(planRecord.subjectSlug ?? "") ?? undefined;
    const learner = await studioLearnerFacts(tx, ctx.assignment.learnerId);
    const signalContext = await deriveRecommendationSignalContext(tx, {
      tenantId: ctx.assignment.tenantId,
      learnerId: ctx.assignment.learnerId,
      tutorSku: row.tutorSku,
      tutorSlug: ctx.assignment.tutorSlug,
      subjectKey,
      sessionSkills: new Set([objective.graphSkillId ?? skillId]),
      signalMovements: [],
      learner,
      now,
      excludeSessionId: ctx.lessonSessionId,
    });
    const completion = studioCompletionRecord({
      skillId,
      graphSkillId: objective.graphSkillId ?? null,
      lessonTitle: ctx.stored.lesson.title || objective.text,
      attempted: perStep.filter((s) => s.status !== null).length,
      scoredSteps,
      context: signalContext,
    });
    const completedData: StudioSessionData = { ...nextData, studio: { ...nextStudio, completion } };
    const [claimed] = await tx
      .update(lessonSessions)
      .set({
        status: "COMPLETED",
        completedAt: now,
        sessionData: completedData,
        xpEarned: counted * 10,
        // Independent correct over scored steps: the score later lessons read
        // as the skill's current level (sequencer, step-up peers, next start).
        masteryAfter: scored > 0 ? { [skillId]: Math.round((100 * (counted - supported)) / scored) } : {},
      })
      .where(and(eq(lessonSessions.id, ctx.lessonSessionId), ne(lessonSessions.status, "COMPLETED")))
      .returning({ id: lessonSessions.id });
    if (claimed) {
      if (scored > 0) {
        await persistMasteryEvidence(tx, {
          tenantId: ctx.assignment.tenantId,
          learnerId: ctx.assignment.learnerId,
          lessonSessionId: ctx.lessonSessionId,
          subject: planRecord.subject,
          targetGrade: ctx.resolved?.server.targetGrade ?? null,
          standardCode: objective.standardCodes?.[0] ?? null,
          scaffoldRung: 1,
          bridgeSkillIds: new Set<string>(),
          accessibilityFallbackEvents: 0,
          perSkill: new Map([[skillId, { correct: counted - supported, n: scored, supports: supported, hints: hinted }]]),
          profileRevisionId: ctx.resolved?.server.profileRevisionId ?? null,
          sourceSurface: "lesson_studio",
          modelVersion: ctx.generation.modelVersion.slice(0, 120),
        });
      }
      await applyStudioCompletionEffects(tx, learningRouteLog.logger, {
        session: studioCompletionSessionOf(row, ctx.assignment.tutorSlug, now),
        learner,
        record: completion,
        context: signalContext,
        subjectKey,
      });
      // Streak, milestone and badges, committed with the claim as the Shell
      // completion does (the parent home week strip reads the milestone).
      await recordLessonEngagement(tx, learningRouteLog.logger, { learnerId: ctx.assignment.learnerId, subject: row.subject, sessionId: ctx.lessonSessionId, now });
      await tx.insert(lessonShellEvents).values({
        lessonSessionId: ctx.lessonSessionId,
        tenantId: ctx.assignment.tenantId,
        learnerId: ctx.assignment.learnerId,
        tutorSlug: ctx.assignment.tutorSlug,
        eventType: STUDIO_COMPLETION_EVENT,
        stepId: null,
        clientEventId: "lsc:completion",
        payload: { format: "LESSON_STUDIO_V1", generationId: ctx.generation.generationId, scoredSteps: scored, countedSteps: counted, steps: perStep },
      });
      completedSessionId = ctx.lessonSessionId;
    }
    return journeyDocumentFor(ctx, completedData, "advanced");
  });
  if (completedSessionId) {
    // Usage metering closes after the claim, as the lesson-shell completion does (best effort; it has its own sweeper).
    await completeUsageForLessonSession(db, { lessonSessionId: completedSessionId, expectedLearnerId: ctx.assignment.learnerId }).catch((err: unknown) =>
      learningRouteLog.logger.warn({ event: "lesson_studio.usage_completion_failed", lessonSessionId: completedSessionId, err }, "usage completion failed; the sweeper closes it"),
    );
  }
  return "refusal" in result ? (result.refusal as LessonStudioRefusal) : result;
}
