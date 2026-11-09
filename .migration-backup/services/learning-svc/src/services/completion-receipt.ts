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
 */
import { sql } from "drizzle-orm";
import { splitIndependentEvidence, type LessonShellState } from "@aivo/lesson-shell";
import { expectedOutboxKeys } from "./completion-reconciler.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DbLike = any;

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
  const shell = row.shell as { state?: LessonShellState };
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
  const graded = state?.outcomes ? splitIndependentEvidence(state.outcomes).independent.length : 0;
  const expected = claimed ? expectedOutboxKeys({ id: sessionId, learnerId, subject: String(row.subject) }, graded) : [];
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
    exactlyOnce,
    complete: exactlyOnce && problems.length === 0,
    problems,
  };
}
