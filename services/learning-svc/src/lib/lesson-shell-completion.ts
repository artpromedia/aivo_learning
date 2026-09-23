/**
 * P04 — durable lesson-shell completion: the two transaction hazards the
 * atomic completion claim (F05, b085d1ab) exposed.
 *
 * 1. A SWALLOWED statement failure POISONS the claim. PostgreSQL aborts the
 *    whole transaction on any failed statement: every later statement fails
 *    with SQLSTATE 25P02 and COMMIT cannot succeed. The completion route
 *    logged its two best-effort shell events (`scaffold_adjusted`,
 *    `lesson_completed`) through `logShellEvent`, whose try/catch swallows
 *    the error — on the transaction handle that turned an observability row
 *    into a 500 and a stranded lesson (session IN_PROGRESS, every answer
 *    committed, nothing claimed, never resumable because the shell state is
 *    already completed). Verified against real Postgres: a failing
 *    `scaffold_adjusted` insert made the NEXT statement
 *    (`adaptive_explainability_events`) fail and the route 500. Best-effort
 *    rows inside the claim therefore run in a SAVEPOINT (drizzle's nested
 *    transaction → postgres.js `savepoint()`, its own error scope): a failure
 *    rolls back to the savepoint only, and the claim with every durable
 *    effect still commits.
 *
 * 2. An aborted claim answered with Fastify's DEFAULT error body — the raw
 *    driver message (`Failed query: insert into … params: …`) — to the
 *    client and the logs. That leaks schema and parameter values, and gives
 *    the client nothing to act on: the mobile shell could not tell a
 *    retryable abort from a refusal, so it showed "We couldn't save your
 *    lesson" with no code (nightly 35815707186, android shard 1 / tablet).
 *    The route now answers a TYPED, retryable body carrying only the
 *    SQLSTATE and a correlation id, and logs the schema identity (relation /
 *    constraint names) — never values, never learner content.
 */
import { lessonShellEvents } from "@aivo/db";
import { createCounter, createLogger } from "@aivo/observability";

// The service logger, NOT request.log: learning-svc registers Fastify with
// `logger: false`, so request.log is silent and a failed completion used to
// leave no trace at all beyond the access line's status code.
const logger = createLogger("learning-svc:lesson-shell-completion");

/** Operator signal: aborted completion claims by SQLSTATE class (bounded cardinality). */
export const completionFailures = createCounter("learning_svc_lesson_completion_failures_total", ["sqlstate_class"]);
/** Best-effort shell events rolled back to their savepoint inside a claim. */
export const completionEventSkips = createCounter("learning_svc_lesson_completion_event_skips_total", ["event_type"]);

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

/** Best-effort shell event INSIDE a caller's transaction (see hazard 1). */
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
 * Record an aborted completion claim: schema identity + correlation id only
 * (never the driver message — it embeds SQL parameter values).
 */
export function recordCompletionFailure(input: {
  sessionId: string;
  correlationId: string;
  diagnostic: DbFailureDiagnostic;
}): void {
  completionFailures.increment(1, { sqlstate_class: input.diagnostic.sqlstateClass ?? "none" });
  logger.error(
    {
      event: "lesson_shell.complete_failed",
      sessionId: input.sessionId,
      correlationId: input.correlationId,
      ...input.diagnostic,
    },
    "lesson completion transaction aborted; nothing committed — the client retry replays it",
  );
}

export interface DbFailureDiagnostic {
  /** Five-character SQLSTATE (e.g. 23514), or null when the error is not a database error. */
  sqlstate: string | null;
  /** SQLSTATE class (first two characters: 23 integrity, 25 tx state, 40 rollback, 08 connection …). */
  sqlstateClass: string | null;
  /** Schema identity only — relation / constraint NAMES, never values. */
  relation: string | null;
  constraint: string | null;
}

const SQLSTATE_RE = /^[0-9A-Z]{5}$/;
const IDENT_RE = /^[a-z_][a-z0-9_$]{0,62}$/i;

/**
 * Pull the schema identity out of a driver error without its message or
 * parameters. Walks the `cause` chain (drizzle wraps the postgres.js error
 * in a DrizzleQueryError whose message embeds the SQL and its params).
 */
export function sanitizeDbFailure(err: unknown): DbFailureDiagnostic {
  let sqlstate: string | null = null;
  let relation: string | null = null;
  let constraint: string | null = null;
  let cur: unknown = err;
  for (let depth = 0; depth < 5 && cur && typeof cur === "object"; depth++) {
    const e = cur as Record<string, unknown>;
    if (!sqlstate && typeof e.code === "string" && SQLSTATE_RE.test(e.code)) sqlstate = e.code;
    if (!relation && typeof e.table_name === "string" && IDENT_RE.test(e.table_name)) relation = e.table_name;
    if (!constraint && typeof e.constraint_name === "string" && IDENT_RE.test(e.constraint_name)) {
      constraint = e.constraint_name;
    }
    cur = e.cause;
  }
  return { sqlstate, sqlstateClass: sqlstate ? sqlstate.slice(0, 2) : null, relation, constraint };
}

/** The typed, retryable body an aborted completion claim answers (see hazard 2). */
export function completionNotSavedBody(input: {
  sessionId: string;
  correlationId: string;
  sqlstate: string | null;
}): {
  error: "completion_not_saved";
  retryable: true;
  sessionId: string;
  correlationId: string;
  sqlstate: string | null;
} {
  return {
    error: "completion_not_saved",
    // Nothing was committed (the claim is one transaction), and every effect
    // is keyed deterministically — a retry replays the whole completion once.
    retryable: true,
    sessionId: input.sessionId,
    correlationId: input.correlationId,
    sqlstate: input.sqlstate,
  };
}
