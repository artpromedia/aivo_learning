/**
 * Durable, multi-replica-safe invite rate limiting (invite-flows hardening).
 *
 * Replaces the process-local `Map` token buckets that previously guarded the
 * collaboration invite endpoints — a per-process Map gives no protection once
 * family-svc runs more than one replica (an attacker just spreads invites
 * across pods), and its state evaporates on every restart. The buckets now
 * live in Postgres (`invite_rate_limits`, one row per `(scope, subject)`
 * window), so the limits hold cluster-wide and survive restarts. Same design
 * as billing-svc's coupon-redeem limiter (`billing_rate_limits`).
 *
 * Windows are fixed (not rolling): hourly and daily windows are two separate
 * rows, distinguished by a `:h` / `:d` scope suffix. The whole
 * check-and-increment for all windows is a single atomic multi-row
 * `INSERT … ON CONFLICT DO UPDATE … RETURNING`, so concurrent requests can't
 * race past the limit — two parallel calls both increment; at most one of
 * them observes `count <= limit` for the final slot.
 *
 * Denied attempts still count (they increment the row but never extend the
 * window), which is standard attempt-counting semantics and keeps the SQL a
 * single statement.
 *
 * Limits (unchanged from the in-memory implementation):
 *   per user   10/hour,  50/day   — a compromised account blasting addresses
 *   per tenant 30/hour, 200/day   — sits above the per-user caps so a single
 *                                   account trips the user guard first, but a
 *                                   tenant with many accounts can't
 *                                   collectively exceed these.
 */
import { sql } from "drizzle-orm";
import { createLogger } from "@aivo/observability";

const logger = createLogger("family-svc.invite-rate-limit");

export const INVITE_RATE_HOUR_LIMIT = 10;
export const INVITE_RATE_DAY_LIMIT = 50;
export const TENANT_INVITE_RATE_HOUR_LIMIT = 30;
export const TENANT_INVITE_RATE_DAY_LIMIT = 200;
export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

/** Scope prefixes — the `:h` / `:d` window suffix is appended per row. */
export const USER_INVITE_SCOPE = "family_invite";
export const TENANT_INVITE_SCOPE = "family_invite_tenant";

/** Expired rows older than this are eligible for the opportunistic sweep. */
const SWEEP_RETENTION_MS = 7 * DAY_MS;
/** Roughly 1-in-N limiter calls also runs the expiry sweep. */
const SWEEP_SAMPLE_RATE = 50;

export type InviteRateLimitResult =
  | { ok: true }
  | { ok: false; window: "hour" | "day"; scope: "user" | "tenant"; retryAfterMs: number };

/** Minimal drizzle handle — anything with `.execute(sql…)` (db or tx). */
export type DbExecutor = { execute: (q: ReturnType<typeof sql>) => Promise<unknown> };

interface BucketSpec {
  scope: string;
  subject: string;
  limit: number;
  windowMs: number;
  window: "hour" | "day";
  kind: "user" | "tenant";
}

export interface BucketState {
  count: number;
  resetAt: Date;
  limit: number;
  window: "hour" | "day";
  kind: "user" | "tenant";
}

/**
 * Pure window math, kept separate so it can be unit-tested without a
 * database: given the post-increment state of each bucket (in guard order —
 * user:hour, user:day, tenant:hour, tenant:day), report the first exceeded
 * bucket. `count` is the value AFTER this attempt was counted, so the
 * attempt is allowed while `count <= limit`.
 */
export function evaluateInviteBuckets(
  buckets: BucketState[],
  nowMs: number,
): InviteRateLimitResult {
  for (const b of buckets) {
    if (b.count > b.limit) {
      return {
        ok: false,
        window: b.window,
        scope: b.kind,
        retryAfterMs: Math.max(0, b.resetAt.getTime() - nowMs),
      };
    }
  }
  return { ok: true };
}

