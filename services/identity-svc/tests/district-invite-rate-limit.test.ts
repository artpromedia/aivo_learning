/**
 * District-invitation rate limiting — durable Postgres-backed token buckets
 * (identity twin of family-svc's collaboration-invite limiter; same
 * `invite_rate_limits` table, service-owned scopes/limits).
 *
 * Two tiers of coverage, matching the limiter's split design:
 *   1. Pure window math (`evaluateInviteBuckets`) — no database needed.
 *   2. The real atomic-upsert path against Postgres, exercised both directly
 *      (per-tenant ceiling across distinct admins, concurrency safety) and
 *      end-to-end through the wired routes (POST /api/district/staff create +
 *      POST /api/district/invitations/:id/resend), asserting the 429 +
 *      Retry-After contract and that a limited request has NO side effects
 *      (no invite row, no token rotation). Skipped without DATABASE_URL
 *      (standard identity-svc convention — the test script's db:migrate step
 *      provisions the full schema). The limiter-only tests also apply the
 *      idempotent 0157_invite_rate_limits migration themselves so they can
 *      run against any database that at least has that table.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  checkInviteRateLimit,
  resetInviteRateLimitsForTest,
  evaluateInviteBuckets,
  INVITE_RATE_HOUR_LIMIT,
  TENANT_INVITE_RATE_HOUR_LIMIT,
  type BucketState,
  type DbExecutor,
} from "../src/lib/invite-rate-limit.js";

// ── 1. Pure window math ─────────────────────────────────────────────────────

function bucket(overrides: Partial<BucketState>): BucketState {
  return {
    count: 1,
    resetAt: new Date(10_000),
    limit: 20,
    window: "hour",
    kind: "admin",
    ...overrides,
  };
}

test("evaluateInviteBuckets passes while every bucket is at or under its limit", () => {
  const r = evaluateInviteBuckets(
    [bucket({ count: 20, limit: 20 }), bucket({ count: 100, limit: 100, kind: "tenant" })],
    5_000,
  );
  assert.equal(r.ok, true);
});

test("evaluateInviteBuckets reports the FIRST exceeded bucket in guard order", () => {
  const r = evaluateInviteBuckets(
    [
      bucket({ count: 21, limit: 20, window: "hour", kind: "admin" }),
      bucket({ count: 101, limit: 100, window: "day", kind: "admin" }),
    ],
    5_000,
  );
  assert.equal(r.ok, false);
  if (!r.ok) {
    assert.equal(r.scope, "admin");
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

const SKIP = !process.env.DATABASE_URL;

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

test(
  "per-tenant hourly ceiling trips across DISTINCT admins; other tenants unaffected",
  { skip: SKIP },
  async () => {
    const { db, end } = await connect();
    try {
      const tenant = `t-ceiling-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
      // Spread the tenant's 100 hourly attempts across 25 admins (4 each) so
      // no single admin ever nears the 20/hr per-admin guard — the 101st
      // attempt must be stopped by the TENANT bucket, not an admin one.
      for (let i = 0; i < TENANT_INVITE_RATE_HOUR_LIMIT; i++) {
        const r = await checkInviteRateLimit(db, `a-${tenant}-${i % 25}`, tenant);
        assert.equal(r.ok, true, `invite ${i} should pass`);
      }
      const blocked = await checkInviteRateLimit(db, `a-${tenant}-fresh`, tenant);
      assert.equal(blocked.ok, false);
      if (!blocked.ok) {
        assert.equal(blocked.scope, "tenant");
        assert.equal(blocked.window, "hour");
        assert.ok(blocked.retryAfterMs > 0);
      }
      // Independent tenant is unaffected.
      const other = await checkInviteRateLimit(db, `a-${tenant}-fresh`, `${tenant}-other`);
      assert.equal(other.ok, true);
    } finally {
      await resetInviteRateLimitsForTest(db);
      await end();
    }
  },
);

test(
  "concurrent invites cannot race past the per-admin limit (atomic upsert)",
  { skip: SKIP },
  async () => {
    const { db, end } = await connect();
    try {
      const stamp = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
      const admin = `a-conc-${stamp}`;
      const results = await Promise.all(
        Array.from({ length: INVITE_RATE_HOUR_LIMIT + 5 }, () =>
          checkInviteRateLimit(db, admin, `t-conc-${stamp}`),
        ),
      );
      const allowed = results.filter((r) => r.ok).length;
      assert.equal(
        allowed,
        INVITE_RATE_HOUR_LIMIT,
        `exactly ${INVITE_RATE_HOUR_LIMIT} of ${results.length} parallel invites may pass`,
      );
    } finally {
      await resetInviteRateLimitsForTest(db);
      await end();
    }
  },
);

// ── 3. End-to-end through the wired routes ──────────────────────────────────

const HASH =
  "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

async function bootstrapApp() {
  const Fastify = (await import("fastify")).default;
  const { createDb, tenants, users } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerDistrictTenantScope } = await import("../src/hooks/require-district-admin.js");
  const { registerDistrictRoutes } = await import("../src/routes/district.js");
  const { registerDistrictInvitationRoutes } = await import(
    "../src/routes/district-invitations.js"
  );

  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  (app as any).db = db;
  registerDistrictTenantScope(app);
  await registerDistrictRoutes(app);
  await registerDistrictInvitationRoutes(app);
  await app.ready();

  const stamp = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `RL Tenant ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [admin] = await db
    .insert(users)
    .values({
      email: `rl-admin-${stamp}@aivo.test`,
      name: "RL District Admin",
      role: "DISTRICT_ADMIN",
      tenantId: tenant.id,
      passwordHash: HASH,
    } as any)
    .returning();
  const token = await signJWT({
    sub: admin.id,
    role: "DISTRICT_ADMIN",
    email: admin.email,
    tenantId: tenant.id,
  } as any);
  const auth = { authorization: `Bearer ${token}`, "content-type": "application/json" };
  return { app, db, tenant, admin, auth, stamp };
}

async function teardownApp(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

// Stub comms-svc so no real email dispatch is attempted.
function stubCommsFetch() {
  const original = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ status: "dev_mode" }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  return () => {
    globalThis.fetch = original;
  };
}

test(
  "create + resend share the per-admin bucket: under-limit passes, the 21st attempt is 429 with Retry-After and NO side effects",
  { skip: SKIP },
  async () => {
    const { app, db, tenant, auth, stamp } = await bootstrapApp();
    const restore = stubCommsFetch();
    const { districtAdminInvites } = await import("@aivo/db");
    const { eq, count } = await import("drizzle-orm");
    try {
      await resetInviteRateLimitsForTest(db as unknown as DbExecutor);

      // Attempt 1: create one staff invite (this is the row we later resend).
      const first = await app.inject({
        method: "POST",
        url: "/api/district/staff",
        headers: auth,
        payload: { email: `rl-0-${stamp}@aivo.test`, name: "RL Zero", role: "TEACHER" },
      });
      assert.equal(first.statusCode, 200, first.body);
      const inviteId = (first.json() as any).invite.id as string;
      const hashAfterCreate = (
        await db.select().from(districtAdminInvites).where(eq(districtAdminInvites.id, inviteId))
      )[0].tokenHash as string;

      // Attempt 2: an under-limit RESEND passes and rotates the token.
      const resendOk = await app.inject({
        method: "POST",
        url: `/api/district/invitations/${inviteId}/resend`,
        headers: auth,
        payload: "{}",
      });
      assert.equal(resendOk.statusCode, 200, resendOk.body);
      const hashAfterResend = (
        await db.select().from(districtAdminInvites).where(eq(districtAdminInvites.id, inviteId))
      )[0].tokenHash as string;
      assert.notEqual(hashAfterResend, hashAfterCreate, "resend must rotate the token");

      // Attempts 3..20: creates — all under the 20/hr per-admin cap.
      for (let i = 1; i <= INVITE_RATE_HOUR_LIMIT - 2; i++) {
        const res = await app.inject({
          method: "POST",
          url: "/api/district/staff",
          headers: auth,
          payload: { email: `rl-${i}-${stamp}@aivo.test`, name: `RL ${i}`, role: "TEACHER" },
        });
        assert.equal(res.statusCode, 200, `create ${i}: ${res.body}`);
      }

      const [{ c: rowsAtCap }] = await db
        .select({ c: count() })
        .from(districtAdminInvites)
        .where(eq(districtAdminInvites.tenantId, tenant.id));

      // Attempt 21: CREATE is blocked — 429, Retry-After in seconds, the
      // service's error envelope, and no new invite row.
      const blockedCreate = await app.inject({
        method: "POST",
        url: "/api/district/staff",
        headers: auth,
        payload: { email: `rl-blocked-${stamp}@aivo.test`, name: "RL Blocked", role: "TEACHER" },
      });
      assert.equal(blockedCreate.statusCode, 429, blockedCreate.body);
      const retryAfter = Number(blockedCreate.headers["retry-after"]);
      assert.ok(Number.isInteger(retryAfter) && retryAfter > 0 && retryAfter <= 3600,
        `Retry-After should be 1..3600 seconds, got ${blockedCreate.headers["retry-after"]}`);
      assert.match((blockedCreate.json() as any).error, /rate limit/i);
      const [{ c: rowsAfterBlocked }] = await db
        .select({ c: count() })
        .from(districtAdminInvites)
        .where(eq(districtAdminInvites.tenantId, tenant.id));
      assert.equal(Number(rowsAfterBlocked), Number(rowsAtCap), "blocked create must not insert");

      // Attempt 22: RESEND is blocked too (shared buckets) — and must NOT
      // rotate the token or extend the TTL.
      const blockedResend = await app.inject({
        method: "POST",
        url: `/api/district/invitations/${inviteId}/resend`,
        headers: auth,
        payload: "{}",
      });
      assert.equal(blockedResend.statusCode, 429, blockedResend.body);
      assert.ok(Number(blockedResend.headers["retry-after"]) > 0);
      assert.match((blockedResend.json() as any).error, /rate limit/i);
      const hashAfterBlocked = (
        await db.select().from(districtAdminInvites).where(eq(districtAdminInvites.id, inviteId))
      )[0].tokenHash as string;
      assert.equal(hashAfterBlocked, hashAfterResend, "blocked resend must not rotate the token");

      // A DIFFERENT admin in the same tenant is not blocked by the per-admin
      // bucket (tenant ceiling of 100/hr is far away).
      const { users } = await import("@aivo/db");
      const { signJWT } = await import("@aivo/security");
      const [admin2] = await db
        .insert(users)
        .values({
          email: `rl-admin2-${stamp}@aivo.test`,
          name: "RL Admin Two",
          role: "DISTRICT_ADMIN",
          tenantId: tenant.id,
          passwordHash: HASH,
        } as any)
        .returning();
      const token2 = await signJWT({
        sub: admin2.id,
        role: "DISTRICT_ADMIN",
        email: admin2.email,
        tenantId: tenant.id,
      } as any);
      const otherAdmin = await app.inject({
        method: "POST",
        url: "/api/district/staff",
        headers: { authorization: `Bearer ${token2}`, "content-type": "application/json" },
        payload: { email: `rl-other-${stamp}@aivo.test`, name: "RL Other", role: "TEACHER" },
      });
      assert.equal(otherAdmin.statusCode, 200, otherAdmin.body);
    } finally {
      restore();
      await resetInviteRateLimitsForTest(db as unknown as DbExecutor);
      const { districtAdminInvites } = await import("@aivo/db");
      const { eq } = await import("drizzle-orm");
      await db.delete(districtAdminInvites).where(eq(districtAdminInvites.tenantId, tenant.id));
      await teardownApp(app, db);
    }
  },
);
