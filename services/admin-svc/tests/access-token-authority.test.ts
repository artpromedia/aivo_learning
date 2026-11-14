/**
 * R7 end to end in admin-svc: buildApp installs the per-request access-token
 * authority (packages/db platform-authority.ts), so the session deletions and
 * deactivations identity-svc's account mutations make (R1-R6: legacy alias
 * deactivate / re-email, SCIM, roster, grant and role revocation all delete
 * the account's sessions rows) refuse the operator's bearer on its very next
 * admin-svc request instead of at its 15-minute expiry.
 *
 * The mutation is POST /api/admin-svc/jobs/:jobName/run-now on the real
 * buildApp against real Postgres: with a live session the request passes
 * authentication and records a run request; after the session is deleted,
 * the account deactivated or its role changed, the same bearer is a 401 and
 * nothing is recorded.
 *
 * Skips without DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const SKIP = !process.env.DATABASE_URL;
const JOB = "research.weekly-aggregation";
const HASH =
  "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

test("admin-svc: a revoked, deactivated or re-roled operator's bearer is refused on the next mutation", { skip: SKIP }, async () => {
  const { buildApp } = await import("../src/index");
  const dbm = await import("@aivo/db");
  const orm = await import("drizzle-orm");
  const { signJWT, accessTokenAuthorityInstalled } = await import("@aivo/security");
  const db = dbm.createDb(process.env.DATABASE_URL!);
  const app = await buildApp({}, db as never);
  try {
    await app.ready();
    assert.equal(accessTokenAuthorityInstalled(), true, "buildApp installs the authority check");

    const operator = async () => {
      const [u] = await db
        .insert(dbm.users)
        .values({
          email: `r7-admin-svc-${Date.now()}-${crypto.randomBytes(3).toString("hex")}@example.test`,
          name: "R7 Operator",
          role: "PLATFORM_ADMIN",
          tenantId: null,
          passwordHash: HASH,
        } as never)
        .returning();
      const [s] = await db
        .insert(dbm.sessions)
        .values({ userId: u.id, refreshToken: crypto.randomBytes(24).toString("hex"), expiresAt: new Date(Date.now() + 3_600_000) } as never)
        .returning();
      const token = await signJWT({
        sub: u.id, role: "PLATFORM_ADMIN", email: u.email, token_use: "access", sid: s.id, availableRoles: ["PLATFORM_ADMIN"],
      } as never);
      return { user: u, sid: s.id as string, auth: { authorization: `Bearer ${token}` } };
    };
    const runNow = (auth: Record<string, string>) =>
      app.inject({ method: "POST", url: `/api/admin-svc/jobs/${JOB}/run-now`, headers: auth });
    const requestsBy = async (userId: string) =>
      (await db.select().from(dbm.jobRunRequests).where(orm.eq(dbm.jobRunRequests.requestedBy, userId))).length;

    const revocations: Array<[string, (op: Awaited<ReturnType<typeof operator>>) => Promise<unknown>]> = [
      ["session deleted (sign-out / R1-R6 session revocation)", (op) => db.delete(dbm.sessions).where(orm.eq(dbm.sessions.id, op.sid))],
      ["account deactivated", (op) => db.update(dbm.users).set({ deactivatedAt: new Date() } as never).where(orm.eq(dbm.users.id, op.user.id))],
      ["role changed", (op) => db.update(dbm.users).set({ role: "SUPPORT" } as never).where(orm.eq(dbm.users.id, op.user.id))],
    ];
    for (const [label, revoke] of revocations) {
      const op = await operator();
      const allowed = await runNow(op.auth);
      assert.notEqual(allowed.statusCode, 401, `${label}: a live session passes authentication (${allowed.body})`);
      assert.notEqual(allowed.statusCode, 403, `${label}: ${allowed.body}`);
      assert.equal(await requestsBy(op.user.id), 1, `${label}: the run request is recorded`);

      await revoke(op);
      const refused = await runNow(op.auth);
      assert.equal(refused.statusCode, 401, `${label}: ${refused.body}`);
      assert.deepEqual(refused.json(), { error: "invalid_token" });
      assert.equal(await requestsBy(op.user.id), 1, `${label}: nothing is recorded for the refused bearer`);
    }
  } finally {
    await app.close();
    await dbm.closeDb(db);
  }
});
