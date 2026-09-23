/**
 * Shared-DB brain-approval sync (P0 — microservices teach gate).
 *
 * POST /api/family/learners/:learnerId/brain-approval mirrors a parent's
 * web-BFF approval into the SHARED brain_states row so learning-svc's gates
 * (row must exist for session start; canTeach for path init) open in the
 * microservices topology. Proves:
 *   • the parent-owner creates the row (approved, version 1, snapshot) when
 *     none exists — with the supplied profile fields;
 *   • an existing pending_parent_review row (brain-svc clone) is flipped to
 *     approved WITHOUT clobbering its mastery profile;
 *   • an already-teachable row is a no-op (reports current truth);
 *   • authz: a linked teacher (read access) still gets 403 — this is a
 *     guardian-only mutation; an unknown learner is 404.
 *
 * Skipped without DATABASE_URL (standard family-svc convention).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerBrainApprovalRoutes } = await import("../src/routes/brain-approval.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerBrainApprovalRoutes(app);
  await app.ready();
  return { app, db, teardown };
}

test("brain-approval sync: create, flip, no-op, authz", { skip: SKIP }, async () => {
  const { app, db, teardown } = await bootstrap();
  const { signJWT } = await import("@aivo/security");
  const { tenants, users, learners, learnerTeachers, brainStates, brainStateSnapshots } =
    await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const stamp = Date.now();

  try {
    const [tenant] = await db
      .insert(tenants)
      .values({ name: `basync-${stamp}`, type: "B2C_FAMILY" } as any)
      .returning();
    const mkUser = async (role: string, name: string) => {
      const [u] = await db
        .insert(users)
        .values({ tenantId: tenant.id, name, role, email: `${name}-${stamp}@test.local` } as any)
        .returning();
      return u as { id: string; email: string };
    };
    const parent = await mkUser("PARENT", "basync-parent");
    const teacher = await mkUser("TEACHER", "basync-teacher");
    const kidA = await mkUser("LEARNER", "basync-kid-a");
    const kidB = await mkUser("LEARNER", "basync-kid-b");
    const [learnerA] = await db
      .insert(learners)
      .values({ tenantId: tenant.id, userId: kidA.id, parentId: parent.id, name: "Sync A" } as any)
      .returning();
    const [learnerB] = await db
      .insert(learners)
      .values({ tenantId: tenant.id, userId: kidB.id, parentId: parent.id, name: "Sync B" } as any)
      .returning();
    await db.insert(learnerTeachers).values({
      tenantId: tenant.id,
      learnerId: learnerA.id,
      teacherEmail: teacher.email,
      teacherUserId: teacher.id,
      invitedBy: parent.id,
      status: "ACCEPTED",
    } as any);

    const admin = await mkUser("PLATFORM_ADMIN", "basync-admin");
    const parentToken = await signJWT(
      { sub: parent.id, role: "PARENT", tenantId: tenant.id, email: parent.email },
      "10m",
    );
    const teacherToken = await signJWT(
      { sub: teacher.id, role: "TEACHER", tenantId: tenant.id, email: teacher.email },
      "10m",
    );
    const adminToken = await signJWT(
      { sub: admin.id, role: "PLATFORM_ADMIN", tenantId: tenant.id, email: admin.email },
      "10m",
    );

    // 1. No shared row yet → the parent's approval CREATES it (teach gate opens).
    const createRes = await app.inject({
      method: "POST",
      url: `/api/family/learners/${learnerA.id}/brain-approval`,
      headers: { authorization: `Bearer ${parentToken}`, "content-type": "application/json" },
      payload: { approvalStatus: "approved", functioningLevel: "STANDARD", masteryLevels: { math: 0.6 } },
    });
    assert.equal(createRes.statusCode, 200, createRes.body);
    const created = createRes.json() as { approvalStatus: string; version: number; created: boolean };
    assert.equal(created.created, true);
    assert.equal(created.approvalStatus, "approved");
    assert.equal(created.version, 1);

    const [rowA] = await db.select().from(brainStates).where(eq(brainStates.learnerId, learnerA.id));
    assert.equal(rowA.approvalStatus, "approved");
    assert.deepEqual(rowA.masteryLevels, { math: 0.6 });
    assert.deepEqual(rowA.functioningLevelProfile, { level: "STANDARD" });
    const snapsA = await db
      .select()
      .from(brainStateSnapshots)
      .where(eq(brainStateSnapshots.learnerId, learnerA.id));
    assert.equal(snapsA.length, 1);
    assert.equal(snapsA[0].trigger, "parent_approved");

    // 2. Re-posting on an already-teachable row is a no-op (created:false, truth reported).
    const repeatRes = await app.inject({
      method: "POST",
      url: `/api/family/learners/${learnerA.id}/brain-approval`,
      headers: { authorization: `Bearer ${parentToken}`, "content-type": "application/json" },
      payload: {},
    });
    assert.equal(repeatRes.statusCode, 200, repeatRes.body);
    assert.equal((repeatRes.json() as { created: boolean }).created, false);
    const rowsAfter = await db.select().from(brainStates).where(eq(brainStates.learnerId, learnerA.id));
    assert.equal(rowsAfter.length, 1, "no duplicate brain row");

    // 3. Existing pending row (brain-svc clone) → flipped approved; profile untouched.
    await db.insert(brainStates).values({
      tenantId: tenant.id,
      learnerId: learnerB.id,
      masteryLevels: { math: 0.42, ela: 0.55 },
      approvalStatus: "pending_parent_review",
      version: 1,
    } as any);
    const flipRes = await app.inject({
      method: "POST",
      url: `/api/family/learners/${learnerB.id}/brain-approval`,
      headers: { authorization: `Bearer ${parentToken}`, "content-type": "application/json" },
      // Web's thinner profile must NOT clobber the service-built one:
      payload: { approvalStatus: "approved", masteryLevels: { math: 0.99 } },
    });
    assert.equal(flipRes.statusCode, 200, flipRes.body);
    assert.equal((flipRes.json() as { created: boolean }).created, false);
    const [rowB] = await db.select().from(brainStates).where(eq(brainStates.learnerId, learnerB.id));
    assert.equal(rowB.approvalStatus, "approved");
    assert.deepEqual(rowB.masteryLevels, { math: 0.42, ela: 0.55 }); // preserved

    // 4. AUTHZ: a linked teacher (read access) may NOT approve — guardian-only.
    const teacherRes = await app.inject({
      method: "POST",
      url: `/api/family/learners/${learnerA.id}/brain-approval`,
      headers: { authorization: `Bearer ${teacherToken}`, "content-type": "application/json" },
      payload: {},
    });
    assert.equal(teacherRes.statusCode, 403, teacherRes.body);

    // 5. Unknown learner: a PARENT gets 403 (ownership fails closed — existence
    //    is not revealed); a PLATFORM_ADMIN gets the distinct 404.
    const missingUrl = `/api/family/learners/00000000-0000-4000-8000-000000000000/brain-approval`;
    const missingAsParent = await app.inject({
      method: "POST",
      url: missingUrl,
      headers: { authorization: `Bearer ${parentToken}`, "content-type": "application/json" },
      payload: {},
    });
    assert.equal(missingAsParent.statusCode, 403, missingAsParent.body);
    const missingAsAdmin = await app.inject({
      method: "POST",
      url: missingUrl,
      headers: { authorization: `Bearer ${adminToken}`, "content-type": "application/json" },
      payload: {},
    });
    assert.equal(missingAsAdmin.statusCode, 404, missingAsAdmin.body);
  } finally {
    await teardown();
  }
});

test("ADR 0012 retirement flag: canonical writes enforced → 410 with pointer", { skip: SKIP }, async () => {
  const { app, db, teardown } = await bootstrap();
  const { signJWT } = await import("@aivo/security");
  const { tenants, users, learners, brainStates } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const stamp = Date.now();
  process.env.AIVO_BRAIN_CANONICAL_WRITES = "1";
  try {
    const [tenant] = await db
      .insert(tenants)
      .values({ name: `baret-${stamp}`, type: "B2C_FAMILY" } as any)
      .returning();
    const [parent] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        name: "baret-parent",
        role: "PARENT",
        email: `baret-parent-${stamp}@test.local`,
      } as any)
      .returning();
    const [kid] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        name: "baret-kid",
        role: "LEARNER",
        email: `baret-kid-${stamp}@test.local`,
      } as any)
      .returning();
    const [learner] = await db
      .insert(learners)
      .values({ tenantId: tenant.id, userId: kid.id, parentId: parent.id, name: "Retired Kid" } as any)
      .returning();
    const parentToken = await signJWT({
      sub: parent.id,
      role: "PARENT",
      tenantId: tenant.id,
      email: parent.email,
    });

    const res = await app.inject({
      method: "POST",
      url: `/api/family/learners/${learner.id}/brain-approval`,
      headers: { authorization: `Bearer ${parentToken}`, "content-type": "application/json" },
      payload: { approvalStatus: "approved" },
    });
    // Retired on purpose: 410 names the canonical writer; NOTHING was written.
    assert.equal(res.statusCode, 410, res.body);
    const body = JSON.parse(res.body);
    assert.equal(body.error, "brain_approval_sync_retired");
    assert.match(body.canonical, /brain-svc/);
    const rows = await db
      .select()
      .from(brainStates)
      .where(eq(brainStates.learnerId, learner.id));
    assert.equal(rows.length, 0, "the retired route must not write brain_states");
  } finally {
    delete process.env.AIVO_BRAIN_CANONICAL_WRITES;
    await teardown();
  }
});