type Rows = { rows?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>;

function toRows(result: unknown): Array<Record<string, unknown>> {
  const r = result as Rows;
  return Array.isArray(r) ? r : (r.rows ?? []);
}

/**
 * Atomically count one attempt against every bucket and return each bucket's
 * post-increment state. A row whose window has expired (`reset_at <= now`)
 * restarts at count=1 with a fresh window; otherwise it increments in place.
 * All buckets are written by ONE multi-row upsert so the operation is atomic
 * per row and cheap (single round trip).
 *
 * `now` is injectable for tests; production callers omit it.
 */
async function consumeBuckets(
  db: DbExecutor,
  specs: BucketSpec[],
  now: Date,
): Promise<BucketState[]> {
  // Timestamps travel as ISO strings (raw-execute params carry no column
  // type info, and postgres.js refuses bare Date instances), and reset_at is
  // computed in JS rather than via make_interval(secs => $n) so no named-arg
  // call has to type-resolve a bound parameter.
  const nowIso = now.toISOString();
  const values = specs.map(
    (s) =>
      sql`(${s.scope}, ${s.subject}, 1, ${nowIso}::timestamptz, ${new Date(now.getTime() + s.windowMs).toISOString()}::timestamptz)`,
  );
  const result = await db.execute(sql`
    INSERT INTO invite_rate_limits AS rl (scope, subject, count, window_start, reset_at)
    VALUES ${sql.join(values, sql`, `)}
    ON CONFLICT (scope, subject) DO UPDATE SET
      count = CASE WHEN rl.reset_at <= ${nowIso}::timestamptz THEN 1 ELSE rl.count + 1 END,
      window_start = CASE WHEN rl.reset_at <= ${nowIso}::timestamptz THEN excluded.window_start ELSE rl.window_start END,
      reset_at = CASE WHEN rl.reset_at <= ${nowIso}::timestamptz THEN excluded.reset_at ELSE rl.reset_at END
    RETURNING scope, subject, count, reset_at
  `);
  const rows = toRows(result);
  return specs.map((s) => {
    const row = rows.find((r) => r.scope === s.scope && r.subject === s.subject);
    return {
      count: Number(row?.count ?? 1),
      resetAt: row?.reset_at instanceof Date ? row.reset_at : new Date(String(row?.reset_at ?? now)),
      limit: s.limit,
      window: s.window,
      kind: s.kind,
    };
  });
}

/**
 * Durable replacement for the old in-memory `checkInviteRateLimit`. Same
 * result contract ({ok} | {ok:false, window, scope, retryAfterMs}); now async
 * and backed by Postgres so the limits hold across replicas and restarts.
 *
 * Also opportunistically sweeps long-expired rows (~1-in-50 calls) so the
 * table doesn't accumulate dead buckets — see sweepExpiredInviteRateLimits.
 */
export async function checkInviteRateLimit(
  db: DbExecutor,
  inviterId: string,
  tenantId?: string | null,
  now: Date = new Date(),
): Promise<InviteRateLimitResult> {
  const specs: BucketSpec[] = [
    {
      scope: `${USER_INVITE_SCOPE}:h`,
      subject: inviterId,
      limit: INVITE_RATE_HOUR_LIMIT,
      windowMs: HOUR_MS,
      window: "hour",
      kind: "user",
    },
    {
      scope: `${USER_INVITE_SCOPE}:d`,
      subject: inviterId,
      limit: INVITE_RATE_DAY_LIMIT,
      windowMs: DAY_MS,
      window: "day",
      kind: "user",
    },
  ];
  if (tenantId) {
    specs.push(
      {
        scope: `${TENANT_INVITE_SCOPE}:h`,
        subject: tenantId,
        limit: TENANT_INVITE_RATE_HOUR_LIMIT,
        windowMs: HOUR_MS,
        window: "hour",
        kind: "tenant",
      },
      {
        scope: `${TENANT_INVITE_SCOPE}:d`,
        subject: tenantId,
        limit: TENANT_INVITE_RATE_DAY_LIMIT,
        windowMs: DAY_MS,
        window: "day",
        kind: "tenant",
      },
    );
  }
  const buckets = await consumeBuckets(db, specs, now);
  await maybeSweepExpired(db, now);
  return evaluateInviteBuckets(buckets, now.getTime());
}

/**
 * Delete buckets whose window expired more than 7 days ago. Cheap thanks to
 * the `invite_rate_limits_reset_idx` index; called opportunistically from
 * checkInviteRateLimit (~1-in-50) so no scheduler is needed.
 */
export async function sweepExpiredInviteRateLimits(
  db: DbExecutor,
  now: Date = new Date(),
): Promise<void> {
  await db.execute(
    sql`DELETE FROM invite_rate_limits WHERE reset_at < ${new Date(now.getTime() - SWEEP_RETENTION_MS).toISOString()}::timestamptz`,
  );
}

async function maybeSweepExpired(db: DbExecutor, now: Date): Promise<void> {
  if (Math.floor(Math.random() * SWEEP_SAMPLE_RATE) !== 0) return;
  try {
    await sweepExpiredInviteRateLimits(db, now);
  } catch (err) {
    // Best-effort housekeeping — never fail the invite because of it.
    logger.warn({ err: String(err) }, "invite rate-limit sweep failed");
  }
}

/**
 * Test helper: clear the buckets for the SUBJECTS A TEST OWNS so suites that
 * assert exact 429 boundaries start from a clean slate. No-op without a db
 * handle (the pure window-math tests don't need one).
 *
 * `subjects` is mandatory when a db is passed. This helper used to wipe every
 * `family_invite%` row, and because `node --test` runs test FILES in parallel
 * processes against the same database, that wipe landed in the middle of
 * another file's counting loop: invite-hygiene's "11th create is 429" saw its
 * counter restart mid-loop and the 11th call fell through to the caregiver-cap
 * 400 instead. A global wipe of shared cross-process state is not expressible
 * on purpose.
 */
export async function resetInviteRateLimitsForTest(
  db?: DbExecutor,
  subjects?: string[],
): Promise<void> {
  if (!db) return;
  if (!subjects || subjects.length === 0) {
    throw new Error(
      "resetInviteRateLimitsForTest: pass the subject ids your test owns. " +
        "Test files run in parallel processes against one database, so a " +
        "global wipe erases another file's in-progress rate-limit counters.",
    );
  }
  await db.execute(
    sql`DELETE FROM invite_rate_limits
        WHERE (scope LIKE ${USER_INVITE_SCOPE + "%"} OR scope LIKE ${TENANT_INVITE_SCOPE + "%"})
          AND subject IN (${sql.join(
            subjects.map((s) => sql`${s}`),
            sql`, `,
          )})`,
  );
}

// ─────────────────────── generic endpoint limiter ───────────────────────

export interface EndpointRateLimitResult {
  ok: boolean;
  /** Milliseconds until the window resets (present when ok === false). */
  retryAfterMs?: number;
}

/**
 * Durable, replica-safe token bucket for arbitrary endpoints (same
 * `invite_rate_limits` table and atomic upsert as the invite limiter, with
 * a caller-chosen scope). Use this instead of process-local Maps — an
 * in-memory bucket multiplies the allowed burst by the replica count and
 * forgets everything on restart.
 */
export async function checkEndpointRateLimit(
  db: DbExecutor,
  scope: string,
  subject: string,
  limit: number,
  windowMs: number,
  now: Date = new Date(),
): Promise<EndpointRateLimitResult> {
  const [bucket] = await consumeBuckets(
    db,
    [{ scope, subject, limit, windowMs, window: "hour", kind: "user" }],
    now,
  );
  await maybeSweepExpired(db, now);
  if (bucket.count <= limit) return { ok: true };
  return { ok: false, retryAfterMs: Math.max(0, bucket.resetAt.getTime() - now.getTime()) };
}
