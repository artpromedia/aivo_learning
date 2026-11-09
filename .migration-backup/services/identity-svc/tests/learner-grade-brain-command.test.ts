/**
 * D9 — a learner's grade change must reach the lessons.
 *
 * Lessons read the BRAIN's `curriculum_alignment.grade_band` (learning-svc
 * lesson-shell) and brain_states is brain-svc's (CC-08 write authority), so
 * identity-svc may not write it. A grade change therefore enqueues a typed
 * `brain.enrolled_grade.set` owner command on the transactional outbox, in
 * the same transaction as the learners update, and the identity drain
 * delivers the envelope itself to brain-svc's inbox.
 *
 * Skips the DB-backed cases without DATABASE_URL.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;

let cached: Awaited<ReturnType<typeof buildSetup>> | null = null;
after(async () => {
  if (cached) {
    await cached.app.close();
    await (cached.db as any).$client?.end?.();
  }
});

async function buildSetup() {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { createDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  const { registerUserRoutes } = await import("../src/routes/users.js");
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = db;
  await registerUserRoutes(app);
  await app.ready();
  return { app, db };
}

async function setup() {
  if (!cached) cached = await buildSetup();
  return cached;
}

/** A parent, their grade-4 learner, and the learner's brain row (grade_band 4). */
async function seedFamily(db: any) {
  const { tenants, users, learners, brainStates } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Grade Tenant ${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();
  const [parent] = await db
    .insert(users)
    .values({ email: `grade-parent-${stamp}@example.test`, name: "Grade Parent", role: "PARENT", tenantId: tenant.id } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({ email: `grade-child-${stamp}@example.test`, name: "Grade Child", role: "LEARNER", tenantId: tenant.id } as any)
    .returning();
  const alignment = { grade_band: "4", delivery_level: "2", delivery_level_source: "enrollment" };
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: tenant.id,
      userId: child.id,
      parentId: parent.id,
      name: "Grade Child",
      gradeLevel: "4",
      curriculumAlignment: alignment,
    } as any)
    .returning();
  const [brain] = await db
    .insert(brainStates)
    .values({
      tenantId: tenant.id,
      learnerId: learner.id,
      curriculumAlignment: alignment,
      approvalStatus: "approved",
      version: 1,
    } as any)
    .returning();
  const parentToken = await signJWT({
    sub: parent.id,
    role: "PARENT",
    tenantId: tenant.id,
    email: parent.email,
    name: parent.name,
  } as any);
  return { tenant, parent, learner, brain, parentToken };
}

async function outboxRowsFor(db: any, learnerId: string) {
  const { adaptiveEventOutbox } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  return db.select().from(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.learnerId, learnerId));
}

async function cleanup(db: any, learnerId: string) {
  const { adaptiveEventOutbox, brainStates } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db.delete(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.learnerId, learnerId));
  await db.delete(brainStates).where(eq(brainStates.learnerId, learnerId));
}

test("a parent's grade change enqueues brain.enrolled_grade.set with the new grade (same commit, no brain write)", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { learners, brainStates } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const fam = await seedFamily(db);
  try {
    const res = await app.inject({
      method: "PUT",
      url: `/api/users/learners/${fam.learner.id}`,
      headers: { authorization: `Bearer ${fam.parentToken}` },
      payload: { gradeLevel: "5" },
    });
    assert.equal(res.statusCode, 200, res.body);

    // The grade is stored in the platform's spelling ("Grade 5", @aivo/grade-placement).
    const [row] = await db.select().from(learners).where(eq(learners.id, fam.learner.id));
    assert.equal(row.gradeLevel, "Grade 5");
    assert.equal((row.curriculumAlignment as any).grade_band, "5");

    const commands = (await outboxRowsFor(db, fam.learner.id)).filter(
      (r: any) => r.eventType === "owner.command" && r.aggregateType === "brain.enrolled_grade.set",
    );
    assert.equal(commands.length, 1, "exactly one brain command for one grade change");
    const cmd = commands[0];
    assert.equal(cmd.sourceService, "identity-svc", "drained by identity-svc's own outbox worker");
    assert.equal(cmd.audience, "brain-svc");
    assert.equal(cmd.targetPath, "/api/brain/inbox/commands");
    assert.equal(cmd.tenantId, fam.tenant.id);
    const envelope = cmd.payload as any;
    assert.equal(envelope.commandType, "brain.enrolled_grade.set");
    assert.equal(envelope.learnerId, fam.learner.id);
    assert.equal(envelope.tenantId, fam.tenant.id);
    assert.equal(envelope.sourceService, "identity-svc");
    assert.equal(envelope.idempotencyKey, cmd.idempotencyKey);
    assert.ok(!Number.isNaN(Date.parse(envelope.observedAt)), "observedAt is an RFC3339 timestamp");
    assert.equal(envelope.payload.gradeBand, "5");
    assert.equal(envelope.payload.gradeLevel, "Grade 5");
    assert.equal(envelope.payload.previousGradeLevel, "4");
    assert.equal(envelope.payload.previousGradeBand, "4");
    // A grade change is never an ability signal: nothing but the grade travels.
    assert.deepEqual(
      Object.keys(envelope.payload).sort(),
      ["gradeBand", "gradeLevel", "previousGradeBand", "previousGradeLevel"],
    );

    // identity-svc did NOT touch brain-svc's row — the owner applies it.
    const [brain] = await db.select().from(brainStates).where(eq(brainStates.id, fam.brain.id));
    assert.equal((brain.curriculumAlignment as any).grade_band, "4");
    assert.equal(Number(brain.stateSeq), 0);
  } finally {
    await cleanup(db, fam.learner.id);
  }
});

