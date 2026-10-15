import { createHash } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { enqueueAdaptiveEvent, learningResponseEvidence, lessonShellEvents, type OutboxDbLike } from "@aivo/db";
import type { Step, ScoreOutcome } from "@aivo/lesson-shell";

export const RESPONSE_RUBRIC_VERSION = "lesson-shell-server/1";
export type ResponseBarrier = "access_barrier" | "timeout" | "fatigue" | "low_confidence_capture";

/** No language/AAC/input-mode penalty. A barrier is uncertainty, never an academic incorrect. */
export function responseClassification(input: { step: Step; outcome: ScoreOutcome; guided: boolean;
  hints: number; revealed: boolean; attempts: number; barrier: ResponseBarrier | null }) {
  return { correct: input.outcome.result === "correct",
    independent: Boolean(input.step.isCheck) && !input.guided && input.hints === 0 && !input.revealed
      && input.attempts === 1 && !input.barrier
      && (input.outcome.result === "correct" || input.outcome.result === "incorrect") };
}

/** Same prompt+answer+scene is the same item exposure even under another step id. */
export function itemFingerprint(step: Step): string {
  function content(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(content);
    if (value && typeof value === "object") return Object.fromEntries(Object.entries(value)
      .filter(([key]) => !["id", "instruction", "masteryDelta", "stage", "feedbackRight", "feedbackWrong", "hints", "hint", "anotherWay"].includes(key))
      .sort(([a], [b]) => a.localeCompare(b)).map(([key, val]) => [key, content(val)]));
    return value;
  }
  return createHash("sha256").update(JSON.stringify(content(step))).digest("hex");
}

export async function resolveResponseCapture(tx: any, input: {
  tenantId: string; learnerId: string; sessionId: string; stepId: string; nonAcademicReason?: unknown;
}) {
  const captured = await tx.select({ provenance: learningResponseEvidence.provenance }).from(learningResponseEvidence)
    .where(and(eq(learningResponseEvidence.sessionId, input.sessionId), eq(learningResponseEvidence.tenantId, input.tenantId),
      eq(learningResponseEvidence.learnerId, input.learnerId), eq(learningResponseEvidence.itemId, input.stepId)));
  const consumed = new Set(captured.flatMap((r: { provenance: { events?: Array<{ id?: string }> } }) =>
    (r.provenance.events ?? []).map(e => e.id).filter(Boolean)));
  const rows = await tx.select({ id: lessonShellEvents.id, eventType: lessonShellEvents.eventType, payload: lessonShellEvents.payload })
    .from(lessonShellEvents).where(and(eq(lessonShellEvents.lessonSessionId, input.sessionId),
      eq(lessonShellEvents.tenantId, input.tenantId), eq(lessonShellEvents.learnerId, input.learnerId),
      eq(lessonShellEvents.stepId, input.stepId))).orderBy(asc(lessonShellEvents.createdAt), asc(lessonShellEvents.id));
  // Transient barriers are captured once, not latched forever onto this step.
  const events = rows.filter((e: { id: string }) => !consumed.has(e.id));
  const declaredBarrier = ["access_barrier", "timeout", "fatigue", "low_confidence_capture"].includes(String(input.nonAcademicReason))
    ? input.nonAcademicReason as ResponseBarrier : null;
  const barrier = events.reduce((found: ResponseBarrier | null, e: { eventType: string; payload: any }) => {
    if (e.eventType === "break_started") return "fatigue";
    if (e.eventType === "voice_fallback_used") return "low_confidence_capture";
    if (e.eventType === "stage_idle") return "timeout";
    if (e.eventType === "emergency_assist_used") return "access_barrier";
    return found;
  }, declaredBarrier) as ResponseBarrier | null;
  return { barrier, events };
}

// The caller supplies the LOCKED answer transaction. Inserting evidence and announcing it are atomic.
export async function recordResponseEvidence(tx: any, input: {
  tenantId: string; learnerId: string; sessionId: string; eventKey: string; subjectKey: string;
  step: Step; outcome: ScoreOutcome; guided: boolean; hints: number; revealed: boolean; attempts: number;
  curriculumVersionId: string; profileRevisionId: string; formId: string; language: string;
  sourceSurface: string; inputMode: string; latencyMs?: number; observedAt: Date;
  provenance: Record<string, unknown>;
  nonAcademicReason?: unknown;
  capture?: Awaited<ReturnType<typeof resolveResponseCapture>>;
}) {
  const { barrier, events } = input.capture ?? await resolveResponseCapture(tx, { ...input, stepId: input.step.id });
  const classification = responseClassification({ ...input, barrier });
  const [row] = await tx.insert(learningResponseEvidence).values({
    tenantId: input.tenantId, learnerId: input.learnerId, sessionId: input.sessionId, eventKey: input.eventKey,
    subjectKey: input.subjectKey, skillId: input.step.instruction?.skillId ?? String(input.provenance.skillId),
    objectiveId: input.step.instruction?.objectiveId ?? String(input.provenance.objectiveId),
    curriculumVersionId: input.curriculumVersionId, profileRevisionId: input.profileRevisionId,
    itemId: input.step.id, itemFingerprint: itemFingerprint(input.step), formId: input.formId,
    contextId: input.step.kind, ...classification, hints: input.hints, revealed: input.revealed,
    attempts: input.attempts, barrier, language: input.language, rubricVersion: RESPONSE_RUBRIC_VERSION,
    sourceSurface: input.sourceSurface, inputMode: input.inputMode, latencyMs: input.latencyMs ?? null,
    observedAt: input.observedAt, provenance: { ...input.provenance, outcome: input.outcome.result, guided: input.guided, events },
  }).onConflictDoNothing({ target: [learningResponseEvidence.sessionId, learningResponseEvidence.eventKey] }).returning({ id: learningResponseEvidence.id });
  if (!row) return { inserted: false };
  await enqueueAdaptiveEvent(tx as OutboxDbLike, {
    tenantId: input.tenantId, learnerId: input.learnerId, sourceService: "learning-svc",
    eventType: "learning.response_evidence.recorded", aggregateType: "lesson_session", aggregateId: input.sessionId,
    payload: { evidenceId: row.id, sessionId: input.sessionId, skillId: input.step.instruction?.skillId ?? input.provenance.skillId },
    audience: "jetstream:learning.response_evidence.recorded",
    idempotencyKey: `learning-evidence:${input.sessionId}:${input.eventKey}`,
  });
  return { inserted: true, id: row.id };
}
