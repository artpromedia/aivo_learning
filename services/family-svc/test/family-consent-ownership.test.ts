/**
 * POST /api/family/consent (routes/consent.ts) — ownership, role and
 * consent-type gates, real Postgres.
 *
 *   • a parent in another tenant naming a foreign child's users.id → 403,
 *     and no consent_records row is written for that child;
 *   • a parent in the SAME tenant who does not own the child → 403;
 *   • a non-PARENT caller → 403; an unknown consentType → 400;
 *   • the owning parent may grant (by users.id or learners.id — both store
 *     the child's users.id) and revoke.
 *
 * Skipped without DATABASE_URL (repo pattern).
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let _shared: { app: any; db: any } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const { registerConsentRoutes } = await import("../src/routes/consent.js");
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerConsentRoutes(app);
  await app.ready();
  _teardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

let counter = 0;
function uniq(p: string) {
  counter += 1;
  return `${p}-${Date.now()}-${process.pid}-${counter}`;
}

async function seedFamily(db: any) {
  const { tenants, users, learners } = await import("@aivo/db");
  const [tenant] = await db
    .insert(tenants)
    .values({ name: uniq("family-consent"), type: "B2C_FAMILY" } as any)
    .returning();
  const mkUser = async (name: string, role = "PARENT") => {
    const [u] = await db
      .insert(users)
      .values({ tenantId: tenant.id, name, role, email: `${uniq(name)}@test.local`, emailVerified: true } as any)
      .returning();
    return u as { id: string };
  };
  const parent = await mkUser("fc-parent");
  const kid = await mkUser("fc-kid", "LEARNER");
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: tenant.id, userId: kid.id, parentId: parent.id, name: "Consent Kid" } as any)
    .returning();
  return { tenantId: tenant.id as string, parentId: parent.id, kidUserId: kid.id, learnerId: learner.id as string, mkUser };
}

async function tokenFor(claims: Record<string, unknown>): Promise<string> {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims as any, "10m");
}

function post(app: any, token: string, payload: Record<string, unknown>) {
  return app.inject({
    method: "POST",
    url: "/api/family/consent",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    payload,
  });
}

async function rowsForChild(db: any, childId: string) {
  const { consentRecords } = await import("@aivo/db");
  return db.select().from(consentRecords).where(eq(consentRecords.childId, childId));
}

test("a parent in another tenant cannot record consent for a foreign child", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const victim = await seedFamily(db);
  const attacker = await seedFamily(db);
  const token = await tokenFor({ sub: attacker.parentId, role: "PARENT", tenantId: attacker.tenantId });

  for (const learnerId of [victim.kidUserId, victim.learnerId]) {
    const res = await post(app, token, { learnerId, consentType: "COPPA_PARENTAL", granted: true });
    assert.equal(res.statusCode, 403);
  }
  assert.equal((await rowsForChild(db, victim.kidUserId)).length, 0);
});

test("a same-tenant parent who does not own the child is refused", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const fam = await seedFamily(db);
  const other = await fam.mkUser("fc-other-parent");
  const token = await tokenFor({ sub: other.id, role: "PARENT", tenantId: fam.tenantId });
  const res = await post(app, token, { learnerId: fam.kidUserId, consentType: "COPPA_PARENTAL", granted: true });
  assert.equal(res.statusCode, 403);
  assert.equal((await rowsForChild(db, fam.kidUserId)).length, 0);
});

test("non-parent roles and unknown consent types are refused", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const fam = await seedFamily(db);
  const teacher = await fam.mkUser("fc-teacher", "TEACHER");
  const teacherToken = await tokenFor({ sub: teacher.id, role: "TEACHER", tenantId: fam.tenantId });
  const asTeacher = await post(app, teacherToken, { learnerId: fam.kidUserId, consentType: "COPPA_PARENTAL", granted: true });
  assert.equal(asTeacher.statusCode, 403);

  const parentToken = await tokenFor({ sub: fam.parentId, role: "PARENT", tenantId: fam.tenantId });
  const badType = await post(app, parentToken, { learnerId: fam.kidUserId, consentType: "IEP", granted: true });
  assert.equal(badType.statusCode, 400);
  const badId = await post(app, parentToken, { learnerId: "not-a-uuid", consentType: "COPPA_PARENTAL", granted: true });
  assert.equal(badId.statusCode, 400);
  assert.equal((await rowsForChild(db, fam.kidUserId)).length, 0);
});

test("the owning parent can grant and revoke consent for their child", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const fam = await seedFamily(db);
  const token = await tokenFor({ sub: fam.parentId, role: "PARENT", tenantId: fam.tenantId });

  const granted = await post(app, token, { learnerId: fam.learnerId, consentType: "COPPA_PARENTAL", granted: true });
  assert.equal(granted.statusCode, 200);
  assert.equal(granted.json().learnerId, fam.kidUserId);

  for (const learnerId of [fam.learnerId, fam.kidUserId]) {
    const read = await app.inject({
      method: "GET",
      url: `/api/family/consent?learnerId=${learnerId}`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(read.statusCode, 200);
    assert.deepEqual(read.json().map((r: any) => r.id), [granted.json().id]);
  }

  const regrant = await post(app, token, { learnerId: fam.kidUserId, consentType: "COPPA_PARENTAL", granted: true });
  assert.equal(regrant.statusCode, 200);
  let rows = await rowsForChild(db, fam.kidUserId);
  assert.equal(rows.length, 2);
  assert.equal(rows.filter((r: any) => r.revokedAt === null).length, 1);
  assert.ok(rows.every((r: any) => r.parentId === fam.parentId));

  const revoked = await post(app, token, { learnerId: fam.kidUserId, consentType: "COPPA_PARENTAL", granted: false });
  assert.equal(revoked.statusCode, 200);
  assert.equal(revoked.json().status, "revoked");
  rows = await rowsForChild(db, fam.kidUserId);
  assert.equal(rows.filter((r: any) => r.revokedAt === null).length, 0);
});
