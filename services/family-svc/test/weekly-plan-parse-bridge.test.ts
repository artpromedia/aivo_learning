/**
 * B06 (2026-09-17 final pack) — direct uploads converge into a usable plan.
 *
 * The weekly UI uploads a document and immediately creates a plan; the
 * asynchronous parser was already enqueued, but plan creation sampled
 * extractedText ONCE — unfinished extraction stranded the plan in
 * NEEDS_CORRECTION with no parser-completion bridge.
 *
 * These cases pin the repair against real Postgres:
 *  - a plan on a still-extracting document is PROCESSING (extraction is
 *    not a correction the teacher owes);
 *  - parser completion converges the exact waiting plan to READY with
 *    filtered objectives + line provenance and a fresh fingerprint;
 *  - a withdrawal during parse wins — the late bridge cannot reactivate;
 *  - teacher-typed corrections are never overwritten by the parser;
 *  - a terminally failed extraction asks the teacher, naming the failure.
 *
 * DB-gated: skipped without DATABASE_URL.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const RUN = randomUUID().slice(0, 8);

let _shared: { app: any; db: any; ids: Record<string, string> } | null = null;
let _teardown: (() => Promise<void>) | null = null;

function isoDay(offset: number): string {
  return new Date(Date.now() + offset * 24 * 3600_000).toISOString().slice(0, 10);
}

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerWeeklyPlanRoutes } = await import("../src/routes/weekly-plans.js");
  const schema = await import("@aivo/db");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerWeeklyPlanRoutes(app);
  await app.ready();

  const [tenant] = await db
    .insert(schema.tenants)
    .values({ name: `Bridge ${RUN}`, type: "B2B_DISTRICT" })
    .returning();
  const [teacher] = await db
    .insert(schema.users)
    .values({ tenantId: tenant.id, name: "Bridge Teacher", role: "TEACHER", email: `br-t-${RUN}@test.local` })
    .returning();
  const [parent] = await db
    .insert(schema.users)
    .values({ tenantId: tenant.id, name: "Bridge Parent", role: "PARENT", email: `br-p-${RUN}@test.local` })
    .returning();
  const [learnerUser] = await db
    .insert(schema.users)
    .values({ tenantId: tenant.id, name: "Bridge Learner", role: "LEARNER", email: `br-l-${RUN}@test.local` })
    .returning();
  const [learner] = await db
    .insert(schema.learners)
    .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "Bridge Learner" })
    .returning();
  await db.insert(schema.learnerTeachers).values({
    tenantId: tenant.id,
    learnerId: learner.id,
    teacherEmail: `br-t-${RUN}@test.local`,
    teacherUserId: teacher.id,
    invitedBy: parent.id,
    status: "ACCEPTED",
  });
  const [source] = await db
    .insert(schema.curriculumSources)
    .values({
      tenantId: tenant.id,
      authorityType: "school",
      authorityName: `Bridge Source ${RUN}`,
      sourceType: "teacher_supplied",
    } as any)
    .returning();

  const ids: Record<string, string> = {
    tenantId: tenant.id,
    learnerId: learner.id,
    teacherId: teacher.id,
    sourceId: source.id,
    teacherToken: await signJWT({ sub: teacher.id, role: "TEACHER", tenantId: tenant.id }, "10m"),
  };

  _teardown = async () => {
    await app.close();
    const { eq } = await import("drizzle-orm");
    await db.delete(schema.weeklyPlans).where(eq(schema.weeklyPlans.tenantId, tenant.id));
    await db.delete(schema.curriculumDocuments).where(eq(schema.curriculumDocuments.tenantId, tenant.id));
    await db.delete(schema.curriculumSources).where(eq(schema.curriculumSources.tenantId, tenant.id));
    await db.delete(schema.learnerTeachers).where(eq(schema.learnerTeachers.tenantId, tenant.id));
    await db.delete(schema.learners).where(eq(schema.learners.tenantId, tenant.id));
    await db.delete(schema.users).where(eq(schema.users.tenantId, tenant.id));
    await db.delete(schema.tenants).where(eq(schema.tenants.id, tenant.id));
    await teardown();
  };
  _shared = { app, db, ids };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

async function insertDoc(db: any, ids: Record<string, string>, extra: Record<string, unknown> = {}) {
  const schema = await import("@aivo/db");
  const [doc] = await db
    .insert(schema.curriculumDocuments)
    .values({
      sourceId: ids.sourceId,
      tenantId: ids.tenantId,
      storageKey: `bridge/${randomUUID()}.pdf`,
      originalFileName: "weekly.pdf",
      mimeType: "application/pdf",
      sha256: createHash("sha256").update(randomUUID()).digest("hex"),
      uploadedBy: ids.teacherId,
      malwareScanStatus: "clean",
      extractionStatus: "pending",
      parseStatus: "queued",
      ...extra,
    } as any)
    .returning();
  return doc as { id: string };
}

async function createDocPlan(app: any, ids: Record<string, string>, documentId: string, subject: string) {
  return app.inject({
    method: "POST",
    url: "/api/teacher/weekly-plans",
    headers: { authorization: `Bearer ${ids.teacherToken}` },
    payload: {
      contextType: "LEARNER",
      contextId: ids.learnerId,
      subject,
      weekOf: isoDay(0),
      documentId,
    },
  });
}

const EXTRACTED = [
  "Weekly Lesson Plan",
  "Teacher: Jane Doe",
  "Week of September 14, 2026",
  "Add and subtract fractions with like denominators",
  "Compare fractions using visual models",
].join("\n");

test("a plan on a still-extracting document is PROCESSING and converges to READY", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const schema = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { bridgeDocumentIntoWeeklyPlans } = await import("../src/lib/weekly-plan-parse-bridge.js");

  const doc = await insertDoc(db, ids);
  const created = await createDocPlan(app, ids, doc.id, `br-ready-${RUN}`);
  assert.equal(created.statusCode, 201, created.body);
  // B06: unfinished extraction is not a teacher correction.
  assert.equal(created.json().plan.state, "PROCESSING");
  const planId = created.json().plan.id;

  // The durable extraction lands…
  await db
    .update(schema.curriculumDocuments)
    .set({ extractedText: EXTRACTED, extractionStatus: "extracted" })
    .where(eq(schema.curriculumDocuments.id, doc.id));
  const outcome = await bridgeDocumentIntoWeeklyPlans(db, doc.id);
  assert.deepEqual(outcome.updatedPlanIds, [planId]);

  const [plan] = await db.select().from(schema.weeklyPlans).where(eq(schema.weeklyPlans.id, planId)).limit(1);
  assert.equal(plan.state, "READY");
  const texts = (plan.objectives as Array<{ text: string; sourceAnchor?: { line: number } }>).map((o) => o.text);
  // The B07 probe lines never became objectives; the real ones did, with
  // line provenance pointing back into the document.
  assert.deepEqual(texts, [
    "Add and subtract fractions with like denominators",
    "Compare fractions using visual models",
  ]);
  assert.equal((plan.objectives as any[])[0].sourceAnchor.line, 3);
  assert.ok(plan.sourceFingerprint, "revision fingerprint recorded");
  assert.ok(
    (plan.statusEvents as Array<{ reason?: string }>).some((e) => e.reason === "parser_completed"),
    "bridge transition audited",
  );
  // Idempotent: a second completion callback changes nothing.
  const again = await bridgeDocumentIntoWeeklyPlans(db, doc.id);
  assert.deepEqual(again.updatedPlanIds, []);
});

test("withdrawal during parse wins — the late bridge cannot reactivate", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const schema = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { bridgeDocumentIntoWeeklyPlans } = await import("../src/lib/weekly-plan-parse-bridge.js");

  const doc = await insertDoc(db, ids);
  const created = await createDocPlan(app, ids, doc.id, `br-wd-${RUN}`);
  assert.equal(created.json().plan.state, "PROCESSING");
  const planId = created.json().plan.id;

  const withdrawn = await app.inject({
    method: "POST",
    url: `/api/teacher/weekly-plans/${planId}/withdraw`,
    headers: { authorization: `Bearer ${ids.teacherToken}` },
  });
  assert.equal(withdrawn.statusCode, 200);

  await db
    .update(schema.curriculumDocuments)
    .set({ extractedText: EXTRACTED, extractionStatus: "extracted" })
    .where(eq(schema.curriculumDocuments.id, doc.id));
  const outcome = await bridgeDocumentIntoWeeklyPlans(db, doc.id);
  assert.deepEqual(outcome.updatedPlanIds, [], "a withdrawn plan is not fillable");

  const [plan] = await db.select().from(schema.weeklyPlans).where(eq(schema.weeklyPlans.id, planId)).limit(1);
  assert.equal(plan.state, "WITHDRAWN");
  assert.deepEqual(plan.objectives, []);
});

test("teacher-typed corrections outrank the parser", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const schema = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { bridgeDocumentIntoWeeklyPlans } = await import("../src/lib/weekly-plan-parse-bridge.js");

  const doc = await insertDoc(db, ids);
  const created = await createDocPlan(app, ids, doc.id, `br-typed-${RUN}`);
  const planId = created.json().plan.id;

  // The teacher corrects the plan by hand while extraction is running.
  const patched = await app.inject({
    method: "PATCH",
    url: `/api/teacher/weekly-plans/${planId}`,
    headers: { authorization: `Bearer ${ids.teacherToken}` },
    payload: { objectives: ["Teacher-entered objective"] },
  });
  assert.equal(patched.statusCode, 200, patched.body);

  await db
    .update(schema.curriculumDocuments)
    .set({ extractedText: EXTRACTED, extractionStatus: "extracted" })
    .where(eq(schema.curriculumDocuments.id, doc.id));
  const outcome = await bridgeDocumentIntoWeeklyPlans(db, doc.id);
  assert.deepEqual(outcome.updatedPlanIds, [], "typed objectives are the teacher's");

  const [plan] = await db.select().from(schema.weeklyPlans).where(eq(schema.weeklyPlans.id, planId)).limit(1);
  assert.equal((plan.objectives as any[])[0].text, "Teacher-entered objective");
});

test("a terminally failed extraction asks the teacher, naming the failure", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const schema = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { bridgeDocumentIntoWeeklyPlans } = await import("../src/lib/weekly-plan-parse-bridge.js");

  const doc = await insertDoc(db, ids);
  const created = await createDocPlan(app, ids, doc.id, `br-fail-${RUN}`);
  const planId = created.json().plan.id;
  assert.equal(created.json().plan.state, "PROCESSING");

  await db
    .update(schema.curriculumDocuments)
    .set({ extractionStatus: "failed", parseStatus: "failed" })
    .where(eq(schema.curriculumDocuments.id, doc.id));
  const outcome = await bridgeDocumentIntoWeeklyPlans(db, doc.id);
  assert.deepEqual(outcome.needsCorrectionPlanIds, [planId]);

  const [plan] = await db.select().from(schema.weeklyPlans).where(eq(schema.weeklyPlans.id, planId)).limit(1);
  assert.equal(plan.state, "NEEDS_CORRECTION");
  assert.deepEqual((plan.needsCorrection as any).missing, ["objectives"]);
  assert.equal((plan.needsCorrection as any).reason, "extraction_failed");
});

test("a document whose text is only headings/dates asks for objectives", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const schema = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { bridgeDocumentIntoWeeklyPlans } = await import("../src/lib/weekly-plan-parse-bridge.js");

  const doc = await insertDoc(db, ids);
  const created = await createDocPlan(app, ids, doc.id, `br-admin-${RUN}`);
  const planId = created.json().plan.id;

  await db
    .update(schema.curriculumDocuments)
    .set({
      extractedText: "Weekly Lesson Plan\nTeacher: Jane Doe\n9/14/2026",
      extractionStatus: "extracted",
    })
    .where(eq(schema.curriculumDocuments.id, doc.id));
  await bridgeDocumentIntoWeeklyPlans(db, doc.id);

  const [plan] = await db.select().from(schema.weeklyPlans).where(eq(schema.weeklyPlans.id, planId)).limit(1);
  assert.equal(plan.state, "NEEDS_CORRECTION", "headings never become a READY plan");
  assert.deepEqual((plan.needsCorrection as any).missing, ["objectives"]);
});
