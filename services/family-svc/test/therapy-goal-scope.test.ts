import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { dbSuiteSkip } from "./helpers/db-gate.js";

test("a therapy session can reference only its learner's goals and practitioner", { skip: dbSuiteSkip() }, async (t) => {
  const { default: Fastify } = await import("fastify");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { eq } = await import("drizzle-orm");
  const { provisionTestDatabase, tenants, users, learners, learnerTherapists, therapyGoals, therapySessions } = await import("@aivo/db");
  const { registerTherapistRoutes } = await import("../src/routes/therapist.js");
  const { registerFamilyGoalsRoutes } = await import("../src/routes/family-goals.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  app.decorate("db", db);
  t.after(async () => { await app.close(); await teardown(); });
  await registerTherapistRoutes(app);
  await registerFamilyGoalsRoutes(app);
  const tenantId = randomUUID();
  await db.insert(tenants).values({ id: tenantId, name: "Therapy scope" });
  const user = async (role: "PARENT" | "THERAPIST" | "LEARNER") =>
    (await db.insert(users).values({ tenantId, name: role, role, email: `${randomUUID()}@example.test` }).returning())[0];
  const parent = await user("PARENT");
  const clinician = await user("THERAPIST");
  const seed = async (domain: string) => {
    const [learner] = await db.insert(learners).values({
      tenantId, userId: (await user("LEARNER")).id, parentId: parent.id, name: "Learner",
    }).returning();
    const learnerId = learner.id;
    const [link] = await db.insert(learnerTherapists).values({
      tenantId, learnerId, therapistUserId: clinician.id, therapistEmail: clinician.email!, invitedBy: parent.id,
      specialty: domain, credentials: domain, status: "ACCEPTED",
    }).returning();
    const [goal] = await db.insert(therapyGoals).values({ tenantId, learnerId, domain, goalText: domain }).returning();
    return { learnerId, link: link.id, goal: goal.id };
  };
  const a = await seed("Articulation");
  const b = await seed("Other learner domain");
  const clinicianToken = await signJWT({ tenantId, sub: clinician.id, role: "THERAPIST" }, "5m");
  const parentToken = await signJWT({ tenantId, sub: parent.id, role: "PARENT" }, "5m");
  const get = (path: string) => app.inject({
    method: "GET", url: "/api/family/therapist/" + path, headers: { authorization: `Bearer ${clinicianToken}` },
  });
  const record = (goalIds: string[]) => app.inject({
    method: "POST", url: "/api/family/therapy-sessions", headers: { authorization: `Bearer ${parentToken}` },
    payload: { learnerId: a.learnerId, outcome: "Session completed", goalIds },
  });
  const [legacy] = await db.insert(therapySessions).values({
    tenantId, learnerId: a.learnerId, therapistId: b.link, sessionDate: new Date(),
    goalsAddressed: [a.goal, b.goal, a.goal], notes: "Recorded",
  }).returning();
  await db.insert(therapySessions).values({
    tenantId, learnerId: b.learnerId, therapistId: b.link, sessionDate: new Date(), goalsAddressed: [b.goal],
  });

  await t.test("a mixed batch keeps a goal and provider on their own learner only", async () => {
    const result = await get("sessions");
    assert.equal(result.statusCode, 200, result.payload);
    const rows = result.json();
    const first = rows.find((r: { id: string }) => r.id === legacy.id);
    const second = rows.find((r: { learnerId: string }) => r.learnerId === b.learnerId);
    assert.equal(first.focus, "Articulation");
    assert.equal(second.focus, "Other learner domain");
    assert.equal(second.credentials, "Other learner domain");
  });
  await t.test("a legacy session cannot display a different learner's clinician credentials", async () => {
    const first = (await get("sessions")).json().find((r: { id: string }) => r.id === legacy.id);
    assert.equal(first.credentials, undefined);
    assert.equal(first.discipline, undefined);
  });
  await t.test("a repeated goal in one session contributes one session of evidence", async () => {
    const res = await get("goals/" + a.learnerId);
    assert.equal(res.statusCode, 200, res.payload);
    const [goal] = res.json();
    assert.equal(goal.sessionsDone, 1);
  });
  await t.test("an unrelated tenant's stale record cannot count as evidence for this goal", async () => {
    const otherTenant = randomUUID();
    await db.insert(tenants).values({ id: otherTenant, name: "Other tenant" });
    const [stale] = await db.insert(therapySessions).values({
      tenantId: otherTenant, learnerId: a.learnerId, sessionDate: new Date(), goalsAddressed: [a.goal],
    }).returning();
    const res = await get("goals/" + a.learnerId);
    await db.delete(therapySessions).where(eq(therapySessions.id, stale.id));
    assert.equal(res.statusCode, 200, res.payload);
    assert.equal(res.json()[0].sessionsDone, 1);
  });
  await t.test("mixed-learner writes and malformed goal ids are rejected before saving", async () => {
    for (const goal of [b.goal, "invalid", randomUUID()]) {
      const result = await record([a.goal, goal]);
      assert.equal(result.statusCode, 400, result.payload);
    }
    assert.equal((await db.select().from(therapySessions).where(eq(therapySessions.learnerId, a.learnerId))).length, 1);
  });
  await t.test("the session writer stores an authorized goal once", async () => {
    const result = await record([a.goal, a.goal.toUpperCase()]);
    assert.equal(result.statusCode, 201, result.payload);
    assert.deepEqual(result.json().session.goalsAddressed, [a.goal]);
  });
  await t.test("malformed historical ids cannot take down a valid session list", async () => {
    await db.update(therapySessions).set({ goalsAddressed: ["invalid", a.goal] }).where(eq(therapySessions.id, legacy.id));
    const result = await get("sessions");
    assert.equal(result.statusCode, 200, result.payload);
    assert.equal(result.json().find((r: { id: string }) => r.id === legacy.id).focus, "Articulation");
  });
});
