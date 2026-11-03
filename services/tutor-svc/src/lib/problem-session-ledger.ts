/**
 * Homework → problem-session ledger adapter (Sprint 02 adapter, E3b).
 *
 * tutor-svc owns the homework session lifecycle, so it owns both ends of the
 * homework problem session:
 *
 *   - START (`/api/tutors/homework/session/start`): create the homework-
 *     source problem session, keyed by `sourceSessionId` = the homework
 *     session id;
 *   - END (`/api/tutors/homework/session/:sessionId/complete`): complete
 *     THAT problem session, which runs problem-session-svc's completion hook
 *     (scratchpad / frustration / eraser signals → recommendation-svc via its
 *     outbox).
 *
 * Both calls are SERVICE-authenticated with the canonical internal-service
 * contract (@aivo/security callInternalService: x-service-token,
 * x-internal-service: tutor-svc, x-aivo-audience: problem-session-svc,
 * x-tenant-id) — exactly what problem-session-svc's enterprise auth hook
 * resolves to a service identity, whose tenant scope must match the
 * learner's. (The historic create call sent no credentials and was 401'd,
 * so no homework problem session ever existed.)
 *
 * Flag-gated (AIVO_FEATURE_PROBLEM_SESSION_LEDGER) and best-effort: the
 * ledger is evidence, not the homework system of record, so a failure is
 * logged and never fails the homework request. Completion is idempotent:
 * an already-completed problem session is not looked up as active again,
 * and problem-session-svc answers a replayed complete without re-running
 * anything.
 */
import { callInternalService } from "@aivo/security";
import { createLogger } from "@aivo/observability";

const logger = createLogger("tutor-svc:problem-session-ledger");
const SERVICE_NAME = "tutor-svc";
const AUDIENCE = "problem-session-svc";

/** Read per call so tests and runtime config changes are honoured. */
function baseUrl(): string {
  return process.env.PROBLEM_SESSION_SVC_URL ?? "http://localhost:3061";
}

export function problemSessionLedgerEnabled(): boolean {
  const raw = process.env.AIVO_FEATURE_PROBLEM_SESSION_LEDGER;
  if (!raw) return false;
  const v = String(raw).trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "on";
}

export async function recordHomeworkProblemSession(input: {
  tenantId: string;
  learnerId: string;
  sessionId: string;
  subject: string;
  tutorSku?: string;
}): Promise<{ id: string } | undefined> {
  if (!problemSessionLedgerEnabled()) return undefined;
  const result = await callInternalService<{ id: string }>({
    serviceName: SERVICE_NAME,
    audience: AUDIENCE,
    url: `${baseUrl()}/api/problem-sessions`,
    method: "POST",
    tenantId: input.tenantId,
    idempotencyKey: `homework-problem-session:${input.sessionId}`,
    retries: 1,
    body: {
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      subject: input.subject,
      source: "homework",
      sourceSessionId: input.sessionId,
      tutorSku: input.tutorSku,
      metadata: { sourceService: SERVICE_NAME },
    },
    parse: (json) => {
      const id = (json as { id?: unknown })?.id;
      if (typeof id !== "string") throw new Error("missing id");
      return { id };
    },
  });
  if (!result.ok) {
    logger.warn("homework problem-session create failed (non-blocking)", {
      homeworkSessionId: input.sessionId,
      status: result.status,
      error: result.error,
    });
    return undefined;
  }
  return result.data;
}

interface RecentSession {
  id: string;
  source?: string;
  sourceSessionId?: string | null;
  status?: string;
}

/**
 * Complete the homework problem session whose `sourceSessionId` is this
 * homework session. Returns what happened (for logs/tests); never throws.
 */
export async function completeHomeworkProblemSession(input: {
  tenantId: string;
  learnerId: string;
  homeworkSessionId: string;
}): Promise<"disabled" | "completed" | "not_found" | "failed"> {
  if (!problemSessionLedgerEnabled()) return "disabled";
  const recent = await callInternalService<{ sessions: RecentSession[] }>({
    serviceName: SERVICE_NAME,
    audience: AUDIENCE,
    url: `${baseUrl()}/api/problem-sessions/learner/${encodeURIComponent(input.learnerId)}/recent?limit=50`,
    method: "GET",
    tenantId: input.tenantId,
    retries: 1,
    parse: (json) => {
      const sessions = (json as { sessions?: unknown })?.sessions;
      if (!Array.isArray(sessions)) throw new Error("missing sessions");
      return { sessions: sessions as RecentSession[] };
    },
  });
  if (!recent.ok) {
    logger.warn("homework problem-session lookup failed (non-blocking)", {
      homeworkSessionId: input.homeworkSessionId,
      status: recent.status,
      error: recent.error,
    });
    return "failed";
  }
  // ONLY this homework session's own problem session — never "the most
  // recent active one", which could belong to a lesson in another tab.
  const match = recent.data.sessions.find(
    (s) => s.source === "homework" && s.sourceSessionId === input.homeworkSessionId,
  );
  if (!match) return "not_found";
  if (match.status === "completed") return "completed";
  const done = await callInternalService({
    serviceName: SERVICE_NAME,
    audience: AUDIENCE,
    url: `${baseUrl()}/api/problem-sessions/${encodeURIComponent(match.id)}/complete`,
    method: "POST",
    tenantId: input.tenantId,
    idempotencyKey: `homework-problem-session-complete:${match.id}`,
    retries: 1,
    // A JSON content-type with an EMPTY body is a Fastify 400 — send `{}`.
    body: {},
  });
  if (!done.ok) {
    logger.warn("homework problem-session completion failed (non-blocking)", {
      homeworkSessionId: input.homeworkSessionId,
      problemSessionId: match.id,
      status: done.status,
      error: done.error,
    });
    return "failed";
  }
  return "completed";
}
