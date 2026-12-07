/** Bounded D5 history for lesson generation, separate from media inputs. */
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import {
  enqueueAdaptiveEvent,
  learnerMisconceptionHypotheses,
  lessonMisconceptionEntriesFor,
  lessonMisconceptionEntry,
} from "@aivo/db";
import {
  capMisconceptionCodes,
  masteryBandOf,
  normalizeMasteryTrend,
  type LearnerHistoryForGeneration,
} from "@aivo/aivo-intelligence-contracts";
import { canonicalSubjectKey, umbrellaSubjectKeys } from "@aivo/scoring";
import { resolveModelDelivery } from "./mastery-model-client.js";

export const LESSON_MISCONCEPTION_EVENT = "learning.misconception_evidence";
export const LESSON_MISCONCEPTION_PATH = "/api/subject-brain/misconceptions/evidence";

interface HistoryScope {
  tenantId: string;
  learnerId: string;
  subject: string;
}

export async function enqueueLessonMisconception(db: Parameters<typeof enqueueAdaptiveEvent>[0], input: HistoryScope & {
  sessionId: string;
  skillId: string;
  code: unknown;
  evidenceId: string;
  observedAt: string;
  detectorVersion: "lesson-shell-answer/1" | "subject-checker/1";
}): Promise<void> {
  const subjectId = canonicalSubjectKey(input.subject);
  if (!subjectId) return;
  const entry = lessonMisconceptionEntry(input.code, subjectId);
  if (!entry) return;
  const evidenceId = `lesson-misconception:${input.evidenceId}`;
  await enqueueAdaptiveEvent(db, {
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    aggregateType: "lesson_session",
    aggregateId: input.sessionId,
    eventType: LESSON_MISCONCEPTION_EVENT,
    sourceService: "learning-svc",
    audience: "subject-brain-svc",
    targetPath: LESSON_MISCONCEPTION_PATH,
    idempotencyKey: evidenceId,
    payload: {
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      subjectId,
      sessionId: input.sessionId,
      skillId: input.skillId,
      misconceptionId: entry.id,
      evidenceId,
      sourceService: "learning-svc",
      reasonCode: entry.guidanceCode,
      detectorVersion: input.detectorVersion,
      observedAt: input.observedAt,
      // The lifecycle owns the status. An incorrect attempt alone isn't
      // independent confirmation of a persistent misconception.
      specificity: "medium",
    },
  });
}

async function recentMisconceptionCodes(db: any, scope: HistoryScope): Promise<string[]> {
  const catalog = umbrellaSubjectKeys(scope.subject).flatMap(lessonMisconceptionEntriesFor);
  if (!catalog.length) return [];
  const byId = new Map(catalog.map((entry) => [entry.id, entry.guidanceCode]));
  try {
    const latest = sql<Date>`max(${learnerMisconceptionHypotheses.lastObservedAt})`;
    const rows = await db
      .select({ id: learnerMisconceptionHypotheses.misconceptionId, latest })
      .from(learnerMisconceptionHypotheses)
      .where(and(
        eq(learnerMisconceptionHypotheses.tenantId, scope.tenantId),
        eq(learnerMisconceptionHypotheses.learnerId, scope.learnerId),
        inArray(learnerMisconceptionHypotheses.misconceptionId, [...byId.keys()]),
        inArray(learnerMisconceptionHypotheses.subjectId, [...new Set(catalog.map((entry) => entry.subject))]),
        inArray(learnerMisconceptionHypotheses.status, ["suspected", "supported-by-evidence", "remediation-active", "recurring"]),
      ))
      .groupBy(learnerMisconceptionHypotheses.misconceptionId)
      .orderBy(desc(latest), learnerMisconceptionHypotheses.misconceptionId)
      .limit(8) as Array<{ id: string }>;
    return capMisconceptionCodes(rows.map((row) => byId.get(row.id)));
  } catch {
    return [];
  }
}

export async function readLessonLearnerHistory(db: any, input: HistoryScope & {
  enrolledBand: string;
  fallbackMastery?: number | null;
}): Promise<LearnerHistoryForGeneration | null> {
  const [model, recentMisconceptions] = await Promise.all([
    resolveModelDelivery({
      learnerId: input.learnerId,
      subject: input.subject,
      enrolledBand: input.enrolledBand,
      signal: AbortSignal.timeout(900),
    }),
    recentMisconceptionCodes(db, input),
  ]);
  const masteryBand = masteryBandOf(model?.currentMastery ?? input.fallbackMastery);
  if (!masteryBand) return null;
  return {
    masteryBand,
    masteryTrend: normalizeMasteryTrend(model?.masteryTrend),
    recentMisconceptions,
  };
}

export function learnerHistoryWire(history: LearnerHistoryForGeneration): Record<string, unknown> {
  return {
    mastery_band: history.masteryBand,
    mastery_trend: history.masteryTrend,
    recent_misconceptions: history.recentMisconceptions,
  };
}

export function learnerHistoryPriorEvidence(history: LearnerHistoryForGeneration): string {
  const prior = {
    low: "Recent independent work benefits from a concrete model.",
    mid: "Recent independent work supports guided application.",
    high: "Recent independent work supports an independent transfer check.",
  }[history.masteryBand];
  return history.masteryTrend === "declining" ? `${prior} Begin by checking a prerequisite.` : prior;
}
