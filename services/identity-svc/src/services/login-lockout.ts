/**
 * Per-account login lockout (launch red-team B11 / G-022).
 *
 * Password logins (public, admin, district — they SHARE these buckets) had no
 * failed-attempt counter at all: credential stuffing against one account ran
 * at the global limiter's pace from a botnet of IPs. MFA and learner-PIN
 * already lock out; this module gives the password step the same property,
 * cluster-wide, on the shared Postgres `rate_limits` table (@aivo/rate-limit):
 *
 *   - 5 failures within 15 min for one account key (lower(email)) locks the
 *     account for 15 min, DOUBLING per subsequent lock within 24 h up to a
 *     24 h ceiling. A locked account refuses even the correct password.
 *   - 50 failures within 15 min from one client IP locks that IP for the
 *     rest of the window (slows wide, slow-per-account stuffing).
 *   - A successful password verification clears the account's failure
 *     counter (never the active lock or the escalation history).
 *
 * The account key is lower(email) alone: login requests carry no tenant, and
 * the 429 body must be identical whether or not the account exists, so the
 * key cannot depend on a looked-up tenant. When the primary (Postgres)
 * limiter is unreachable the counters degrade to @aivo/rate-limit's
 * process-local fallback — never fail open.
 */
import { sql } from "drizzle-orm";
import {
  consumeRateLimit,
  consumeLocalRateLimit,
  type RateLimitDb,
  type RateLimitDecision,
} from "@aivo/rate-limit";

export const LOGIN_FAILURE_THRESHOLD = 5;
export const LOGIN_FAILURE_WINDOW_SECONDS = 15 * 60;
export const LOGIN_LOCK_BASE_SECONDS = 15 * 60;
export const LOGIN_LOCK_MAX_SECONDS = 24 * 60 * 60;
export const LOGIN_IP_FAILURE_LIMIT = 50;

const FAIL_SCOPE = "auth:login-fail";
const IP_FAIL_SCOPE = "auth:login-fail-ip";
const LOCK_SCOPE = "auth:login-lock";
/** Counts locks per account over 24 h — the doubling exponent. */
const LOCK_GEN_SCOPE = "auth:login-lockgen";

/** One account key for every password door: lower(email), length-bounded to
 * the rate_limits subject column. */
export function loginLockoutSubject(email: string): string {
  return (email ?? "").trim().toLowerCase().slice(0, 255);
}

export interface LoginLockState {
  locked: boolean;
  retryAfterSeconds: number;
}

type Rows = { rows?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>;
function toRows(result: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(result)) return result as Array<Record<string, unknown>>;
  return (result as { rows?: Array<Record<string, unknown>> })?.rows ?? [];
}

// Process-local lock fallback for the rare window where Postgres cannot be
// read: locks established while degraded still hold within the replica.
const localLocks = new Map<string, number>(); // subject -> unlock epoch ms

async function peekLock(db: RateLimitDb, subject: string): Promise<LoginLockState> {
  const result = (await db.execute(sql`
    SELECT GREATEST(1, CEIL(EXTRACT(EPOCH FROM (reset_at - now()))))::int AS retry_after
    FROM rate_limits
    WHERE scope = ${LOCK_SCOPE} AND subject = ${subject} AND reset_at > now()
    LIMIT 1
  `)) as Rows;
  const row = toRows(result)[0];
  if (!row) return { locked: false, retryAfterSeconds: 0 };
  return { locked: true, retryAfterSeconds: Number(row.retry_after ?? 1) };
}

async function setLock(db: RateLimitDb, subject: string, lockSeconds: number): Promise<void> {
  await db.execute(sql`
    INSERT INTO rate_limits AS rl (scope, subject, count, reset_at)
    VALUES (${LOCK_SCOPE}, ${subject}, 1, now() + make_interval(secs => ${lockSeconds}))
    ON CONFLICT (scope, subject) DO UPDATE SET
      count = rl.count + 1,
      reset_at = GREATEST(rl.reset_at, now() + make_interval(secs => ${lockSeconds}))
  `);
}

async function clearCounter(db: RateLimitDb, scope: string, subject: string): Promise<void> {
  await db.execute(sql`DELETE FROM rate_limits WHERE scope = ${scope} AND subject = ${subject}`);
}

function consumeResilient(
  db: RateLimitDb,
  opts: { scope: string; subject: string; burst: number; windowSeconds: number },
): Promise<RateLimitDecision> {
  return consumeRateLimit(db, opts).catch(() => consumeLocalRateLimit(opts));
}

/**
 * Is this (account, client IP) pair currently refused? Checked BEFORE any
 * user lookup or password verification so a locked account 429s identically
 * for right passwords, wrong passwords and nonexistent accounts.
 */
export async function getLoginLockState(
  db: RateLimitDb,
  email: string,
  ip?: string | null,
): Promise<LoginLockState> {
  const subject = loginLockoutSubject(email);
  try {
    const accountLock = await peekLock(db, subject);
    if (accountLock.locked) return accountLock;
    if (ip) {
      const ipLock = await peekLock(db, `ip:${ip}`);
      if (ipLock.locked) return ipLock;
    }
  } catch {
    // Postgres unreadable: honor locks established while degraded.
    const until = localLocks.get(subject) ?? (ip ? localLocks.get(`ip:${ip}`) : undefined);
    if (until && until > Date.now()) {
      return { locked: true, retryAfterSeconds: Math.ceil((until - Date.now()) / 1000) };
    }
  }
  return { locked: false, retryAfterSeconds: 0 };
}

export interface LoginFailureOutcome {
  /** True when THIS failure crossed the threshold and established a lock. */
  lockedNow: boolean;
  /** Duration of the lock just established (when lockedNow). */
  lockSeconds: number;
}

