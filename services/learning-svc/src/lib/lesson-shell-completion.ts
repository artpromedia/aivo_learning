/**
 * P04 — durable lesson-shell completion: typed, diagnosable failures and the
 * transaction hazards of the atomic completion claim (F05, b085d1ab).
 *
 * WHAT IS AND IS NOT ESTABLISHED (read before citing this file):
 *   Nightly 35815707186 (android shard 1 job 107041748628, hierarchy step
 *   250; tablet job 107051867848, whose JOB LOG only shows the failed
 *   assertion but whose debug artifact 10733934885 has the same state at
 *   hierarchy step 251) and the post-deploy run 35853001348 on 125545ab
 *   (android shard 1 job 107163001756) all show the finished lesson landing
 *   on lesson-root-error-recoverable within one Maestro lookup (≤ ~10 s) of
 *   the Next that finished it. The same walk PASSED on android shard 1 of
 *   nightly 35304423184 (Sept 18), before F05 was deployed (first staging
 *   deploys carrying it: 8e05499f / 504c1466, Sept 20). F05 turned the
 *   per-effect try/catches of the completion into ONE transaction, so the
 *   most parsimonious reading is that some effect that was already failing
 *   silently in staging now aborts the claim — but WHICH effect is NOT
 *   identified: the pre-P04 client dropped the server's answer, the job logs
 *   carry no HTTP status, and staging logs were not reachable. A replay of
 *   the mobile sequence against a real migrated Postgres — fixture-shaped
 *   brain/profile rows exactly as POST /api/__test__/brain-state and
 *   /baseline-profile write them, AIVO_MASTERY_MODEL_ENABLED=true as
 *   values-staging.yaml sets it, prior completed lessons, streak, badges,
 *   an agent session with decision traces, scaffold history, several
 *   same-day lanes — completes with 200 every time
 *   (tests/lesson-shell-p04-durable-completion.test.ts, "staging-shaped").
 *   The device ids then DID name the effect: android shard 1 of run
 *   36346918541 carried lesson-complete-error-stage-engagement with
 *   lesson-complete-error-sqlstate-23502 — the engagement rollup
 *   (learner_streaks / learner_milestones / learner_badges) was refused a
 *   NOT NULL column. 23502 names no CONSTRAINT, only a column, so the column
 *   now travels with the failure too (the relation stays in the log — the
 *   wire body names no table) and the rollup writes every column it owns
 *   instead of trusting the deployed DEFAULT. What this module makes true is
 *   that a failure names itself:
 *
 * 1. STAGE. The route records which effect it is running (`CompletionStage`,
 *    a closed vocabulary of operation names) when the claim aborts or the
 *    handler throws; it travels in the typed body, the log line and the
 *    metric label — operation names and schema identity only, never values.
 *
 * 2. RETRYABILITY FROM THE FAILURE, NOT A CONSTANT. Connection loss (08xxx,
 *    driver CONNECTION_* / socket codes), rollbacks (40xxx: serialization,
 *    deadlock), resource / operator conditions (53xxx, 57xxx incl. statement
 *    timeout, 55P03 lock-not-available) are TRANSIENT: the same request can
 *    succeed. Integrity / data / schema errors (23xxx, 22xxx, 42xxx, 25P02 …)
 *    and non-database exceptions are DETERMINISTIC: resending the same
 *    completion fails the same way until the server changes, so the body
 *    says `retryable: false` and the client stops hammering it (the server's
 *    unclaimed-completion sweeper claims it once a fix is deployed).
 *
 * 3. LATENT HAZARD, hardened (NOT the verified cause of the nightly):
 *    PostgreSQL aborts the whole transaction on any failed statement, and the
 *    claim used to log its two best-effort shell events (`scaffold_adjusted`,
 *    `lesson_completed`) through a swallowing helper ON the transaction
 *    handle — a failing observability row would poison the claim (25P02)
 *    and strand the finished lesson. No constraint those inserts can violate
 *    exists today (lesson_shell_events has only NOT NULL columns, a PK and a
 *    partial unique index; both inserts are onConflictDoNothing); the tests
 *    inject the failure with a NOT VALID check constraint. They now run in a
 *    SAVEPOINT (drizzle nested transaction → postgres.js savepoint), so such
 *    a failure rolls back to the savepoint only.
 *
 * 4. An aborted claim used to answer Fastify's DEFAULT error body — the raw
 *    driver message (`Failed query: insert into … params: …`) — leaking
 *    schema and parameter values and giving the client nothing to act on.
 */
import { lessonShellEvents } from "@aivo/db";
import { createCounter, createLogger } from "@aivo/observability";

// The service logger, NOT request.log: learning-svc registers Fastify with
// `logger: false`, so request.log is silent and a failed completion used to
// leave no trace at all beyond the access line's status code.
const logger = createLogger("learning-svc:lesson-shell-completion");

