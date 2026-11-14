/**
 * P04 — the completion RECEIPT of one lesson-shell session: a read-only,
 * content-free projection of what the completion left behind, so device
 * certification can check "durable completion → parent-visible progress,
 * exactly once" against the SERVER (not against a screen) without database
 * access.
 *
 * Counts and identifiers only — never learner answers, summaries, prompts
 * or free text. The expected outbox keys are the completion path's own
 * deterministic idempotency keys (completion-reconciler expectedOutboxKeys),
 * so "present exactly once" is checked key by key; the outbox's unique
 * index (uq_adaptive_outbox_idem) makes a duplicate row impossible, so the
 * outbox check is about PRESENCE.
 *
 * exactlyOnce — no effect landed more than once (summary, policy outcome,
 *   engagement milestone, lesson_completed event, usage commit, mastery
 *   evidence per skill);
 * complete — the session is COMPLETED and every once-only effect landed
 *   exactly once (the lesson_completed row is best-effort by design, so it
 *   is allowed to be absent but never duplicated) and no expected outbox
 *   key is missing.
 * delivery — B11: the HONEST freshness of the completion's downstream hops.
 *   Presence of an outbox row is not delivery: the row is `pending` until
 *   the drain worker's authenticated call succeeded (`delivered`), `failed`
 *   while it retries with backoff (`retrying`), or `dead_letter` once the
 *   bounded attempts are exhausted or the owner refused it. The completion
 *   response carries the same block so no client renders a pending hop as
 *   landed.
 */
import { and, asc, eq, sql } from "drizzle-orm";
import { adaptiveEventOutbox } from "@aivo/db";
import type { LessonShellState } from "@aivo/lesson-shell";
import { completionEvidenceCounts, expectedOutboxKeys } from "./completion-reconciler.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DbLike = any;

/** Closed vocabulary for the state of a session's downstream hops. */
export type OutboxDeliveryState = "none" | "pending" | "retrying" | "dead_letter" | "delivered";

export interface OutboxDeliveryRowFreshness {
  key: string;
  eventType: string;
  audience: string;
  /** adaptive_event_outbox.status: pending | delivering | failed | delivered | dead_letter */
  status: string;
  attempts: number;
  maxAttempts: number;
  deliveredAt: string | null;
  nextAttemptAt: string | null;
  /** Closed error class of the last failure (http_<status>, network, unroutable, …), never a body. */
  lastErrorClass: string | null;
}

export interface OutboxDeliveryFreshness {
  state: OutboxDeliveryState;
  rows: number;
  delivered: number;
  pending: number;
  retrying: number;
  deadLetter: number;
  outbox: OutboxDeliveryRowFreshness[];
}

function errorClassOf(lastError: unknown): string | null {
  if (typeof lastError !== "string" || lastError.length === 0) return null;
  const http = lastError.match(/^(?:comms_)?http_(\d{3})/);
  if (http) return `http_${http[1]}`;
  if (lastError.startsWith("unroutable_audience")) return "unroutable";
  if (/_unset$/.test(lastError)) return "misconfigured";
  if (/fetch failed|ECONN|ENOTFOUND|abort|timeout/i.test(lastError)) return "network";
  return "other";
}

/**
 * Every learning-svc outbox row this session produced (aggregate_id = the
 * session), with its delivery status — the completion's mastery signals and
 * observations, the brain fold and scaffold commands, the lesson-completed
 * award and LMS events, the serve-provenance event. Counts and closed codes
 * only.
 */