/**
 * Count one failed password attempt against the account and IP buckets,
 * establishing (and escalating) the account lock at the threshold and the IP
 * lock at the IP ceiling.
 */
export async function recordLoginFailure(
  db: RateLimitDb,
  email: string,
  ip?: string | null,
): Promise<LoginFailureOutcome> {
  const subject = loginLockoutSubject(email);

  if (ip) {
    const ipDecision = await consumeResilient(db, {
      scope: IP_FAIL_SCOPE,
      subject: `ip:${ip}`,
      burst: LOGIN_IP_FAILURE_LIMIT,
      windowSeconds: LOGIN_FAILURE_WINDOW_SECONDS,
    });
    if (ipDecision.count === LOGIN_IP_FAILURE_LIMIT + 1) {
      // Lock the IP for the remainder of its window (no doubling — the
      // per-account lock is the escalating control).
      const ipLockSeconds = Math.max(1, ipDecision.retryAfterSeconds);
      try {
        await setLock(db, `ip:${ip}`, ipLockSeconds);
      } catch {
        localLocks.set(`ip:${ip}`, Date.now() + ipLockSeconds * 1000);
      }
    }
  }

  const failures = await consumeResilient(db, {
    scope: FAIL_SCOPE,
    subject,
    burst: LOGIN_FAILURE_THRESHOLD,
    windowSeconds: LOGIN_FAILURE_WINDOW_SECONDS,
  });
  if (failures.count < LOGIN_FAILURE_THRESHOLD) return { lockedNow: false, lockSeconds: 0 };

  // Threshold crossed: establish the lock, doubling per lock within 24 h.
  const generation = await consumeResilient(db, {
    scope: LOCK_GEN_SCOPE,
    subject,
    burst: 1_000_000, // never blocks — only the count matters
    windowSeconds: LOGIN_LOCK_MAX_SECONDS,
  });
  const exponent = Math.min(Math.max(generation.count, 1) - 1, 10);
  const lockSeconds = Math.min(LOGIN_LOCK_BASE_SECONDS * 2 ** exponent, LOGIN_LOCK_MAX_SECONDS);
  try {
    await setLock(db, subject, lockSeconds);
    await clearCounter(db, FAIL_SCOPE, subject);
  } catch {
    localLocks.set(subject, Date.now() + lockSeconds * 1000);
  }
  return { lockedNow: true, lockSeconds };
}

// ── Forgot-password throttle (B11 / G-022: the route was unthrottled) ───────

export const FORGOT_EMAIL_COOLDOWN_SECONDS = 60;
export const FORGOT_EMAIL_HOURLY_LIMIT = 5;
export const FORGOT_IP_HOURLY_LIMIT = 20;

const FORGOT_COOLDOWN_SCOPE = "auth:forgot-cd";
const FORGOT_HOURLY_SCOPE = "auth:forgot-hr";
const FORGOT_IP_SCOPE = "auth:forgot-ip";

/**
 * Count one forgot-password request and report whether it is throttled:
 * per-email cooldown 60 s + 5/hour, per-IP 20/hour. The route's response is
 * enumeration-safe and UNCHANGED either way — a throttled request simply
 * sends no email and mints no token.
 */
export async function isForgotPasswordThrottled(
  db: RateLimitDb,
  email: string,
  ip?: string | null,
): Promise<boolean> {
  const subject = loginLockoutSubject(email);
  const cooldown = await consumeResilient(db, {
    scope: FORGOT_COOLDOWN_SCOPE,
    subject,
    burst: 1,
    windowSeconds: FORGOT_EMAIL_COOLDOWN_SECONDS,
  });
  const hourly = await consumeResilient(db, {
    scope: FORGOT_HOURLY_SCOPE,
    subject,
    burst: FORGOT_EMAIL_HOURLY_LIMIT,
    windowSeconds: 3600,
  });
  let ipAllowed = true;
  if (ip) {
    const perIp = await consumeResilient(db, {
      scope: FORGOT_IP_SCOPE,
      subject: `ip:${ip}`,
      burst: FORGOT_IP_HOURLY_LIMIT,
      windowSeconds: 3600,
    });
    ipAllowed = perIp.allowed;
  }
  return !cooldown.allowed || !hourly.allowed || !ipAllowed;
}

/** Test seam: remove forgot-password throttle rows for one account key. */
export async function resetForgotPasswordThrottleForTest(
  db: RateLimitDb,
  email: string,
): Promise<void> {
  const subject = loginLockoutSubject(email);
  await db.execute(sql`
    DELETE FROM rate_limits
    WHERE subject = ${subject}
      AND scope IN (${FORGOT_COOLDOWN_SCOPE}, ${FORGOT_HOURLY_SCOPE})
  `);
}

/** A verified password clears the account's failure counter (not its lock
 * history — a live lock still refuses, and escalation memory remains). */
export async function clearLoginFailures(db: RateLimitDb, email: string): Promise<void> {
  const subject = loginLockoutSubject(email);
  try {
    await clearCounter(db, FAIL_SCOPE, subject);
  } catch {
    // Best-effort: an uncleared counter self-expires with its window.
  }
}

/** Test seam: remove every lockout row for one account key. */
export async function resetLoginLockoutForTest(db: RateLimitDb, email: string): Promise<void> {
  const subject = loginLockoutSubject(email);
  await db.execute(sql`
    DELETE FROM rate_limits
    WHERE subject = ${subject}
      AND scope IN (${FAIL_SCOPE}, ${LOCK_SCOPE}, ${LOCK_GEN_SCOPE})
  `);
  localLocks.delete(subject);
}
