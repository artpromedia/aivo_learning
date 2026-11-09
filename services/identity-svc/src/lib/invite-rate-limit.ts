/**
 * Durable, multi-replica-safe rate limiting for district invitations
 * (invite-flows hardening).
 *
 * Before this module the district-invitation create / resend endpoints had NO
 * per-inviter throttle at all — only the coarse per-IP @fastify/rate-limit
 * guard in index.ts, which a compromised admin account behind a normal
 * browser session never trips meaningfully. The buckets live in Postgres
 * (`invite_rate_limits`, one row per `(scope, subject)` window — the same
 * table family-svc's collaboration-invite limiter uses, distinguished by
 * scope prefix), so the limits hold cluster-wide and survive restarts.
 *
 * DELIBERATE service-local twin of
 * services/family-svc/src/lib/invite-rate-limit.ts rather than a shared
 * package: the two services share only the TABLE (infrastructure), while the
 * policy — scopes, limits, what counts as an "invite" — is owned by each
 * service and expected to drift independently. A shared package would couple
 * family-svc's release cadence to identity-svc's policy changes for ~200
 * lines of code. If a third service ever needs the same limiter, revisit.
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
 * Limits (documented in packages/db/drizzle/0157_invite_rate_limits.sql):
 *   per admin  20/hour, 100/day   — a compromised admin account blasting
 *                                   invites at arbitrary addresses
 *   per tenant 100/hour, 500/day  — sits above the per-admin caps so a single
 *                                   admin trips the admin guard first, but a
 *                                   district with many admins can't
 *                                   collectively exceed these.
 */
import { sql } from "drizzle-orm";
import { createLogger } from "@aivo/observability";

const logger = createLogger("identity-svc.invite-rate-limit");

export const INVITE_RATE_HOUR_LIMIT = 20;
export const INVITE_RATE_DAY_LIMIT = 100;
export const TENANT_INVITE_RATE_HOUR_LIMIT = 100;
export const TENANT_INVITE_RATE_DAY_LIMIT = 500;
export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

/** Scope prefixes — the `:h` / `:d` window suffix is appended per row. */
export const ADMIN_INVITE_SCOPE = "district_invite";
export const TENANT_INVITE_SCOPE = "district_invite_tenant";
/**
 * Public, token-keyed invite endpoints (DDR-0001 invite gate). Subjects are
 * IP hashes (never raw IPs). Preview is UI-driven so it gets room to breathe;
 * request-new triggers a server-side token rotation + an email to the
 * inviter, so it is deliberately much stricter.
 */
export const INVITE_PREVIEW_SCOPE = "invite_preview";
export const INVITE_REQUEST_NEW_SCOPE = "invite_request_new";
export const INVITE_PREVIEW_HOUR_LIMIT = 30;
export const INVITE_PREVIEW_DAY_LIMIT = 120;
export const INVITE_REQUEST_NEW_HOUR_LIMIT = 5;
export const INVITE_REQUEST_NEW_DAY_LIMIT = 20;

/** Expired rows older than this are eligible for the opportunistic sweep. */
const SWEEP_RETENTION_MS = 7 * DAY_MS;
/** Roughly 1-in-N limiter calls also runs the expiry sweep. */
const SWEEP_SAMPLE_RATE = 50;

export type InviteRateLimitResult =
  | { ok: true }
  | { ok: false; window: "hour" | "day"; scope: "admin" | "tenant"; retryAfterMs: number };

/** Minimal drizzle handle — anything with `.execute(sql…)` (db or tx). */
export type DbExecutor = { execute: (q: ReturnType<typeof sql>) => Promise<unknown> };

interface BucketSpec {
  scope: string;
  subject: string;
  limit: number;
  windowMs: number;
  window: "hour" | "day";
  kind: "admin" | "tenant";
}

export interface BucketState {
  count: number;
  resetAt: Date;
  limit: number;
  window: "hour" | "day";
  kind: "admin" | "tenant";
}

/**
 * Pure window math, kept separate so it can be unit-tested without a
 * database: given the post-increment state of each bucket (in guard order —
 * admin:hour, admin:day, tenant:hour, tenant:day), report the first exceeded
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
 * Count one district-invitation attempt (create or resend — they share the
 * buckets, since both put an email in a recipient's inbox) against the acting
 * admin's hourly + daily buckets and, when a tenant is known, the tenant's
 * ceilings. Returns {ok} or {ok:false, window, scope, retryAfterMs}; backed
 * by Postgres so the limits hold across replicas and restarts.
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
      scope: `${ADMIN_INVITE_SCOPE}:h`,
      subject: inviterId,
      limit: INVITE_RATE_HOUR_LIMIT,
      windowMs: HOUR_MS,
      window: "hour",
      kind: "admin",
    },
    {
      scope: `${ADMIN_INVITE_SCOPE}:d`,
      subject: inviterId,
      limit: INVITE_RATE_DAY_LIMIT,
      windowMs: DAY_MS,
      window: "day",
      kind: "admin",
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
 * Route-handler glue shared by every wired create/resend endpoint: count the
 * attempt and, when limited, send the service's standard error envelope with
 * a 429 + Retry-After (seconds). Returns true when the request may proceed.
 */
export async function enforceInviteRateLimit(
  db: DbExecutor,
  reply: { code: (c: number) => any },
  inviterId: string,
  tenantId?: string | null,
): Promise<boolean> {
  const rl = await checkInviteRateLimit(db, inviterId, tenantId);
  if (rl.ok) return true;
  reply
    .code(429)
    .header("Retry-After", String(Math.ceil(rl.retryAfterMs / 1000)))
    .send({ error: `Invite rate limit exceeded (${rl.window}). Try again later.` });
  return false;
}

/**
 * Generic fixed-window limiter for arbitrary public endpoints on the same
 * durable table (GEN-ED affiliation resolution etc.): count one attempt for
 * `subject` under `scope` against hourly + daily ceilings. Anonymous
 * subjects should be an IP hash, never a raw IP.
 */
export async function checkEndpointRateLimit(
  db: DbExecutor,
  scope: string,
  subject: string,
  opts: { hourLimit: number; dayLimit: number },
  now: Date = new Date(),
): Promise<InviteRateLimitResult> {
  const specs: BucketSpec[] = [
    {
      scope: `${scope}:h`,
      subject,
      limit: opts.hourLimit,
      windowMs: HOUR_MS,
      window: "hour",
      kind: "admin",
    },
    {
      scope: `${scope}:d`,
      subject,
      limit: opts.dayLimit,
      windowMs: DAY_MS,
      window: "day",
      kind: "admin",
    },
  ];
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
    logger.warn("invite rate-limit sweep failed", { err: String(err) });
  }
}

/**
 * Test helper: clear this service's buckets so suites that assert exact
 * 429 boundaries start from a clean slate. Scoped to identity-svc's prefixes
 * so it can never wipe family-svc's buckets in a shared database. No-op
 * without a db handle (the pure window-math tests don't need one).
 */
export async function resetInviteRateLimitsForTest(db?: DbExecutor): Promise<void> {
  if (!db) return;
  await db.execute(
    sql`DELETE FROM invite_rate_limits
        WHERE scope LIKE ${ADMIN_INVITE_SCOPE + "%"}
           OR scope LIKE ${TENANT_INVITE_SCOPE + "%"}
           OR scope LIKE ${INVITE_PREVIEW_SCOPE + "%"}
           OR scope LIKE ${INVITE_REQUEST_NEW_SCOPE + "%"}`,
  );
}