test("an unparseable grade enqueues nothing (alignment unchanged, nothing to propagate)", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { learners } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const fam = await seedFamily(db);
  try {
    const res = await app.inject({
      method: "PUT",
      url: `/api/users/learners/${fam.learner.id}`,
      headers: { authorization: `Bearer ${fam.parentToken}` },
      payload: { gradeLevel: "sophomore-ish" },
    });
    // Refused with a typed 400 (the grade contract) instead of being stored as is.
    assert.equal(res.statusCode, 400, res.body);
    assert.equal(res.json().code, "INVALID_GRADE");
    const [row] = await db.select().from(learners).where(eq(learners.id, fam.learner.id));
    assert.equal(row.gradeLevel, "4", "the grade on file is untouched");
    assert.equal((row.curriculumAlignment as any).grade_band, "4", "alignment unchanged");
    const commands = (await outboxRowsFor(db, fam.learner.id)).filter(
      (r: any) => r.aggregateType === "brain.enrolled_grade.set",
    );
    assert.equal(commands.length, 0);
  } finally {
    await cleanup(db, fam.learner.id);
  }
});

test("a name-only update enqueues no brain command", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const fam = await seedFamily(db);
  try {
    const res = await app.inject({
      method: "PUT",
      url: `/api/users/learners/${fam.learner.id}`,
      headers: { authorization: `Bearer ${fam.parentToken}` },
      payload: { name: "Renamed Child" },
    });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal((await outboxRowsFor(db, fam.learner.id)).length, 0);
  } finally {
    await cleanup(db, fam.learner.id);
  }
});

test("an SIS/SCIM roster grade change enqueues the same command in its transaction", { skip: SKIP }, async () => {
  const { db } = await setup();
  const { tenants } = await import("@aivo/db");
  const { applyLearnerUpsert } = await import("../src/services/roster-core.js");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Roster Grade ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const externalId = `sis-grade-${stamp}`;
  const created = await applyLearnerUpsert(db, {
    tenantId: tenant.id,
    externalId,
    name: "Roster Child",
    gradeLevel: "3",
    provisionedBy: "sis",
  });
  assert.ok(created.ok && created.created, JSON.stringify(created));
  const learnerId = (created as any).learner.id;
  try {
    const updated = await applyLearnerUpsert(db, {
      tenantId: tenant.id,
      externalId,
      name: "Roster Child",
      gradeLevel: "4",
      provisionedBy: "sis",
    });
    assert.ok(updated.ok && !updated.created, JSON.stringify(updated));
    const commands = (await outboxRowsFor(db, learnerId)).filter(
      (r: any) => r.aggregateType === "brain.enrolled_grade.set",
    );
    assert.equal(commands.length, 1);
    assert.equal((commands[0].payload as any).payload.gradeBand, "4");
    assert.equal((commands[0].payload as any).payload.previousGradeLevel, "3");
  } finally {
    await cleanup(db, learnerId);
  }
});

test("the identity drain delivers an owner command as the bare envelope; a 422 dead-letters", async () => {
  const { createIdentityOutboxDeliver } = await import("../src/lib/staff-invite-operations.js");
  const prevUrl = process.env.BRAIN_SVC_URL;
  const prevToken = process.env.INTERNAL_SERVICE_TOKEN;
  process.env.BRAIN_SVC_URL = "http://brain.test";
  process.env.INTERNAL_SERVICE_TOKEN = "grade-test-token";
  const calls: Array<{ url: string; body: any; headers: Record<string, string> }> = [];
  let status = 200;
  const fetchImpl = (async (url: any, init: any) => {
    calls.push({ url: String(url), body: JSON.parse(init.body), headers: init.headers });
    return new Response(JSON.stringify({ status: "applied" }), { status });
  }) as typeof fetch;
  try {
    const deliver = createIdentityOutboxDeliver({
      commsBaseUrl: "http://comms.test",
      internalKey: "k",
      fetchImpl,
      log: { warn: () => undefined },
    });
    const envelope = {
      commandType: "brain.enrolled_grade.set",
      idempotencyKey: "brain-cmd:enrolled-grade:l1:c1",
      tenantId: "33333333-3333-4333-8333-333333333333",
      learnerId: "22222222-2222-4222-8222-222222222222",
      sourceService: "identity-svc",
      observedAt: new Date().toISOString(),
      payload: { gradeBand: "5", gradeLevel: "5" },
    };
    const row = {
      id: "o1",
      tenantId: envelope.tenantId,
      learnerId: envelope.learnerId,
      eventType: "owner.command",
      payload: envelope,
      audience: "brain-svc",
      targetPath: "/api/brain/inbox/commands",
      correlationId: null,
      causationId: null,
      idempotencyKey: envelope.idempotencyKey,
      attempts: 0,
    };
    assert.deepEqual(await deliver(row as any), { ok: true });
    assert.equal(calls[0].url, "http://brain.test/api/brain/inbox/commands");
    // The inbox validates the envelope at the top level — not wrapped.
    assert.deepEqual(calls[0].body, envelope);
    assert.equal(calls[0].headers["x-service-token"], "grade-test-token");

    status = 422;
    const refused = await deliver(row as any);
    assert.equal(refused.ok, false);
    assert.equal((refused as any).retryable, false, "an owner refusal dead-letters, visibly");
  } finally {
    if (prevUrl === undefined) delete process.env.BRAIN_SVC_URL;
    else process.env.BRAIN_SVC_URL = prevUrl;
    if (prevToken === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
    else process.env.INTERNAL_SERVICE_TOKEN = prevToken;
  }
});
