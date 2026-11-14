/**
 * K summative → K3 rubric review intake (contract K3 "Intake",
 * docs/backend-prek12-adaptive-2026-11-08/contracts-k1-k6.md).
 *
 * A kindergarten `summative` answer is stored with its server verdict (the
 * learner is never shown it) and handed to learning-svc's adult rubric
 * review as ONE outbox row on the answer's transaction. The row carries the
 * pack's rubric so the reviewer scores accuracy + independence against the
 * authored descriptors; learning-svc owns the queue, the decision and the
 * single mastery observation a confirmation emits. Nothing here moves
 * mastery, and a replay (same session / step / attempt) enqueues nothing.
 */
import { enqueueAdaptiveEvent } from "@aivo/db";
import type { Activity, ContentPack } from "@aivo/content-pack";
import { canonicalizeSubject } from "@aivo/aivo-intelligence-contracts";
import { TUTOR_OUTBOX_SOURCE } from "./lms-activity-event.js";

export const K_SUMMATIVE_REVIEW_EVENT_TYPE = "tutor.k_summative_review" as const;
export const K_SUMMATIVE_REVIEW_AUDIENCE = "learning-svc" as const;
export const K_SUMMATIVE_REVIEW_INTAKE_PATH = "/api/learning/internal/k-summative-reviews" as const;

export interface KSummativeReviewPayload {
  tenantId: string;
  learnerId: string;
  sessionId: string;
  stepId: string;
  taskId: string;
  taskVersion: number;
  contentPackId: string;
  contentPackVersion: string;
  skillId: string;
  subject: string;
  title: string;
  prompt: string;
  response: {
    choiceId: string | null;
    choiceLabel: string;
    placements?: Record<string, string>;
    touchTrace?: Array<{ targetId: string; at: number }>;
  };
  serverVerdict: "correct" | "incorrect";
  rubric: {
    version: string;
    criteria: Array<{ id: string; description: string; levels: Array<{ score: number; label: string; descriptor: string }> }>;
  };
  answeredAt: string;
  idempotencyKey: string;
}

export function kSummativeIdempotencyKey(sessionId: string, stepId: string, attemptNo: number): string {
  return `k-summative:${sessionId}:${stepId}:${attemptNo}`;
}

/** The universe subject key of a pack (`math`, `reading`, `social-studies`, …). */
export function packSubjectKey(pack: Pick<ContentPack, "subject">): string {
  return canonicalizeSubject(String(pack.subject)) ?? String(pack.subject);
}

export function buildKSummativeReviewPayload(input: {
  tenantId: string;
  learnerId: string;
  sessionId: string;
  stepId: string;
  taskVersion: number;
  pack: Pick<ContentPack, "id" | "version" | "subject">;
  activity: Activity;
  /** The prompt as served (the level variant). */
  prompt: string;
  response: { choiceId?: string | null; placements?: Record<string, string>; touchTrace?: Array<{ targetId: string; at: number }> };
  isCorrect: boolean;
  answeredAt: Date;
  attemptNo: number;
}): KSummativeReviewPayload {
  const choiceId = typeof input.response.choiceId === "string" ? input.response.choiceId : null;
  const choiceLabel = choiceId ? (input.activity.choices ?? []).find((c) => c.id === choiceId)?.label ?? "" : "";
  return {
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    sessionId: input.sessionId,
    stepId: input.stepId,
    taskId: input.activity.id,
    taskVersion: input.taskVersion,
    contentPackId: input.pack.id,
    contentPackVersion: input.pack.version,
    skillId: input.activity.skillId,
    subject: packSubjectKey(input.pack),
    title: input.activity.title,
    prompt: input.prompt,
    response: {
      choiceId,
      choiceLabel,
      ...(input.response.placements ? { placements: input.response.placements } : {}),
      ...(input.response.touchTrace ? { touchTrace: input.response.touchTrace } : {}),
    },
    serverVerdict: input.isCorrect ? "correct" : "incorrect",
    rubric: {
      version: `${input.pack.id}@${input.pack.version}:${input.activity.id}`,
      criteria: (input.activity.rubric?.criteria ?? []).map((c) => ({
        id: c.id,
        description: c.description,
        levels: c.levels.map((l) => ({ score: l.score, label: l.label, descriptor: l.descriptor })),
      })),
    },
    answeredAt: input.answeredAt.toISOString(),
    idempotencyKey: kSummativeIdempotencyKey(input.sessionId, input.stepId, input.attemptNo),
  };
}

/** Enqueue the intake row on the caller's transaction (idempotent on the key). */
export async function enqueueKSummativeReview(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tx: any,
  payload: KSummativeReviewPayload,
  correlationId?: string,
): Promise<{ enqueued: boolean; id?: string }> {
  return enqueueAdaptiveEvent(tx, {
    tenantId: payload.tenantId,
    learnerId: payload.learnerId,
    eventType: K_SUMMATIVE_REVIEW_EVENT_TYPE,
    aggregateType: "tutor_session",
    aggregateId: payload.sessionId,
    payload: payload as unknown as Record<string, unknown>,
    sourceService: TUTOR_OUTBOX_SOURCE,
    audience: K_SUMMATIVE_REVIEW_AUDIENCE,
    targetPath: K_SUMMATIVE_REVIEW_INTAKE_PATH,
    correlationId,
    idempotencyKey: payload.idempotencyKey,
  });
}