export async function outboxDeliveryFreshness(db: DbLike, sessionId: string): Promise<OutboxDeliveryFreshness> {
  // Typed builder (not raw SQL): the completion route's unit harness fakes
  // the drizzle select chain, and the same read must work on it and on the
  // real pool alike.
  const rows = (await db
    .select({
      idempotencyKey: adaptiveEventOutbox.idempotencyKey,
      eventType: adaptiveEventOutbox.eventType,
      audience: adaptiveEventOutbox.audience,
      status: adaptiveEventOutbox.status,
      attempts: adaptiveEventOutbox.attempts,
      maxAttempts: adaptiveEventOutbox.maxAttempts,
      deliveredAt: adaptiveEventOutbox.deliveredAt,
      nextAttemptAt: adaptiveEventOutbox.nextAttemptAt,
      lastError: adaptiveEventOutbox.lastError,
    })
    .from(adaptiveEventOutbox)
    .where(and(eq(adaptiveEventOutbox.sourceService, "learning-svc"), eq(adaptiveEventOutbox.aggregateId, sessionId)))
    .orderBy(asc(adaptiveEventOutbox.createdAt), asc(adaptiveEventOutbox.idempotencyKey))) as Array<Record<string, unknown>>;
  const outbox: OutboxDeliveryRowFreshness[] = rows.map((r) => ({
    key: String(r.idempotencyKey),
    eventType: String(r.eventType),
    audience: String(r.audience),
    status: String(r.status),
    attempts: Number(r.attempts ?? 0),
    maxAttempts: Number(r.maxAttempts ?? 0),
    deliveredAt: r.deliveredAt ? new Date(r.deliveredAt as string | Date).toISOString() : null,
    nextAttemptAt: r.nextAttemptAt ? new Date(r.nextAttemptAt as string | Date).toISOString() : null,
    lastErrorClass: errorClassOf(r.lastError),
  }));
  const delivered = outbox.filter((r) => r.status === "delivered").length;
  const retrying = outbox.filter((r) => r.status === "failed").length;
  const deadLetter = outbox.filter((r) => r.status === "dead_letter").length;
  const pending = outbox.filter((r) => r.status === "pending" || r.status === "delivering").length;
  const state: OutboxDeliveryState =
    outbox.length === 0 ? "none" : deadLetter > 0 ? "dead_letter" : retrying > 0 ? "retrying" : pending > 0 ? "pending" : "delivered";
  return { state, rows: outbox.length, delivered, pending, retrying, deadLetter, outbox };
}

export interface CompletionReceipt {
  sessionId: string;
  learnerId: string;
  status: string;
  /** The server's claim time, or null while unclaimed. */
  completedAt: string | null;
  /** The learner reached the final verdict (shell state stamped completed). */
  finishedAllSteps: boolean;
  counts: {
    summaries: number;
    policyOutcomes: number;
    milestones: number;
    completedEvents: number;
    usageCommits: number;
    evidenceRows: number;
    evidenceDuplicateSkills: number;
  };
  outbox: { expected: number; present: number; missing: string[] };
  /** B11: delivery freshness of every outbox hop this session produced. */
  delivery: OutboxDeliveryFreshness;
  exactlyOnce: boolean;
  complete: boolean;
  /** Closed-vocabulary problem codes (never free text). */
  problems: string[];
}

function rowsOf(res: unknown): Array<Record<string, unknown>> {
  const r = res as { rows?: unknown };
  return (Array.isArray(r) ? r : Array.isArray(r?.rows) ? r.rows : []) as Array<Record<string, unknown>>;
}

async function countOf(db: DbLike, query: ReturnType<typeof sql>): Promise<number> {
  const rows = rowsOf(await db.execute(query));
  return Number(rows[0]?.n ?? 0);
}

