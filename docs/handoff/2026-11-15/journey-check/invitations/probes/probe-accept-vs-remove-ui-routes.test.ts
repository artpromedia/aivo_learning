/**
 * Probe (verification only, not part of the repo): a caregiver accepting
 * through POST /api/family/collaboration/accept-invite races the parent
 * removing the same PENDING invitation through
 * DELETE /api/learners/:learnerId/team/members/:memberId. Both routes are on
 * the web BFF allowlist.
 *
 * Timing is forced, not hoped for: a second connection holds a row lock on an
 * unrelated EXPIRED invitation for the same address, which the accept loop
 * updates first. The accept has already read both rows as PENDING; while it
 * waits, the parent's removal commits. When the lock is released the accept
 * continues and writes ACCEPTED over the REVOKED row.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const REPO = "/home/user/AIVO-LEARNING-ENTERPRISE-READY";
const FS = `${REPO}/services/family-svc`;
const DRIZZLE = `${REPO}/node_modules/.pnpm/drizzle-orm@0.45.2_@electric-sql+pglite@0.2.17_gel@2.2.0_postgres@3.4.9/node_modules/drizzle-orm/index.js`;

for (const variant of ["cancel", "teamPageDelete"] as const) test(`probe variant ${variant}: accept racing the removal the UI can send`, async () => {
  const Fastify = (await import(`${REPO}/node_modules/.pnpm/fastify@5.8.5/node_modules/fastify/fastify.js`)).default;
  const S: any = await import(`${REPO}/packages/db/dist/index.js`);
  const sec: any = await import(`${REPO}/packages/security/dist/index.js`);
  const { sql } = await import(DRIZZLE);
  const { registerCollaborationRoutes } = await import(`${FS}/src/routes/collaboration.ts`);
  const { registerLearnerTeamRoutes } = await import(`${FS}/src/routes/learner-team.ts`);
  await sec.initKeys();
  const db = S.createDb(process.env.DATABASE_URL!);
  const lockDb = S.createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerCollaborationRoutes(app);
  await registerLearnerTeamRoutes(app);
  await app.ready();

  const stamp = `${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
  const [t] = await db.insert(S.tenants).values({ name: `probe-${stamp}`, type: "B2C_FAMILY" }).returning();
  const mk = async (role: string, name: string, verified = false) =>
    (await db.insert(S.users).values({ tenantId: t.id, name, role, email: `${name}-${stamp}@test.local`, emailVerified: verified }).returning())[0];
  const parent = await mk("PARENT", "probe-parent", true);
  const caregiver = await mk("CAREGIVER", "probe-cg", true);
  const lu1 = await mk("LEARNER", "probe-l1");
  const lu2 = await mk("LEARNER", "probe-l2");
  const [learnerA] = await db.insert(S.learners).values({ tenantId: t.id, userId: lu1.id, parentId: parent.id, name: "Probe A" }).returning();
  const [learnerB] = await db.insert(S.learners).values({ tenantId: t.id, userId: lu2.id, parentId: parent.id, name: "Probe B" }).returning();
  const email = caregiver.email.toLowerCase();
  const [expired] = await db.insert(S.learnerCaregivers).values({
    tenantId: t.id, learnerId: learnerA.id, caregiverEmail: email, invitedBy: parent.id, status: "PENDING",
    expiresAt: new Date(Date.now() - 86_400_000),
  }).returning();
  const [target] = await db.insert(S.learnerCaregivers).values({
    tenantId: t.id, learnerId: learnerB.id, caregiverEmail: email, invitedBy: parent.id, status: "PENDING",
    expiresAt: new Date(Date.now() + 7 * 86_400_000),
  }).returning();

  const parentToken = await sec.signJWT({ sub: parent.id, role: "PARENT", tenantId: t.id, email: parent.email }, "5m");
  const cgToken = await sec.signJWT({ sub: caregiver.id, role: "CAREGIVER", tenantId: t.id, email }, "5m");

  let acceptPromise: Promise<any> | null = null;
  let removal: any = null;
  let statusAfterRemoval: string | null = null;
  await lockDb.transaction(async (tx: any) => {
    await tx.execute(sql`select id from learner_caregivers where id = ${expired.id} for update`);
    acceptPromise = app.inject({ method: "POST", url: "/api/family/collaboration/accept-invite", headers: { authorization: `Bearer ${cgToken}` }, payload: {} });
    await new Promise((r) => setTimeout(r, 1500));
    removal = variant === "cancel"
      ? await app.inject({ method: "POST", url: `/api/learners/${learnerB.id}/team/invitations/${target.id}/cancel`, headers: { authorization: `Bearer ${parentToken}` }, payload: {} })
      : await app.inject({ method: "DELETE", url: `/api/family/collaboration/${learnerB.id}/member/${target.id}?memberType=caregiver`, headers: { authorization: `Bearer ${parentToken}` } });
    const [r] = await db.select().from(S.learnerCaregivers).where(sql`id = ${target.id}`);
    statusAfterRemoval = r?.status ?? "ROW DELETED";
  });
  const accept = await acceptPromise!;
  const [final] = await db.select().from(S.learnerCaregivers).where(sql`id = ${target.id}`);

  const outbox = (await db.execute(sql`select event_type from adaptive_event_outbox where aggregate_id = ${target.id} order by created_at`)) as any[];
  const cgConnected = await app.inject({ method: "GET", url: "/api/family/collaboration/connected-learners", headers: { authorization: `Bearer ${cgToken}` } });
  console.log(JSON.stringify({ variant, outboxEvents: outbox.map((r: any) => r.event_type), caregiverConnectedLearners: (cgConnected.json() as any[]).map?.((l: any) => l.id === learnerB.id ? "learnerB" : l.id),
    removal: { status: removal.statusCode, body: removal.json() },
    statusAfterRemoval,
    accept: { status: accept.statusCode, body: accept.json() },
    final: final ? { status: final.status, caregiverUserId: final.caregiverUserId, acceptedAt: final.acceptedAt } : "ROW DELETED",
  }, null, 2));

  assert.equal(removal.statusCode, 200);
  assert.equal(accept.json().count, 0, "an accept that lost to the removal must not report an acceptance");
  assert.notEqual(final?.status, "ACCEPTED", "a removed invitation must stay removed");

  await app.close();
  await S.closeDb?.(db); await S.closeDb?.(lockDb);
});
