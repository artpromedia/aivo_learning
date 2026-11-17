/**
 * Probe (verification only): the service calls behind the web page
 * /invite/[token] (AcceptInviteView), which a signed-in non-Clerk session
 * reaches. The token in that URL is the learner_caregivers row id.
 *   1. GET /api/family/collaboration/invite/:id for a REVOKED row and for a
 *      PENDING row whose expires_at has passed.
 *   2. POST /api/family/collaboration/accept-invite { token: <row id> }, which
 *      is what AcceptInviteView.accept sends for a signed-in invitee.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const REPO = "/home/user/AIVO-LEARNING-ENTERPRISE-READY";
const FS = `${REPO}/services/family-svc`;
const DRIZZLE = `${REPO}/node_modules/.pnpm/drizzle-orm@0.45.2_@electric-sql+pglite@0.2.17_gel@2.2.0_postgres@3.4.9/node_modules/drizzle-orm/index.js`;

test("probe: legacy /invite/[token] service reads and accept", async () => {
  const Fastify = (await import(`${REPO}/node_modules/.pnpm/fastify@5.8.5/node_modules/fastify/fastify.js`)).default;
  const S: any = await import(`${REPO}/packages/db/dist/index.js`);
  const sec: any = await import(`${REPO}/packages/security/dist/index.js`);
  const { sql } = await import(DRIZZLE);
  const { registerCollaborationRoutes } = await import(`${FS}/src/routes/collaboration.ts`);
  const { registerReportsRecsRoutes } = await import(`${FS}/src/routes/reports-recs.ts`);
  await sec.initKeys();
  const db = S.createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerCollaborationRoutes(app);
  await registerReportsRecsRoutes(app);
  await app.ready();

  const stamp = `${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
  const [t] = await db.insert(S.tenants).values({ name: `probe2-${stamp}`, type: "B2C_FAMILY" }).returning();
  const mk = async (role: string, name: string, verified = false) =>
    (await db.insert(S.users).values({ tenantId: t.id, name, role, email: `${name}-${stamp}@test.local`, emailVerified: verified }).returning())[0];
  const parent = await mk("PARENT", "p2-parent", true);
  const caregiver = await mk("CAREGIVER", "p2-cg", true);
  const lu = await mk("LEARNER", "p2-l");
  const [learner] = await db.insert(S.learners).values({ tenantId: t.id, userId: lu.id, parentId: parent.id, name: "Probe Two" }).returning();
  const email = caregiver.email.toLowerCase();
  const ins = async (status: string, expiresAt: Date) =>
    (await db.insert(S.learnerCaregivers).values({
      tenantId: t.id, learnerId: learner.id, caregiverEmail: email, invitedBy: parent.id, status, expiresAt,
      tokenHash: "x".repeat(64),
    }).returning())[0];
  const revoked = await ins("REVOKED", new Date(Date.now() + 7 * 86_400_000));
  const expired = await ins("PENDING", new Date(Date.now() - 86_400_000));
  const valid = await ins("PENDING", new Date(Date.now() + 7 * 86_400_000));
  const cgToken = await sec.signJWT({ sub: caregiver.id, role: "CAREGIVER", tenantId: t.id, email }, "5m");
  const auth = { authorization: `Bearer ${cgToken}` };

  const gRevoked = await app.inject({ method: "GET", url: `/api/family/collaboration/invite/${revoked.id}`, headers: auth });
  const gExpired = await app.inject({ method: "GET", url: `/api/family/collaboration/invite/${expired.id}`, headers: auth });
  const acc = await app.inject({ method: "POST", url: "/api/family/collaboration/accept-invite", headers: auth, payload: { token: valid.id } });
  const [validAfter] = await db.select().from(S.learnerCaregivers).where(sql`id = ${valid.id}`);
  console.log(JSON.stringify({
    revokedPreview: { http: gRevoked.statusCode, status: gRevoked.json().status, expiresAt: gRevoked.json().expiresAt },
    expiredPreview: { http: gExpired.statusCode, status: gExpired.json().status, expiresAt: gExpired.json().expiresAt, storedExpiresAt: expired.expiresAt },
    acceptByRowId: { http: acc.statusCode, body: acc.json() },
    validRowAfterAccept: validAfter.status,
  }, null, 2));

  assert.notEqual(gRevoked.json().status, "pending", "a revoked invitation must not preview as pending");
  assert.equal(gExpired.json().status, "expired", "an expired invitation must preview as expired");
  await app.close();
});
