import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { cleanupTenants } from "./cleanup-tenants.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

test("notify checks current learner, school and adult authority before delivery", { skip: dbSuiteSkip() }, async (t) => {
  const { default: Fastify } = await import("fastify");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { eq } = await import("drizzle-orm");
  const {
    createDb, closeDb, tenants, schools, users, learners, classroomEnrollments, classrooms, spedIepPlans,
    spedTeamMemberships, schoolSafeguardingContacts, verifiedParentMemberships, parentNotifications, learnerAdultAlerts,
  } = await import("@aivo/db");
  const { registerLearnerNotifyRoutes } = await import("../src/routes/learner-notify.js");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  app.decorate("db", db);
  const deliveries: string[] = [];
  await registerLearnerNotifyRoutes(app, {
    deliverStaffAlert: async ({ recipient }) => {
      deliveries.push(recipient.userId);
      return randomUUID();
    },
  });
  const [tenant] = await db.insert(tenants).values({ name: randomUUID(), type: "B2B_DISTRICT" }).returning();
  const tenantId = tenant.id;
  try {
    const [school, other] = await db.insert(schools).values([
      { tenantId, name: "Current", state: "Iowa" }, { tenantId, name: "Other", state: "Iowa" },
    ]).returning();
    const schoolId = school.id;
    const mk = async (role: "LEARNER" | "PARENT" | "TEACHER" | "SCHOOL_ADMIN" | "CASE_MANAGER") =>
      (await db.insert(users).values({ tenantId, schoolId, name: role, role, email: `${randomUUID()}@test.local` }).returning())[0].id;
    const sub = await mk("LEARNER");
    const parentId = await mk("PARENT");
    const teacherId = await mk("TEACHER");
    const [learner] = await db.insert(learners).values({ tenantId, schoolId, parentId, userId: sub, name: "Alex" }).returning();
    const learnerId = learner.id;
    const send = async (overrides: { sub?: string; tenantId?: string } = {}) => {
      deliveries.length = 0;
      const jwt = await signJWT({ sub, tenantId, learnerId, role: "LEARNER", ...overrides }, "5m");
      return app.inject({
        method: "POST", url: "/api/family/notify",
        headers: { authorization: `Bearer ${jwt}` }, payload: { learnerId, reason: "feel_sick" },
      });
    };

    for (const [label, claims] of [
      ["another tenant", { tenantId: randomUUID() }], ["a different learner account", { sub: await mk("LEARNER") }],
    ] as const) {
      await t.test(`a signed learnerId cannot override ${label}`, async () => {
        const result = await send(claims);
        assert.equal(result.statusCode, 404);
        assert.deepEqual(deliveries, []);
        assert.equal((await db.select().from(parentNotifications).where(eq(parentNotifications.learnerId, learnerId))).length, 0);
        assert.equal((await db.select().from(learnerAdultAlerts).where(eq(learnerAdultAlerts.learnerId, learnerId))).length, 0);
      });
    }
    const future = new Date(Date.now() + 86_400_000);
    const past = new Date(Date.now() - 86_400_000);
    const [room] = await db.insert(classrooms).values({ tenantId, schoolId, teacherId, name: "Room" }).returning();
    const [enrollment] = await db.insert(classroomEnrollments)
      .values({ classroomId: room.id, learnerId, enrolledAt: future }).returning();
    await t.test("a future assignment cannot receive an illness alert", async () => {
      const response = await send();
      assert.equal(response.statusCode, 201, response.payload);
      assert.deepEqual(deliveries, []);
      assert.equal(response.json().context, "home");
    });
    await db.update(classroomEnrollments).set({ enrolledAt: past }).where(eq(classroomEnrollments.id, enrollment.id));
    await t.test("an enrollment from a different school cannot expand the recipient list", async () => {
      const [oldRoom] = await db.insert(classrooms)
        .values({ tenantId, schoolId: other.id, teacherId: await mk("TEACHER"), name: "Old" }).returning();
      await db.insert(classroomEnrollments).values({ classroomId: oldRoom.id, learnerId });
      const response = await send();
      await db.update(classroomEnrollments).set({ removedAt: new Date() }).where(eq(classroomEnrollments.classroomId, oldRoom.id));
      assert.equal(response.statusCode, 201, response.payload);
      assert.deepEqual(deliveries, [teacherId]);
    });

    const districtId = randomUUID();
    const personId = await mk("CASE_MANAGER");
    const scope = { tenantId, schoolId, learnerId, districtId, createdBy: personId };
    const [plan] = await db.insert(spedIepPlans).values({ ...scope, lifecycleState: "active" }).returning();
    const [member] = await db.insert(spedTeamMemberships).values({
      ...scope, personId, planId: plan.id, role: "case_manager", relationshipBasis: "assignment", effectiveAt: future,
    }).returning();
    for (const [label, dates, expected] of [
      ["future", { effectiveAt: future, expiresAt: null }, [teacherId]],
      ["expired", { effectiveAt: past, expiresAt: new Date(Date.now() - 60_000) }, [teacherId]],
      ["current", { effectiveAt: past, expiresAt: future }, [teacherId, personId]],
    ] as const) {
      await t.test(`honor ${label} case manager dates even when state is active`, async () => {
        await db.update(spedTeamMemberships).set(dates).where(eq(spedTeamMemberships.id, member.id));
        const response = await send();
        assert.equal(response.statusCode, 201, response.payload);
        assert.deepEqual(deliveries, expected);
      });
    }

    await db.update(spedTeamMemberships).set({ state: "removed" }).where(eq(spedTeamMemberships.id, member.id));
    await db.insert(verifiedParentMemberships).values({
      learnerId, tenantId, userId: parentId, source: "family", authorityBasis: "family_onboarding", status: "removed", removedAt: new Date(),
    });
    await t.test("a removed parent cannot receive the learner's request through a stale owner field", async () => {
      const inbox = () => db.select().from(parentNotifications).where(eq(parentNotifications.learnerId, learnerId));
      const count = (await inbox()).length;
      const response = await send();
      assert.equal(response.statusCode, 201, response.payload);
      assert.deepEqual(deliveries, [teacherId]);
      assert.equal((await inbox()).length, count);
      assert.deepEqual(response.json().deliveredTo.map((d: { role: string }) => d.role), ["supervising_teacher"]);
    });
    const contact = await mk("SCHOOL_ADMIN");
    await t.test("a disabled nurse cannot receive an illness alert through an unrevoked designation", async () => {
      const nurse = await mk("TEACHER");
      await db.insert(schoolSafeguardingContacts).values({
        tenantId, schoolId, userId: nurse, role: "school_nurse", namedBy: contact,
      });
      await db.update(users).set({ deactivatedAt: new Date() }).where(eq(users.id, nurse));
      const response = await send();
      assert.equal(response.statusCode, 201, response.payload);
      assert.deepEqual(deliveries, [teacherId]);
    });
    await t.test("a deactivated teacher is skipped and the active school contact is reached", async () => {
      const disabledContact = await mk("SCHOOL_ADMIN");
      await db.update(users).set({ deactivatedAt: new Date() }).where(eq(users.id, disabledContact));
      await db.update(users).set({ deactivatedAt: new Date() }).where(eq(users.id, teacherId));
      const response = await send();
      assert.equal(response.statusCode, 201, response.payload);
      assert.deepEqual(deliveries, [contact]);
    });
    await t.test("restoring parent authority re-enables delivery for a legacy learner subject", async () => {
      await db.insert(verifiedParentMemberships).values({
        learnerId, tenantId, userId: parentId, source: "family", authorityBasis: "family_onboarding",
      });
      const response = await send({ sub: learnerId });
      assert.equal(response.statusCode, 201, response.payload);
      assert.deepEqual(deliveries, []);
      assert.deepEqual(response.json().deliveredTo.map((d: { role: string }) => d.role), ["parent"]);
    });
  } finally {
    await app.close();
    try { await cleanupTenants(db, [tenantId]); } finally { await closeDb(db); }
  }
});
