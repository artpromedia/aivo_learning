/**
 * Problem-session → recommendation-svc evidence emission (ADR 0011
 * Phase 1/8 — durable, authenticated, tenant-scoped).
 *
 * The emitter converts a completed session's attempts/events into
 * `LearnerSignal`s and enqueues ONE transactional-outbox row per session;
 * the fleet-safe drain worker delivers via the canonical internal service
 * client (signed service identity, tenant scope, idempotency, response
 * inspection, bounded retry, dead-letter). Without a db (dev in-memory
 * mode) the call goes direct but STILL authenticated and STILL inspected —
 * a failure is logged, never swallowed.
 */

import { callInternalService } from "@aivo/security";
import { enqueueAdaptiveEvent, type OutboxDeliveryRow } from "@aivo/db";
import type {
  ProblemSessionAttemptRecord,
  ProblemSessionEventRecord,
  ProblemSessionRecord,
  ProblemSessionStore,
} from "./problem-session-store.js";

const RECOMMENDATION_SVC_URL = process.env.RECOMMENDATION_SVC_URL ?? "http://localhost:3066";
const SERVICE_NAME = "problem-session-svc";

interface LogLike {
  warn: (obj: object, msg?: string) => void;
}

/** Structural slice of the Drizzle handle used for outbox enqueue. */
export interface OutboxDbLike {
  insert: (...args: never[]) => unknown;
  select: (...args: never[]) => unknown;
  update: (...args: never[]) => unknown;
}

function profileRecommendationsV2Enabled(): boolean {
  const raw = process.env.AIVO_FEATURE_PROFILE_RECOMMENDATIONS_V2;
  // Sprint 5: the v2 recommendation loop is the system of record — default
  // ON when unset; set the env var to 0/false/off to explicitly disable.
  if (!raw) return true;
  const v = String(raw).trim().toLowerCase();
  return !(v === "0" || v === "false" || v === "no" || v === "off");
}

interface LearnerSignal {
  source: "lesson" | "homework" | "problem_session";
  metric: string;
  value: number | string | boolean;
  summary: string;
  occurredAt?: string;
}

function buildSignalsFromSession(
  session: ProblemSessionRecord,
  attempts: ProblemSessionAttemptRecord[],
  events: ProblemSessionEventRecord[],
): LearnerSignal[] {
  if (attempts.length === 0) return [];
  const correctCount = attempts.filter((a) => a.correct).length;
  const successRate = correctCount / attempts.length;
  const totalErasers = attempts.reduce((acc, a) => acc + a.eraserCount, 0);
  const totalHints = attempts.reduce((acc, a) => acc + a.hintCount, 0);
  const scratchpadUsed = events.some(
    (e) => e.eventType === "scratchpad_stroke_added" || e.eventType === "surface_snapshot_saved",
  );
  const frustrationSignals = events.filter(
    (e) => e.eventType === "frustration_signal_detected",
  ).length;

  const signals: LearnerSignal[] = [];
  const source: LearnerSignal["source"] =
    session.source === "homework"
      ? "homework"
      : session.source === "lesson"
        ? "lesson"
        : "problem_session";

  if (scratchpadUsed && successRate >= 0.7) {
    signals.push({
      source,
      metric: "scratchpad_success_rate",
      value: successRate,
      summary: `Learner used the scratchpad and reached ${(successRate * 100).toFixed(0)}% correct.`,
      occurredAt: session.completedAt ?? session.updatedAt,
    });
  }
  if (frustrationSignals >= 2) {
    signals.push({
      source: "homework",
      metric: "homework_frustration_count",
      value: frustrationSignals,
      summary: `${frustrationSignals} frustration signals during this session.`,
      occurredAt: session.completedAt ?? session.updatedAt,
    });
  }
  if (totalErasers >= 5) {
    signals.push({
      source: "homework",
      metric: "homework_high_eraser",
      value: totalErasers,
      summary: `High eraser count (${totalErasers}) suggests rework.`,
    });
  }
  if (totalHints >= 3) {
    signals.push({
      source,
      metric: "hint_request_count",
      value: totalHints,
      summary: `Learner requested ${totalHints} hints during this session.`,
    });
  }
  return signals;
}