/** Operator signal: failed completions by SQLSTATE class, failure class and stage (all bounded). */
export const completionFailures = createCounter("learning_svc_lesson_completion_failures_total", [
  "sqlstate_class",
  "failure_class",
  "stage",
]);
/** Best-effort shell events rolled back to their savepoint inside a claim. */
export const completionEventSkips = createCounter("learning_svc_lesson_completion_event_skips_total", ["event_type"]);

/**
 * Every effect the completion route runs, as a closed vocabulary of
 * operation names. The route stamps the one it is running; a failure reports
 * it (body, log, metric, device hierarchy id) so the first actual failure
 * names its effect without anyone reading a stack trace.
 */
export const COMPLETION_STAGES = [
  "load_session",
  "build_summary",
  "usage_reconcile",
  "read_context",
  "claim",
  "brain_fold",
  "policy_outcome",
  "web_mastery",
  "mastery_signals",
  "mastery_observations",
  "prek_observations",
  "scaffold_command",
  "scaffold_explainability",
  "mastery_evidence",
  "plan_closure",
  "placement_probe",
  "engagement",
  "lesson_completed_event",
  "session_summary",
  "completed_event",
  "commit",
  "post_claim",
] as const;
export type CompletionStage = (typeof COMPLETION_STAGES)[number];

const STAGE_SET = new Set<string>(COMPLETION_STAGES);
/** A stage name from the closed vocabulary, or null (never free text). */
export function completionStage(value: unknown): CompletionStage | null {
  return typeof value === "string" && STAGE_SET.has(value) ? (value as CompletionStage) : null;
}

export interface ShellEventRow {
  sessionId: string;
  tenantId: string;
  learnerId: string;
  tutorSlug: string;
  eventType: string;
  stepId?: string | null;
  payload?: Record<string, unknown>;
  clientEventId?: string | null;
}

/** Best-effort shell event INSIDE a caller's transaction (see hazard 3). */
export async function logShellEventInTransaction(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tx: any,
  row: ShellEventRow,
): Promise<boolean> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await tx.transaction(async (sp: any) => {
      await sp
        .insert(lessonShellEvents)
        .values({
          lessonSessionId: row.sessionId,
          tenantId: row.tenantId,
          learnerId: row.learnerId,
          tutorSlug: row.tutorSlug,
          eventType: row.eventType,
          stepId: row.stepId ?? null,
          payload: row.payload ?? {},
          clientEventId: row.clientEventId ?? null,
        })
        .onConflictDoNothing();
    });
    return true;
  } catch (err) {
    completionEventSkips.increment(1, { event_type: row.eventType });
    logger.warn(
      {
        event: "lesson_shell.event_write_skipped",
        sessionId: row.sessionId,
        eventType: row.eventType,
        ...sanitizeDbFailure(err),
      },
      "best-effort shell event rolled back to its savepoint; the completion claim is unaffected",
    );
    return false;
  }
}

/**
 * Record a failed completion: schema identity, operation name and
 * correlation id only (never the driver message — it embeds SQL parameter
 * values — and never learner content).
 */
export function recordCompletionFailure(input: {
  sessionId: string;
  correlationId: string;
  diagnostic: DbFailureDiagnostic;
  stage: CompletionStage | null;
}): CompletionFailureClassification {
  const classification = classifyCompletionFailure(input.diagnostic);
  completionFailures.increment(1, {
    sqlstate_class: input.diagnostic.sqlstateClass ?? "none",
    failure_class: classification.failureClass,
    stage: input.stage ?? "unknown",
  });
  logger.error(
    {
      event: "lesson_shell.complete_failed",
      sessionId: input.sessionId,
      correlationId: input.correlationId,
      stage: input.stage,
      failureClass: classification.failureClass,
      retryable: classification.retryable,
      ...input.diagnostic,
    },
    "lesson completion failed; nothing was claimed — failureClass/stage say whether a resend can succeed",
  );
  return classification;
}

export interface DbFailureDiagnostic {
  /** Five-character SQLSTATE (e.g. 23514), or null when the error is not a database error. */
  sqlstate: string | null;
  /** SQLSTATE class (first two characters: 23 integrity, 25 tx state, 40 rollback, 08 connection …). */
  sqlstateClass: string | null;
  /** Schema identity only — relation / column / constraint NAMES, never values. */
  relation: string | null;
  column: string | null;
  constraint: string | null;
  /** Driver / socket failure code from a closed allowlist (CONNECTION_CLOSED, ECONNRESET …), else null. */
  driverCode: string | null;
  /** The error's class name (TypeError, PostgresError …) — a type, never a message. */
  errorName: string | null;
}

const SQLSTATE_RE = /^[0-9A-Z]{5}$/;
const IDENT_RE = /^[a-z_][a-z0-9_$]{0,62}$/i;
const ERROR_NAME_RE = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;

/**
 * postgres.js connection-level codes and Node socket codes: the request never
 * got a database answer, so resending the same completion can succeed.
 */
