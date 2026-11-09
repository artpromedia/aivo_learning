/**
 * D04 endedGrants on GET /api/access/learners — real-Postgres test.
 * After revoke: `learners` is empty AND `endedGrants` names the learner so
 * the client renders AccessEndedGate, never the generic empty state. Only
 * the CALLER's grants are listed — another user's revoked grants leak nothing.
 * Skipped when the DB-gate says no database is available.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
let app: any, db: any, teardown: any;

before(async () => {
  if (SKIP) return;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerAccessGrantRoutes } = await import("../src/routes/access-grants.js");
  await initKeys();
  const r = await provisionTestDatabase();
  db = r.db; teardown = r.teardown;
  app = Fastify({ logger: false });
  (app as any).db = db;
  await registerAccessGrantRoutes(app);
  await app.ready();
});
after(async () => { if (SKIP) return; await app?.close?.(); if (teardown) await teardown(); });

const jwt = async (claims: Record<string, unknown>) => (await import("@aivo/security")).signJWT(claims, "10m");

test("access learners: revoke → learners empty + endedGrants names it; other users' grants excluded", { skip: SKIP }, async () => {
  const { tenants, users, learners, learnerAccessGrants, accessGrantPermissions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const stamp = String(Date.now());
  const [tenant] = await db.insert(tenants).values({ name: `ended-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const mkUser = async (role: string, name: string) =>
    (await db.insert(users).values({ tenantId: tenant.id, name, role, email: `${name}-${stamp}@test.local` } as any).returning())[0];
  const parent = await mkUser("PARENT", "ep");
  const learnerUser = await mkUser("LEARNER", "ek");
  const caregiver = await mkUser("CAREGIVER", "ecg");
  const stranger = await mkUser("CAREGIVER", "ex");
  const [learner] = await db.insert(learners).values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "Ended Kid" } as any).returning();
  const mkGrant = async (userId: string, relationship: string) => {
    const [g] = await db.insert(learnerAccessGrants).values({
      tenantId: tenant.id, learnerId: learner.id, grantedBy: parent.id, userId,
      relationship, invitationSource: "parent_invited", status: "ACCEPTED",
    } as any).returning();
    await db.insert(accessGrantPermissions).values({ grantId: g.id, permissionKey: "caregiver.progress.view", grantedBy: parent.id } as any);
    return g;
  };
  const cgGrant = await mkGrant(caregiver.id, "caregiver");
  const xGrant = await mkGrant(stranger.id, "caregiver");

  const cgToken = await jwt({ sub: caregiver.id, tenantId: tenant.id, role: "CAREGIVER" });
  const xToken = await jwt({ sub: stranger.id, tenantId: tenant.id, role: "CAREGIVER" });
  const call = (token: string) =>
    app.inject({ method: "GET", url: "/api/access/learners", headers: { authorization: `Bearer ${token}` } });

  // Before revoke: the grant lists, no endedGrants.
  let res = await call(cgToken);
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().learners.length, 1);
  assert.equal((res.json().endedGrants ?? []).length, 0);

  // Revoke the caregiver's grant only.
  await db.update(learnerAccessGrants).set({ status: "REVOKED", revokedAt: new Date() } as any).where(eq(learnerAccessGrants.id, cgGrant.id));

  // The revoked caller: learners [] + endedGrants names the learner.
  res = await call(cgToken);
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().learners.length, 0);
  const ended = res.json().endedGrants ?? [];
  assert.equal(ended.length, 1, JSON.stringify(ended));
  assert.equal(ended[0].learnerId, learner.id);
  assert.equal(ended[0].reason, "revoked");
  assert.ok(ended[0].endedAt);

  // The stranger still holds an ACCEPTED grant — and sees none of the
  // caregiver's ended grant.
  res = await call(xToken);
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().learners.length, 1);
  assert.equal((res.json().endedGrants ?? []).length, 0);

  // Revoke the stranger's too: THEIR ended grant only (not the caregiver's
  // — wait, the stranger's list shows only THEIR OWN ended grants).
  await db.update(learnerAccessGrants).set({ status: "REVOKED", revokedAt: new Date() } as any).where(eq(learnerAccessGrants.id, xGrant.id));
  res = await call(xToken);
  const xEnded = res.json().endedGrants ?? [];
  assert.equal(xEnded.length, 1);
  assert.equal(xEnded[0].learnerId, learner.id);
});