const inMemoryDeliveredSessions = new Set<string>();

export async function maybeEmitRecommendationSignals(
  store: ProblemSessionStore,
  problemSessionId: string,
  opts: { db?: OutboxDbLike | null; log?: LogLike } = {},
): Promise<void> {
  if (!profileRecommendationsV2Enabled()) return;
  const log = opts.log ?? { warn: () => {} };
  try {
    const session = await store.getSession(problemSessionId);
    if (!session) return;
    const [attempts, events] = await Promise.all([
      store.listAttemptsForSession(problemSessionId),
      store.listEventsForSession(problemSessionId),
    ]);
    const signals = buildSignalsFromSession(session, attempts, events);
    if (signals.length === 0) return;
    const payload = {
      learnerId: session.learnerId,
      tenantId: session.tenantId,
      signals,
      currentProfile: {},
    };
    if (opts.db && typeof (opts.db as { insert?: unknown }).insert === "function") {
      // Durable path: outbox row in the session database; enqueueAdaptiveEvent
      // is idempotent on idempotencyKey so replaying complete reconciles any
      // missed outbox write without duplicating rows.
      await enqueueAdaptiveEvent(opts.db, {
        tenantId: session.tenantId,
        learnerId: session.learnerId,
        eventType: "problem_session.signals",
        aggregateType: "problem_session",
        aggregateId: session.id,
        payload,
        sourceService: SERVICE_NAME,
        audience: "recommendation-svc",
        targetPath: "/api/recommendations/candidates",
        idempotencyKey: `problem-session-signals:${session.id}`,
      });
      return;
    }
    if (inMemoryDeliveredSessions.has(session.id)) return;
    // Dev in-memory mode: direct but authenticated + inspected.
    const result = await callInternalService({
      serviceName: SERVICE_NAME,
      audience: "recommendation-svc",
      url: `${RECOMMENDATION_SVC_URL}/api/recommendations/candidates`,
      tenantId: session.tenantId,
      idempotencyKey: `problem-session-signals:${session.id}`,
      body: payload,
    });
    if (!result.ok) {
      log.warn(
        {
          event: "problem_session.signal_delivery_failed",
          problemSessionId,
          status: result.status,
          error: result.error,
        },
        "[recommendation-signal-emitter] candidate delivery failed (no outbox in dev mode)",
      );
      return;
    }
    inMemoryDeliveredSessions.add(session.id);
  } catch (err) {
    log.warn(
      {
        event: "problem_session.signal_emit_failed",
        problemSessionId,
        err: err instanceof Error ? err.message : String(err),
      },
      "[recommendation-signal-emitter] signal emission failed",
    );
  }
}

/** Drain-worker delivery for problem-session-svc outbox rows. */
export async function deliverProblemSessionOutboxRow(
  row: OutboxDeliveryRow,
): Promise<{ ok: true } | { ok: false; error: string; retryable: boolean }> {
  if (row.audience !== "recommendation-svc" || !row.targetPath) {
    return { ok: false, error: `unroutable_audience:${row.audience}`, retryable: false };
  }
  const result = await callInternalService({
    serviceName: SERVICE_NAME,
    audience: row.audience,
    url: `${RECOMMENDATION_SVC_URL}${row.targetPath}`,
    tenantId: row.tenantId ?? undefined,
    correlationId: row.correlationId ?? undefined,
    causationId: row.causationId ?? undefined,
    idempotencyKey: row.idempotencyKey,
    body: row.payload,
  });
  return result.ok
    ? { ok: true }
    : { ok: false, error: result.error, retryable: result.retryable };
}
