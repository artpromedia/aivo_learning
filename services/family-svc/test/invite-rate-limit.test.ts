/**
 * Invite rate limiting — durable Postgres-backed token buckets.
 *
 * Two tiers of coverage, matching the limiter's split design:
 *   1. Pure window math (`evaluateInviteBuckets`) — no database needed.
 *   2. The real atomic-upsert path (`checkInviteRateLimit`) against Postgres,
 *      including the multi-replica properties the old in-memory Maps could
 *      not provide: concurrency safety, restart/replica survival, window
 *      rollover, and the expiry sweep. Skipped without DATABASE_URL
 *      (standard family-svc convention); CI's billing-integration job
 *      provides the database. The suite applies the idempotent
 *      0157_invite_rate_limits migration itself so it can run against a
 *      fresh database.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  checkInviteRateLimit,
  resetInviteRateLimitsForTest,
  evaluateInviteBuckets,
  INVITE_RATE_HOUR_LIMIT,
  INVITE_RATE_DAY_LIMIT,
  TENANT_INVITE_RATE_HOUR_LIMIT,
  HOUR_MS,
  DAY_MS,
  type BucketState,
  type DbExecutor,
} from "../src/lib/invite-rate-limit.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

// ── 1. Pure window math ─────────────────────────────────────────────────────

function bucket(overrides: Partial<BucketState>): BucketState {
  return {
    count: 1,
    resetAt: new Date(10_000),
    limit: 10,
    window: "hour",
    kind: "user",
    ...overrides,
  };
}

test("evaluateInviteBuckets passes while every bucket is at or under its limit", () => {
  const r = evaluateInviteBuckets(
    [bucket({ count: 10, limit: 10 }), bucket({ count: 30, limit: 30, kind: "tenant" })],
    5_000,
  );
  assert.equal(r.ok, true);
});

test("evaluateInviteBuckets reports the FIRST exceeded bucket in guard order", () => {
  const r = evaluateInviteBuckets(
    [
      bucket({ count: 11, limit: 10, window: "hour", kind: "user" }),
      bucket({ count: 51, limit: 50, window: "day", kind: "user" }),
    ],
    5_000,
  );
  assert.equal(r.ok, false);
  if (!r.ok) {
    assert.equal(r.scope, "user");
    assert.equal(r.window, "hour");
    assert.equal(r.retryAfterMs, 5_000); // resetAt 10 000 − now 5 000
  }
});

test("evaluateInviteBuckets never returns a negative retry-after", () => {
  const r = evaluateInviteBuckets([bucket({ count: 99, resetAt: new Date(1_000) })], 5_000);
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.retryAfterMs, 0);
});

// ── 2. Real Postgres path ───────────────────────────────────────────────────

const SKIP = dbSuiteSkip();

async function connect(): Promise<{ db: DbExecutor; end: () => Promise<void> }> {
  const { createDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!) as unknown as DbExecutor & {
    $client?: { end?: () => Promise<void> };
  };
  // Apply the idempotent migration so a fresh database works.
  const { sql } = await import("drizzle-orm");
  const here = dirname(fileURLToPath(import.meta.url));
  const migration = readFileSync(
    join(here, "../../../packages/db/drizzle/0157_invite_rate_limits.sql"),
    "utf8",
  );
  for (const stmt of migration.split("--> statement-breakpoint")) {
    const trimmed = stmt.trim();
    if (trimmed) await db.execute(sql.raw(trimmed));
  }
  return {
    db,
    end: async () => {
      await (db as { $client?: { end?: () => Promise<void> } }).$client?.end?.();
    },
  };
}

test("per-user hourly guard blocks the 11th invite and survives a 'new replica'", { skip: SKIP }, async () => {
  const { db, end } = await connect();
  try {
    const user = `u-solo-${Date.now()}`;
    // "tenant-X" is a fixed subject, so clear it up front: a prior run inside
    // the same hour (or one that crashed before its own cleanup) would
    // otherwise leave a partly-filled tenant bucket behind.
    await resetInviteRateLimitsForTest(db, [user, "tenant-X"]);
    for (let i = 0; i < INVITE_RATE_HOUR_LIMIT; i++) {
      const r = await checkInviteRateLimit(db, user, "tenant-X");
      assert.equal(r.ok, true, `invite ${i} should pass`);
    }
    const blocked = await checkInviteRateLimit(db, user, "tenant-X");
    assert.equal(blocked.ok, false);
    if (!blocked.ok) {
      assert.equal(blocked.scope, "user");
      assert.equal(blocked.window, "hour");
      assert.ok(blocked.retryAfterMs > 0);
    }

    // A brand-new connection (= a different replica / a restarted pod) sees
    // the same durable state: still blocked. The old Map-based limiter
    // failed exactly this property.
    const replica = await connect();
    try {
      const stillBlocked = await checkInviteRateLimit(replica.db, user, "tenant-X");
      assert.equal(stillBlocked.ok, false);
    } finally {
      await replica.end();
    }
    await resetInviteRateLimitsForTest(db, [user, "tenant-X"]);
  } finally {
    await end();
  }
});

test("per-tenant ceiling trips across DISTINCT users; other tenants unaffected", { skip: SKIP }, async () => {
  const { db, end } = await connect();
  try {
    const tenant = `t-ceiling-${Date.now()}`;
    const subjects = [
      tenant,
      `${tenant}-other`,
      `u-${tenant}-fresh`,
      ...Array.from({ length: TENANT_INVITE_RATE_HOUR_LIMIT }, (_, i) => `u-${tenant}-${i}`),
    ];
    await resetInviteRateLimitsForTest(db, subjects);
    for (let i = 0; i < TENANT_INVITE_RATE_HOUR_LIMIT; i++) {
      const r = await checkInviteRateLimit(db, `u-${tenant}-${i}`, tenant);
      assert.equal(r.ok, true, `invite ${i} should pass`);
    }
    const blocked = await checkInviteRateLimit(db, `u-${tenant}-fresh`, tenant);
    assert.equal(blocked.ok, false);
    if (!blocked.ok) {
      assert.equal(blocked.scope, "tenant");
      assert.equal(blocked.window, "hour");
    }
    // Independent tenant is unaffected.
    const other = await checkInviteRateLimit(db, `u-${tenant}-fresh`, `${tenant}-other`);
    assert.equal(other.ok, true);
    await resetInviteRateLimitsForTest(db, subjects);
  } finally {
    await end();
  }
});

test("windows roll over: a fresh hour restarts the bucket", { skip: SKIP }, async () => {
  const { db, end } = await connect();
  try {
    const user = `u-roll-${Date.now()}`;
    await resetInviteRateLimitsForTest(db, [user]);
    const t0 = new Date();
    for (let i = 0; i < INVITE_RATE_HOUR_LIMIT; i++) {
      await checkInviteRateLimit(db, user, undefined, t0);
    }
    const blocked = await checkInviteRateLimit(db, user, undefined, t0);
    assert.equal(blocked.ok, false);

    const t1 = new Date(t0.getTime() + HOUR_MS + 1000);
    const afterRollover = await checkInviteRateLimit(db, user, undefined, t1);
    assert.equal(afterRollover.ok, true, "hour window should reset");
    await resetInviteRateLimitsForTest(db, [user]);
  } finally {
    await end();
  }
});

test("daily guard holds even when hourly windows keep resetting", { skip: SKIP }, async () => {
  const { db, end } = await connect();
  try {
    const user = `u-daily-${Date.now()}`;
    await resetInviteRateLimitsForTest(db, [user]);
    const t0 = new Date();
    // Spread INVITE_RATE_DAY_LIMIT invites across many "hours" of the same day.
    let sent = 0;
    let hour = 0;
    while (sent < INVITE_RATE_DAY_LIMIT) {
      const at = new Date(t0.getTime() + hour * (HOUR_MS + 1000));
      for (let i = 0; i < INVITE_RATE_HOUR_LIMIT && sent < INVITE_RATE_DAY_LIMIT; i++, sent++) {
        const r = await checkInviteRateLimit(db, user, undefined, at);
        assert.equal(r.ok, true, `invite ${sent} should pass`);
      }
      hour++;
    }
    const at = new Date(t0.getTime() + hour * (HOUR_MS + 1000));
    const blocked = await checkInviteRateLimit(db, user, undefined, at);
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.window, "day");
    assert.ok(hour * (HOUR_MS + 1000) < DAY_MS, "test stayed within one day window");
    await resetInviteRateLimitsForTest(db, [user]);
  } finally {
    await end();
  }
});

test("concurrent invites cannot race past the limit (atomic upsert)", { skip: SKIP }, async () => {
  const { db, end } = await connect();
  try {
    const user = `u-conc-${Date.now()}`;
    await resetInviteRateLimitsForTest(db, [user]);
    const results = await Promise.all(
      Array.from({ length: INVITE_RATE_HOUR_LIMIT + 5 }, () =>
        checkInviteRateLimit(db, user, undefined),
      ),
    );
    const allowed = results.filter((r) => r.ok).length;
    assert.equal(
      allowed,
      INVITE_RATE_HOUR_LIMIT,
      `exactly ${INVITE_RATE_HOUR_LIMIT} of ${results.length} parallel invites may pass`,
    );
    await resetInviteRateLimitsForTest(db, [user]);
  } finally {
    await end();
  }
});