export const TRANSIENT_DRIVER_CODES: ReadonlySet<string> = new Set([
  "CONNECTION_CLOSED",
  "CONNECTION_ENDED",
  "CONNECTION_DESTROYED",
  "CONNECT_TIMEOUT",
  "ECONNRESET",
  "ECONNREFUSED",
  "ETIMEDOUT",
  "EPIPE",
  "EAI_AGAIN",
]);

/**
 * Pull the schema identity out of an error without its message or
 * parameters. Walks the `cause` chain (drizzle wraps the postgres.js error
 * in a DrizzleQueryError whose message embeds the SQL and its params).
 */
export function sanitizeDbFailure(err: unknown): DbFailureDiagnostic {
  let sqlstate: string | null = null;
  let relation: string | null = null;
  let column: string | null = null;
  let constraint: string | null = null;
  let driverCode: string | null = null;
  let errorName: string | null = null;
  let cur: unknown = err;
  for (let depth = 0; depth < 5 && cur && typeof cur === "object"; depth++) {
    const e = cur as Record<string, unknown>;
    if (!sqlstate && typeof e.code === "string" && SQLSTATE_RE.test(e.code)) sqlstate = e.code;
    if (!driverCode && typeof e.code === "string" && TRANSIENT_DRIVER_CODES.has(e.code)) driverCode = e.code;
    if (!relation && typeof e.table_name === "string" && IDENT_RE.test(e.table_name)) relation = e.table_name;
    // 23502 (NOT NULL) names no constraint — only its column does, and
    // without it a failed completion says which effect but not which write.
    if (!column && typeof e.column_name === "string" && IDENT_RE.test(e.column_name)) column = e.column_name;
    if (!constraint && typeof e.constraint_name === "string" && IDENT_RE.test(e.constraint_name)) {
      constraint = e.constraint_name;
    }
    // The innermost named error is the most specific type (PostgresError
    // under DrizzleQueryError); a TypeError has no cause and names itself.
    const name = typeof e.name === "string" ? e.name : (cur as { constructor?: { name?: unknown } }).constructor?.name;
    if (typeof name === "string" && ERROR_NAME_RE.test(name) && name !== "Object") errorName = name;
    cur = e.cause;
  }
  return {
    sqlstate,
    sqlstateClass: sqlstate ? sqlstate.slice(0, 2) : null,
    relation,
    column,
    constraint,
    driverCode,
    errorName,
  };
}

/** transient — a resend can succeed; integrity — the database refused data/schema; internal — not a database error. */
export type CompletionFailureClass = "transient" | "integrity" | "internal";

export interface CompletionFailureClassification {
  failureClass: CompletionFailureClass;
  retryable: boolean;
}

/** SQLSTATE classes whose failures a resend of the same completion can survive. */
const TRANSIENT_SQLSTATE_CLASSES: ReadonlySet<string> = new Set(["08", "40", "53", "57", "58"]);
/** Individually transient SQLSTATEs outside those classes (lock not available, object in use). */
const TRANSIENT_SQLSTATES: ReadonlySet<string> = new Set(["55P03", "55006"]);

export function classifyCompletionFailure(d: DbFailureDiagnostic): CompletionFailureClassification {
  if (d.sqlstate && (TRANSIENT_SQLSTATE_CLASSES.has(d.sqlstate.slice(0, 2)) || TRANSIENT_SQLSTATES.has(d.sqlstate))) {
    return { failureClass: "transient", retryable: true };
  }
  if (!d.sqlstate && d.driverCode) return { failureClass: "transient", retryable: true };
  if (d.sqlstate) return { failureClass: "integrity", retryable: false };
  return { failureClass: "internal", retryable: false };
}

/** The typed body a failed completion answers (never the driver message). */
export function completionNotSavedBody(input: {
  sessionId: string;
  correlationId: string;
  diagnostic: DbFailureDiagnostic;
  stage: CompletionStage | null;
}): {
  error: "completion_not_saved";
  retryable: boolean;
  failureClass: CompletionFailureClass;
  stage: CompletionStage | null;
  sessionId: string;
  correlationId: string;
  sqlstate: string | null;
  column: string | null;
  constraint: string | null;
} {
  const { failureClass, retryable } = classifyCompletionFailure(input.diagnostic);
  return {
    error: "completion_not_saved",
    // Nothing was committed (the claim is one transaction) and every effect
    // is keyed deterministically, so a resend is always SAFE; `retryable`
    // says whether it can SUCCEED without a server change.
    retryable,
    failureClass,
    stage: input.stage,
    sessionId: input.sessionId,
    correlationId: input.correlationId,
    sqlstate: input.diagnostic.sqlstate,
    // A column NAME, never a value: 23502 names no constraint, so the
    // sqlstate alone leaves the device evidence one hop short of the cause.
    // The RELATION stays server-side (log only) — the wire body names no
    // table, and `stage` already scopes the failure to a known effect.
    column: input.diagnostic.column,
    constraint: input.diagnostic.constraint,
  };
}