/** Null when the session does not exist or is not a lesson-shell session. */
export async function completionReceipt(db: DbLike, sessionId: string): Promise<CompletionReceipt | null> {
  const [row] = rowsOf(
    await db.execute(sql`
      select id, learner_id, subject, status, completed_at, session_data -> 'lessonShell' as shell
        from lesson_sessions where id = ${sessionId}`),
  );
  if (!row || !row.shell) return null;
  const shell = row.shell as {
    state?: LessonShellState;
    lesson?: { skillCode: string; steps: unknown[] };
    templateId?: string;
    graphSkillIds?: string[] | null;
    evidenceRole?: "graph" | "practice_only" | null;
  };
  const state = shell.state;
  const learnerId = String(row.learner_id);

  const summaries = await countOf(db, sql`select count(*)::int as n from lesson_session_summaries where lesson_session_id = ${sessionId}`);
  const policyOutcomes = await countOf(
    db,
    sql`select count(*)::int as n from adaptive_policy_outcomes where lesson_session_id = ${sessionId} and outcome_kind = 'completed'`,
  );
  const milestones = await countOf(
    db,
    sql`select count(*)::int as n from learner_milestones where learner_id = ${learnerId} and type = 'lesson_completed' and metadata ->> 'sessionId' = ${sessionId}`,
  );
  const completedEvents = await countOf(
    db,
    sql`select count(*)::int as n from lesson_shell_events where lesson_session_id = ${sessionId} and event_type = 'lesson_completed'`,
  );
  const usageCommits = await countOf(
    db,
    sql`select count(*)::int as n from learning_usage_events e join learning_usage_sessions s on s.id = e.session_id
          where s.lesson_session_id = ${sessionId} and e.kind = 'commit'`,
  );
  const evidenceRows = await countOf(db, sql`select count(*)::int as n from adaptive_mastery_evidence where lesson_session_id = ${sessionId}`);
  const evidenceDuplicateSkills = await countOf(
    db,
    sql`select count(*)::int as n from (select skill_id from adaptive_mastery_evidence where lesson_session_id = ${sessionId}
          group by skill_id having count(*) > 1) d`,
  );

  const status = String(row.status);
  const claimed = status === "COMPLETED";
  // The SAME evidence facts (graded / independent / practice_only) the route
  // and the reconciler derive — the expected keys can never disagree.
  const evidence =
    state?.outcomes && shell.lesson
      ? completionEvidenceCounts({ state, lesson: shell.lesson, templateId: shell.templateId, graphSkillIds: shell.graphSkillIds, evidenceRole: shell.evidenceRole })
      : { graded: 0, independent: 0, practiceOnly: false };
  const expected = claimed ? expectedOutboxKeys({ id: sessionId, learnerId, subject: String(row.subject) }, evidence) : [];
  const delivery = await outboxDeliveryFreshness(db, sessionId);
  const presentRows =
    expected.length > 0
      ? rowsOf(
          await db.execute(
            sql`select idempotency_key as k from adaptive_event_outbox where idempotency_key in (${sql.join(
              expected.map((k) => sql`${k}`),
              sql`, `,
            )})`,
          ),
        )
      : [];
  const present = new Set(presentRows.map((r) => String(r.k)));
  const missing = expected.filter((k) => !present.has(k));

  const problems: string[] = [];
  if (!claimed) problems.push("not_claimed");
  if (summaries > 1) problems.push("duplicate_summary");
  if (policyOutcomes > 1) problems.push("duplicate_policy_outcome");
  if (milestones > 1) problems.push("duplicate_milestone");
  if (completedEvents > 1) problems.push("duplicate_completed_event");
  if (usageCommits > 1) problems.push("duplicate_usage_commit");
  if (evidenceDuplicateSkills > 0) problems.push("duplicate_mastery_evidence");
  const exactlyOnce = problems.every((p) => !p.startsWith("duplicate_"));
  if (claimed && summaries === 0) problems.push("missing_summary");
  if (claimed && policyOutcomes === 0) problems.push("missing_policy_outcome");
  if (claimed && milestones === 0) problems.push("missing_milestone");
  if (missing.length > 0) problems.push("missing_outbox_rows");

  return {
    sessionId,
    learnerId,
    status,
    completedAt: row.completed_at ? new Date(row.completed_at as string).toISOString() : null,
    finishedAllSteps: Boolean(state?.completedAt),
    counts: { summaries, policyOutcomes, milestones, completedEvents, usageCommits, evidenceRows, evidenceDuplicateSkills },
    outbox: { expected: expected.length, present: expected.length - missing.length, missing },
    delivery,
    exactlyOnce,
    complete: exactlyOnce && problems.length === 0,
    problems,
  };
}
