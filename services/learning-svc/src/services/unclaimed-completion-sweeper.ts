/**
 * P04 — server-side claim of FINISHED-BUT-UNCLAIMED lesson-shell sessions.
 *
 * A lesson whose final answer the server already verified (the shell state
 * is stamped `completedAt` by the answer route) but whose completion claim
 * never committed stays IN_PROGRESS: the device was killed or signed out
 * with the claim queued, the learner left the "still saving" card, or the
 * claim aborted server-side. Such a session is not resumable (its shell
 * state is completed), so nothing on the device can ever bring it back —
 * the parent never sees the lesson and none of its effects land.
 *
 * This sweeper finishes those claims ON THE SERVER, through the SAME route
 * the client calls (an in-process inject with the internal service
 * identity), so there is exactly ONE completion implementation: the same
 * atomic claim, the same deterministic idempotency keys, the same typed
 * failures. A live device completion racing the sweeper is harmless — the
 * claim is `status <> COMPLETED`-guarded and every effect keyed — and a
 * deterministic failure is simply reported again (typed, with its stage)
 * until a fix is deployed. Candidates are picked in random order so a few
 * permanently failing sessions can never starve the rest.
 *
 * Only sessions whose final verdict is older than `graceMinutes` are
 * touched, leaving the device's own completion (and its retry ladder) time
 * to land first. Identifiers and status codes only in the log.
 */
import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DbLike = any;

interface LogLike {
  info: (obj: object, msg?: string) => void;
  warn: (obj: object, msg?: string) => void;
}

export interface UnclaimedSweepOptions {
  /** Leave a finished lesson this long for the device's own completion. Default 15 min. */
  graceMinutes?: number;
  /** Only sessions finished within this window. Default 14 days. */
  windowHours?: number;
  /** Max sessions per pass. Default 25. */
  limit?: number;
  /** Restrict the pass to one tenant (operator re-drive / tests). */
  tenantId?: string;
  now?: Date;
}

export interface UnclaimedSweepStats {
  scanned: number;
  claimed: number;
  /** The route answered a typed failure (reported with its stage by the route itself). */
  failed: number;
  /** The route refused the session (404/409/403) — not a completion candidate. */
  refused: number;
}

/** The internal identity the sweeper presents (requireLearnerAccess's internal path). */
export const SWEEPER_SERVICE_NAME = "learning-svc:unclaimed-completion-sweeper";

function rowsOf(res: unknown): Array<Record<string, unknown>> {
  const r = res as { rows?: unknown };
  return (Array.isArray(r) ? r : Array.isArray(r?.rows) ? r.rows : []) as Array<Record<string, unknown>>;
}

/** IN_PROGRESS lesson-shell sessions whose final verdict landed within the window but before the grace cut-off. */
export async function findUnclaimedFinishedSessions(
  db: DbLike,
  opts: UnclaimedSweepOptions = {},
): Promise<string[]> {
  const now = opts.now ?? new Date();
  const graceCut = new Date(now.getTime() - (opts.graceMinutes ?? 15) * 60_000).toISOString();
  const windowCut = new Date(now.getTime() - (opts.windowHours ?? 14 * 24) * 3_600_000).toISOString();
  const rows = rowsOf(
    await db.execute(sql`
      select id from lesson_sessions
       where status = 'IN_PROGRESS'
         and session_data -> 'lessonShell' -> 'state' ->> 'completedAt' is not null
         and (session_data -> 'lessonShell' -> 'state' ->> 'completedAt')::timestamptz < ${graceCut}::timestamptz
         and (session_data -> 'lessonShell' -> 'state' ->> 'completedAt')::timestamptz >= ${windowCut}::timestamptz
         ${opts.tenantId ? sql`and tenant_id = ${opts.tenantId}::uuid` : sql``}
       order by random()
       limit ${opts.limit ?? 25}`),
  );
  return rows.map((r) => String(r.id));
}

export async function claimUnclaimedFinishedSessionsOnce(
  app: FastifyInstance,
  db: DbLike,
  log: LogLike,
  opts: UnclaimedSweepOptions = {},
): Promise<UnclaimedSweepStats> {
  const ids = await findUnclaimedFinishedSessions(db, opts);
  const stats: UnclaimedSweepStats = { scanned: ids.length, claimed: 0, failed: 0, refused: 0 };
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  for (const sessionId of ids) {
    const res = await app.inject({
      method: "POST",
      url: `/api/learning/lesson-shell/${encodeURIComponent(sessionId)}/complete`,
      headers: {
        "x-internal-service": SWEEPER_SERVICE_NAME,
        ...(token ? { "x-service-token": token } : {}),
        "content-type": "application/json",
      },
      payload: {},
    });
    if (res.statusCode === 200) stats.claimed += 1;
    else if (res.statusCode >= 500) stats.failed += 1;
    else stats.refused += 1;
    log[res.statusCode === 200 ? "info" : "warn"](
      { event: "lesson_shell.unclaimed_completion_swept", sessionId, statusCode: res.statusCode },
      res.statusCode === 200
        ? "finished-but-unclaimed lesson claimed by the server"
        : "finished-but-unclaimed lesson could not be claimed this pass",
    );
  }
  return stats;
}
