/**
 * Syllabus → classroom alignment, weekly plans (contract §5, SG07, SG09) —
 * recovery and revision-safe writes, against real Postgres and the real
 * route handlers, bridge and extractor.
 *
 *  - objectives carry a stable id that follows their WORDING across
 *    revisions (reorder keeps it, a rewrite does not, a forged id is ignored);
 *  - PATCH / withdraw / retry / resolve-conflict are bound to the revision
 *    the caller was looking at: a stale one answers 409 `revision_conflict`
 *    with the current plan and changes nothing;
 *  - resolve-conflict names both plans and the revision of each;
 *  - an unreadable file — including one whose only extracted "text" is its
 *    own long, informative filename — yields no objectives and
 *    `needsCorrection.reason = "extraction_failed"`, through plan creation,
 *    the parser bridge, the real parse worker and retry;
 *  - a missing week is named (`missing_week`) and never invented;
 *  - reads carry `readOnly` and each plan `inUse`;
 *  - migration 0405 backfills ids onto legacy rows, idempotently.
 *
 * DB-gated: skipped without DATABASE_URL.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const RUN = randomUUID().slice(0, 8);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Stored files go to a throwaway directory (read at module load by
// curriculum-storage), and the term parser is unreachable on purpose: these
// cases are about extraction, never about a model.
const STORAGE_DIR = mkdtempSync(path.join(os.tmpdir(), "wk-recovery-"));
process.env.SYLLABUS_STORAGE_DIR = STORAGE_DIR;
process.env.AI_SVC_URL = "http://127.0.0.1:9";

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
    .values({ name: `Recovery ${RUN}`, type: "B2B_DISTRICT" })
    .returning();
  const user = async (name: string, role: string, tag: string) => {
    const [row] = await db
      .insert(schema.users)
      .values({ tenantId: tenant.id, name, role, email: `rc-${tag}-${RUN}@test.local` } as any)
      .returning();
    return row;
  };
  const teacher = await user("Recovery Teacher", "TEACHER", "t");
  const outsider = await user("Recovery Outsider", "TEACHER", "o");
  const parent = await user("Recovery Parent", "PARENT", "p");
  const learnerUser = await user("Recovery Learner", "LEARNER", "l");
  const [learner] = await db
    .insert(schema.learners)
    .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "Recovery Learner" })
    .returning();
  const [link] = await db
    .insert(schema.learnerTeachers)
    .values({
      tenantId: tenant.id,
      learnerId: learner.id,
      teacherEmail: `rc-t-${RUN}@test.local`,
      teacherUserId: teacher.id,
      invitedBy: parent.id,
      status: "ACCEPTED",
    })
    .returning();
  const [school] = await db.insert(schema.schools).values({ tenantId: tenant.id, name: `Rc School ${RUN}` }).returning();
  const [classroom] = await db
    .insert(schema.classrooms)
    .values({ schoolId: school.id, tenantId: school.tenantId, name: "Rc Room", subject: "math", teacherId: teacher.id })
    .returning();
  const [source] = await db
    .insert(schema.curriculumSources)
    .values({
      tenantId: tenant.id,
      authorityType: "school",
      authorityName: `Recovery Source ${RUN}`,
      sourceType: "teacher_supplied",
    } as any)
    .returning();

  const ids: Record<string, string> = {
    tenantId: tenant.id,
    learnerId: learner.id,
    linkId: link.id,
    classroomId: classroom.id,
    teacherId: teacher.id,
    outsiderId: outsider.id,
    sourceId: source.id,
    teacherToken: await signJWT({ sub: teacher.id, role: "TEACHER", tenantId: tenant.id }, "10m"),
    outsiderToken: await signJWT({ sub: outsider.id, role: "TEACHER", tenantId: tenant.id }, "10m"),
  };

  _teardown = async () => {
    await app.close();
    const { eq } = await import("drizzle-orm");
    await db.delete(schema.weeklyPlans).where(eq(schema.weeklyPlans.tenantId, tenant.id));
    await db.delete(schema.curriculumParseJobs).where(eq(schema.curriculumParseJobs.tenantId, tenant.id));
    await db.delete(schema.curriculumDocuments).where(eq(schema.curriculumDocuments.tenantId, tenant.id));
    await db.delete(schema.curriculumSources).where(eq(schema.curriculumSources.tenantId, tenant.id));
    await db.delete(schema.learnerTeachers).where(eq(schema.learnerTeachers.tenantId, tenant.id));
    await db.delete(schema.learners).where(eq(schema.learners.tenantId, tenant.id));
    await db.delete(schema.classrooms).where(eq(schema.classrooms.schoolId, school.id));
    await db.delete(schema.schools).where(eq(schema.schools.tenantId, tenant.id));
    await db.delete(schema.users).where(eq(schema.users.tenantId, tenant.id));
    await db.delete(schema.tenants).where(eq(schema.tenants.id, tenant.id));
    await teardown();
    rmSync(STORAGE_DIR, { recursive: true, force: true });
  };
  _shared = { app, db, ids };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

// ── helpers ────────────────────────────────────────────────────────────────
const auth = (token: string) => ({ authorization: `Bearer ${token}` });

async function call(app: any, token: string, method: string, url: string, payload?: unknown) {
  return app.inject({ method, url, headers: auth(token), ...(payload !== undefined ? { payload } : {}) });
}

async function createPlan(app: any, ids: Record<string, string>, payload: Record<string, unknown>) {
  const res = await call(app, ids.teacherToken, "POST", "/api/teacher/weekly-plans", {
    contextType: "LEARNER",
    contextId: ids.learnerId,
    ...payload,
  });
  assert.equal(res.statusCode, 201, res.body);
  return res.json().plan;
}

async function planRow(db: any, planId: string) {
  const schema = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(schema.weeklyPlans).where(eq(schema.weeklyPlans.id, planId)).limit(1);
  return row;
}

/** A document row; with `body` the bytes are really stored for the extractor. */
async function insertDoc(
  db: any,
  ids: Record<string, string>,
  opts: { fileName: string; mimeType: string; body?: Buffer; uploadedBy?: string; extra?: Record<string, unknown> },
) {
  const schema = await import("@aivo/db");
  const { storeCurriculumDocument } = await import("../src/lib/curriculum-storage.js");
  const body = opts.body ?? null;
  const storageKey = body
    ? (await storeCurriculumDocument(ids.tenantId, ids.teacherId, opts.fileName, body, opts.mimeType)).key
    : `curriculum/missing/${randomUUID()}`;
  const [doc] = await db
    .insert(schema.curriculumDocuments)
    .values({
      sourceId: ids.sourceId,
      tenantId: ids.tenantId,
      storageKey,
      originalFileName: opts.fileName,
      mimeType: opts.mimeType,
      sha256: createHash("sha256").update(body ?? randomUUID()).digest("hex"),
      uploadedBy: opts.uploadedBy ?? ids.teacherId,
      malwareScanStatus: "clean",
      extractionStatus: "pending",
      parseStatus: "none",
      ...(opts.extra ?? {}),
    } as any)
    .returning();
  return doc as { id: string; sha256: string; tenantId: string };
}

/** A PDF header with no text layer: the extractor can only fall back to the filename. */
const UNREADABLE_PDF = Buffer.concat([
  Buffer.from("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n", "latin1"),
  Buffer.from([0, 1, 2, 3, 250, 251, 252, 253, 254, 255, 0, 0, 7, 9, 200]),
  Buffer.from("\n%%EOF\n", "latin1"),
]);
const INFORMATIVE_NAME = "Week_7_Fractions-and-Decimals_Compare_and_Order_Grade_5_Math_Plan.pdf";
const READABLE_PLAN = Buffer.from(
  [
    "Weekly Lesson Plan",
    "Teacher: Jane Doe",
    "Compare fractions with unlike denominators",
    "Order decimals to the hundredths place",
  ].join("\n"),
  "utf8",
);

// ── stable objective identity (SG07) ───────────────────────────────────────
test("objective ids follow the wording: reorder keeps them, a rewrite mints a new one, forged ids are ignored", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const plan = await createPlan(app, ids, {
    subject: `ids-${RUN}`,
    weekOf: isoDay(0),
    objectives: ["Add fractions", "Subtract fractions", "Compare fractions"],
  });
  assert.equal(plan.revision, 1);
  const [a, b, c] = plan.objectives;
  for (const o of plan.objectives) {
    assert.match(o.id, UUID_RE, "every objective has a stable id");
    assert.equal(o.sinceRevision, 1);
  }
  assert.equal(new Set(plan.objectives.map((o: any) => o.id)).size, 3);
  assert.deepEqual(plan.objectives.map((o: any) => o.orderIndex), [0, 1, 2]);

  // A legacy client resends plain text in a new order: identity is the
  // wording, so each id moves with its objective.
  const reordered = await call(app, ids.teacherToken, "PATCH", `/api/teacher/weekly-plans/${plan.id}`, {
    expectedRevision: 1,
    objectives: ["Compare fractions", "Add fractions", "Subtract fractions"],
  });
  assert.equal(reordered.statusCode, 200, reordered.body);
  const r2 = reordered.json().plan;
  assert.equal(r2.revision, 2);
  assert.deepEqual(
    r2.objectives.map((o: any) => [o.id, o.orderIndex, o.text, o.sinceRevision]),
    [
      [c.id, 0, "Compare fractions", 1],
      [a.id, 1, "Add fractions", 1],
      [b.id, 2, "Subtract fractions", 1],
    ],
  );

  // A rewrite that echoes the old id is NEW content: new id, lineage kept.
  // An id from nowhere is never adopted. The untouched objective keeps its id.
  const forged = randomUUID();
  const rewritten = await call(app, ids.teacherToken, "PATCH", `/api/teacher/weekly-plans/${plan.id}`, {
    expectedRevision: 2,
    objectives: [
      { id: c.id, text: "Compare and order fractions on a number line" },
      { id: forged, text: "Multiply fractions by whole numbers" },
      { id: b.id, text: "Subtract fractions" },
    ],
  });
  assert.equal(rewritten.statusCode, 200, rewritten.body);
  const r3 = rewritten.json().plan;
  assert.equal(r3.revision, 3);
  const [n0, n1, n2] = r3.objectives;
  assert.notEqual(n0.id, c.id, "a reworded objective is a new objective");
  assert.equal(n0.supersedesId, c.id);
  assert.equal(n0.sinceRevision, 3);
  assert.notEqual(n1.id, forged, "a client-supplied id is a claim, never an identity");
  assert.match(n1.id, UUID_RE);
  assert.equal(n1.sinceRevision, 3);
  assert.deepEqual([n2.id, n2.sinceRevision, n2.orderIndex], [b.id, 1, 2]);
  assert.ok(!r3.objectives.some((o: any) => o.id === a.id), "a removed objective's id is gone, not reassigned");

  // What is stored is what was returned.
  const row = await planRow(db, plan.id);
  assert.deepEqual((row.objectives as any[]).map((o) => o.id), r3.objectives.map((o: any) => o.id));
});

// ── expectedRevision on PATCH ──────────────────────────────────────────────
test("PATCH against a stale revision answers 409 revision_conflict with the current plan and changes nothing", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const plan = await createPlan(app, ids, {
    subject: `stale-${RUN}`,
    weekOf: isoDay(0),
    objectives: ["Read a bar chart"],
  });
  const first = await call(app, ids.teacherToken, "PATCH", `/api/teacher/weekly-plans/${plan.id}`, {
    expectedRevision: 1,
    objectives: ["Read a bar chart", "Draw a bar chart"],
  });
  assert.equal(first.statusCode, 200, first.body);

  // A second tab still holding revision 1.
  const stale = await call(app, ids.teacherToken, "PATCH", `/api/teacher/weekly-plans/${plan.id}`, {
    expectedRevision: 1,
    objectives: ["Something else entirely"],
  });
  assert.equal(stale.statusCode, 409);
  const body = stale.json();
  assert.equal(body.code, "revision_conflict");
  assert.equal(body.currentRevision, 2);
  assert.equal(body.plan.id, plan.id);
  assert.equal(body.plan.revision, 2);
  assert.deepEqual(body.plan.objectives.map((o: any) => o.text), ["Read a bar chart", "Draw a bar chart"]);

  const row = await planRow(db, plan.id);
  assert.equal(Number(row.revision), 2);
  assert.deepEqual((row.objectives as any[]).map((o) => o.text), ["Read a bar chart", "Draw a bar chart"]);

  // A caller that names no revision is refused once the deployment requires one.
  process.env.CURRICULUM_REQUIRE_REVISION = "1";
  try {
    const unbound = await call(app, ids.teacherToken, "PATCH", `/api/teacher/weekly-plans/${plan.id}`, {
      objectives: ["Unbound edit"],
    });
    assert.equal(unbound.statusCode, 428);
    assert.equal(unbound.json().code, "revision_required");
    const noRev = await call(app, ids.teacherToken, "POST", `/api/teacher/weekly-plans/${plan.id}/withdraw`, {});
    assert.equal(noRev.statusCode, 428);
  } finally {
    delete process.env.CURRICULUM_REQUIRE_REVISION;
  }
  assert.equal(Number((await planRow(db, plan.id)).revision), 2);
});

// ── expectedRevision on withdraw + terminal protection ─────────────────────
test("withdraw is bound to the revision; a withdrawn plan is terminal for PATCH and retry", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const plan = await createPlan(app, ids, {
    subject: `wd-${RUN}`,
    weekOf: isoDay(0),
    objectives: ["Tell time to the minute"],
  });
  await call(app, ids.teacherToken, "PATCH", `/api/teacher/weekly-plans/${plan.id}`, {
    expectedRevision: 1,
    objectives: ["Tell time to the minute", "Elapsed time"],
  });

  const stale = await call(app, ids.teacherToken, "POST", `/api/teacher/weekly-plans/${plan.id}/withdraw`, {
    expectedRevision: 1,
  });
  assert.equal(stale.statusCode, 409);
  assert.equal(stale.json().code, "revision_conflict");
  assert.equal(stale.json().currentRevision, 2);
  assert.equal(stale.json().plan.state, "READY");
  assert.equal((await planRow(db, plan.id)).state, "READY", "a stale withdraw withdraws nothing");

  const done = await call(app, ids.teacherToken, "POST", `/api/teacher/weekly-plans/${plan.id}/withdraw`, {
    expectedRevision: 2,
  });
  assert.equal(done.statusCode, 200, done.body);
  assert.equal(done.json().plan.state, "WITHDRAWN");
  assert.equal(done.json().plan.inUse, false);
  assert.equal(done.json().plan.revision, 3, "the transition is a revision of the plan row");

  // The same intent repeated is not an error and not a second transition.
  const again = await call(app, ids.teacherToken, "POST", `/api/teacher/weekly-plans/${plan.id}/withdraw`, {
    expectedRevision: 2,
  });
  assert.equal(again.statusCode, 200);
  assert.equal(again.json().plan.state, "WITHDRAWN");
  const row = await planRow(db, plan.id);
  assert.equal((row.statusEvents as any[]).filter((e) => e.to === "WITHDRAWN").length, 1);

  const late = await call(app, ids.teacherToken, "PATCH", `/api/teacher/weekly-plans/${plan.id}`, {
    expectedRevision: 3,
    objectives: ["Bring it back"],
  });
  assert.equal(late.statusCode, 409);
  assert.equal(late.json().error, "plan_terminal");
  const retry = await call(app, ids.teacherToken, "POST", `/api/teacher/weekly-plans/${plan.id}/retry`, {
    expectedRevision: 3,
  });
  assert.equal(retry.statusCode, 409);
  assert.equal(retry.json().error, "plan_terminal");
  assert.equal((await planRow(db, plan.id)).state, "WITHDRAWN");
});

// ── resolve-conflict ───────────────────────────────────────────────────────
async function conflictPair(app: any, ids: Record<string, string>, subject: string) {
  const existing = await createPlan(app, ids, { subject, weekOf: isoDay(0), objectives: ["Existing objective"] });
  const incoming = await createPlan(app, ids, { subject, weekOf: isoDay(0), objectives: ["Incoming objective"] });
  assert.equal(incoming.state, "CONFLICT");
  assert.equal(incoming.conflictWithId, existing.id);
  return { existing, incoming };
}

test("resolve-conflict needs both plan ids and both revisions; a stale one on either side changes neither plan", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const { existing, incoming } = await conflictPair(app, ids, `cf-stale-${RUN}`);
  const url = `/api/teacher/weekly-plans/${incoming.id}/resolve-conflict`;

  // Not both plans / not both revisions → refused before anything is read.
  const oneSided = await call(app, ids.teacherToken, "POST", url, {
    keepPlanId: incoming.id,
    otherPlanId: existing.id,
    expectedRevisions: { [incoming.id]: incoming.revision },
  });
  assert.equal(oneSided.statusCode, 400);
  const samePlan = await call(app, ids.teacherToken, "POST", url, {
    keepPlanId: incoming.id,
    otherPlanId: incoming.id,
    expectedRevisions: { [incoming.id]: incoming.revision },
  });
  assert.equal(samePlan.statusCode, 400);

  // The existing plan is corrected in another tab (revision 2).
  const edit = await call(app, ids.teacherToken, "PATCH", `/api/teacher/weekly-plans/${existing.id}`, {
    expectedRevision: 1,
    objectives: ["Existing objective", "A second existing objective"],
  });
  assert.equal(edit.statusCode, 200, edit.body);

  // Stale on the OTHER plan.
  const staleOther = await call(app, ids.teacherToken, "POST", url, {
    keepPlanId: incoming.id,
    otherPlanId: existing.id,
    expectedRevisions: { [incoming.id]: incoming.revision, [existing.id]: 1 },
  });
  assert.equal(staleOther.statusCode, 409);
  assert.equal(staleOther.json().code, "revision_conflict");
  assert.equal(staleOther.json().planId, existing.id);
  assert.equal(staleOther.json().currentRevision, 2);
  assert.equal(staleOther.json().plan.id, existing.id);

  // Stale on the KEPT plan.
  const staleKeep = await call(app, ids.teacherToken, "POST", url, {
    keepPlanId: incoming.id,
    otherPlanId: existing.id,
    expectedRevisions: { [incoming.id]: 99, [existing.id]: 2 },
  });
  assert.equal(staleKeep.statusCode, 409);
  assert.equal(staleKeep.json().code, "revision_conflict");
  assert.equal(staleKeep.json().planId, incoming.id);
  assert.equal(staleKeep.json().currentRevision, incoming.revision);

  assert.equal((await planRow(db, incoming.id)).state, "CONFLICT");
  assert.equal((await planRow(db, existing.id)).state, "READY");

  // A teacher without authority over the context sees neither plan.
  const outsider = await call(app, ids.outsiderToken, "POST", url, {
    keepPlanId: incoming.id,
    otherPlanId: existing.id,
    expectedRevisions: { [incoming.id]: incoming.revision, [existing.id]: 2 },
  });
  assert.equal(outsider.statusCode, 404);

  // Two plans that are not the recorded conflict cannot be "resolved".
  const unrelated = await createPlan(app, ids, {
    subject: `cf-unrelated-${RUN}`,
    weekOf: isoDay(0),
    objectives: ["Unrelated"],
  });
  const wrongPair = await call(app, ids.teacherToken, "POST", url, {
    keepPlanId: incoming.id,
    otherPlanId: unrelated.id,
    expectedRevisions: { [incoming.id]: incoming.revision, [unrelated.id]: unrelated.revision },
  });
  assert.equal(wrongPair.statusCode, 409);
  assert.equal(wrongPair.json().error, "plan_not_in_conflict");
  assert.equal((await planRow(db, unrelated.id)).state, "READY");

  // Current revisions on both sides: the explicit pick lands, atomically.
  const ok = await call(app, ids.teacherToken, "POST", url, {
    keepPlanId: incoming.id,
    otherPlanId: existing.id,
    expectedRevisions: { [incoming.id]: incoming.revision, [existing.id]: 2 },
  });
  assert.equal(ok.statusCode, 200, ok.body);
  assert.equal(ok.json().plan.id, incoming.id);
  assert.equal(ok.json().keptPlan.state, "READY");
  assert.equal(ok.json().keptPlan.inUse, true);
  assert.equal(ok.json().otherPlan.state, "SUPERSEDED");
  assert.equal(ok.json().otherPlan.inUse, false);
  const kept = await planRow(db, incoming.id);
  assert.equal(kept.conflictWithId, null);
  // Identity survives the transition: same objective ids as before the pick.
  assert.deepEqual((kept.objectives as any[]).map((o) => o.id), incoming.objectives.map((o: any) => o.id));

  // Replaying the pick is not a second resolution.
  const replay = await call(app, ids.teacherToken, "POST", url, {
    keepPlanId: incoming.id,
    otherPlanId: existing.id,
    expectedRevisions: { [incoming.id]: incoming.revision, [existing.id]: 2 },
  });
  assert.equal(replay.statusCode, 409);
});

test("resolve-conflict keeping the existing plan supersedes the incoming one and leaves the kept plan untouched", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const { existing, incoming } = await conflictPair(app, ids, `cf-keep-${RUN}`);
  // Addressed through the EXISTING plan's URL: either member may be the route plan.
  const res = await call(app, ids.teacherToken, "POST", `/api/teacher/weekly-plans/${existing.id}/resolve-conflict`, {
    keepPlanId: existing.id,
    otherPlanId: incoming.id,
    expectedRevisions: { [existing.id]: existing.revision, [incoming.id]: incoming.revision },
  });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().plan.id, existing.id);
  const keptRow = await planRow(db, existing.id);
  assert.equal(keptRow.state, "READY");
  assert.equal(Number(keptRow.revision), existing.revision, "the kept plan was not rewritten");
  const lost = await planRow(db, incoming.id);
  assert.equal(lost.state, "SUPERSEDED");
  assert.equal(lost.conflictWithId, null);

  // Superseded is terminal: it cannot be kept later.
  const revive = await call(app, ids.teacherToken, "POST", `/api/teacher/weekly-plans/${incoming.id}/resolve-conflict`, {
    keepPlanId: incoming.id,
    otherPlanId: existing.id,
    expectedRevisions: { [incoming.id]: Number(lost.revision), [existing.id]: existing.revision },
  });
  assert.equal(revive.statusCode, 409);
  assert.equal((await planRow(db, incoming.id)).state, "SUPERSEDED");
});

test("a pick settles one pair only: a kept plan that still overlaps a third live plan stays in conflict with it", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const subject = `cf-three-${RUN}`;
  const first = await createPlan(app, ids, { subject, weekOf: isoDay(0), objectives: ["First"] });
  const second = await createPlan(app, ids, { subject, weekOf: isoDay(0), objectives: ["Second"] });
  const third = await createPlan(app, ids, { subject, weekOf: isoDay(0), objectives: ["Third"] });
  assert.equal(second.conflictWithId, first.id);
  assert.equal(third.conflictWithId, first.id);

  // Second replaces first.
  const one = await call(app, ids.teacherToken, "POST", `/api/teacher/weekly-plans/${second.id}/resolve-conflict`, {
    keepPlanId: second.id,
    otherPlanId: first.id,
    expectedRevisions: { [second.id]: second.revision, [first.id]: first.revision },
  });
  assert.equal(one.statusCode, 200, one.body);
  assert.equal(one.json().keptPlan.state, "READY");
  const firstRow = await planRow(db, first.id);
  assert.equal(firstRow.state, "SUPERSEDED");

  // Third also "wins" against the (now superseded) first — but second holds
  // the week. Third must not become a second READY plan for the same week.
  const two = await call(app, ids.teacherToken, "POST", `/api/teacher/weekly-plans/${third.id}/resolve-conflict`, {
    keepPlanId: third.id,
    otherPlanId: first.id,
    expectedRevisions: { [third.id]: third.revision, [first.id]: Number(firstRow.revision) },
  });
  assert.equal(two.statusCode, 200, two.body);
  assert.equal(two.json().keptPlan.state, "CONFLICT");
  assert.equal(two.json().keptPlan.conflictWithId, second.id);
  assert.equal(two.json().keptPlan.inUse, false);
  const list = await call(
    app,
    ids.teacherToken,
    "GET",
    `/api/teacher/weekly-plans?contextType=LEARNER&contextId=${ids.learnerId}&subject=${encodeURIComponent(subject)}`,
  );
  assert.deepEqual(
    list.json().plans.filter((p: any) => p.inUse).map((p: any) => p.id),
    [second.id],
    "exactly one plan is served for the week",
  );
});

// ── unreadable files / filename-only extraction ────────────────────────────
test("a document whose only extracted text is its own filename yields no objectives (extraction_failed)", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const { documentSourceText, filenameAsText, bridgeDocumentIntoWeeklyPlans } = await import(
    "../src/lib/weekly-plan-parse-bridge.js"
  );
  const { extractSyllabusText } = await import("../src/lib/syllabus-alignment.js");

  // The real extractor on a real unreadable file: filename fallback.
  const extracted = await extractSyllabusText(UNREADABLE_PDF, "application/pdf", INFORMATIVE_NAME);
  assert.equal(extracted.source, "filename");
  assert.ok(extracted.text.length >= 20, "long enough to pass the parser's length gate");
  assert.equal(extracted.text, filenameAsText(INFORMATIVE_NAME));
  assert.equal(
    documentSourceText({ extractedText: extracted.text, extractionStatus: "extracted", originalFileName: INFORMATIVE_NAME }).state,
    "unreadable",
  );

  // Exactly what the parse worker stores today for such a file.
  const doc = await insertDoc(db, ids, {
    fileName: INFORMATIVE_NAME,
    mimeType: "application/pdf",
    extra: { extractedText: extracted.text, extractionStatus: "extracted", parseStatus: "parsed" },
  });
  const plan = await createPlan(app, ids, { subject: `fn-create-${RUN}`, weekOf: isoDay(0), documentId: doc.id });
  assert.equal(plan.state, "NEEDS_CORRECTION");
  assert.deepEqual(plan.objectives, []);
  assert.deepEqual(plan.needsCorrection, { missing: ["objectives"], reason: "extraction_failed" });
  assert.equal(plan.documentId, doc.id, "the source is kept so it can be retried or replaced");
  assert.equal(plan.inUse, false);

  // The bridge reaches the same answer for a plan that was waiting, and
  // honours the extractor's own report even when the stored text differs.
  const waitingDoc = await insertDoc(db, ids, { fileName: "scan.pdf", mimeType: "application/pdf" });
  const waiting = await createPlan(app, ids, { subject: `fn-bridge-${RUN}`, weekOf: isoDay(0), documentId: waitingDoc.id });
  assert.equal(waiting.state, "PROCESSING");
  // Still extracting → the bridge leaves the plan waiting.
  assert.deepEqual((await bridgeDocumentIntoWeeklyPlans(db, waitingDoc.id)).updatedPlanIds, []);
  assert.equal((await planRow(db, waiting.id)).state, "PROCESSING");
  const schema = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db
    .update(schema.curriculumDocuments)
    .set({ extractedText: "Fractions unit plan for the autumn term", extractionStatus: "extracted" })
    .where(eq(schema.curriculumDocuments.id, waitingDoc.id));
  const outcome = await bridgeDocumentIntoWeeklyPlans(db, waitingDoc.id, { extractionSource: "filename" });
  assert.deepEqual(outcome.needsCorrectionPlanIds, [waiting.id]);
  const row = await planRow(db, waiting.id);
  assert.equal(row.state, "NEEDS_CORRECTION");
  assert.deepEqual(row.objectives, []);
  assert.deepEqual(row.needsCorrection, { missing: ["objectives"], reason: "extraction_failed" });
});

test("the real parse worker on an unreadable file never turns its filename into a weekly objective", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const schema = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { enqueueParseJob, runOneParseJob } = await import("../src/lib/curriculum-parse.js");

  const doc = await insertDoc(db, ids, { fileName: INFORMATIVE_NAME, mimeType: "application/pdf", body: UNREADABLE_PDF });
  const plan = await createPlan(app, ids, { subject: `fn-worker-${RUN}`, weekOf: isoDay(0), documentId: doc.id });
  assert.equal(plan.state, "PROCESSING");

  const { jobId } = await enqueueParseJob(db, {
    documentId: doc.id,
    tenantId: ids.tenantId,
    sha256: doc.sha256,
    requestedBy: ids.teacherId,
  });
  assert.ok(jobId);
  // Drive the worker (extraction is real; the term parser is unreachable)
  // until this plan has converged or the job is exhausted.
  let row = await planRow(db, plan.id);
  for (let i = 0; i < 12 && row.state === "PROCESSING"; i++) {
    const ran = await runOneParseJob(db, new Date(Date.now() + (i + 1) * 3600_000), { tenantIds: [ids.tenantId] });
    if (!ran.ran) break;
    row = await planRow(db, plan.id);
  }
  const [job] = await db.select().from(schema.curriculumParseJobs).where(eq(schema.curriculumParseJobs.id, jobId));
  assert.ok(job.attempts >= 1, "the worker really ran this job");

  assert.equal(row.state, "NEEDS_CORRECTION");
  assert.deepEqual(row.objectives, [], "no objective was derived from the filename");
  assert.deepEqual(row.needsCorrection, { missing: ["objectives"], reason: "extraction_failed" });
  assert.equal(row.documentId, doc.id);
  // Nothing was published or served from it.
  const got = await call(app, ids.teacherToken, "GET", `/api/teacher/weekly-plans/${plan.id}`);
  assert.equal(got.json().plan.status, "needs_correction");
  assert.equal(got.json().plan.inUse, false);
});

test("the filename the extractor prepends to the body never opens the first objective", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const { extractSyllabusText } = await import("../src/lib/syllabus-alignment.js");
  const { withoutFilenamePrefix } = await import("../src/lib/weekly-plan-parse-bridge.js");
  const body = Buffer.from(["Round decimals to the nearest tenth", "Estimate sums of decimals"].join("\n"), "utf8");
  const fileName = "Grade-5_Week_9_plan.txt";
  // What the parse worker stores for a readable file: "<filename words> <body>".
  const stored = (await extractSyllabusText(body, "text/plain", fileName)).text;
  assert.ok(stored.startsWith("Grade 5 Week 9 plan Round decimals"), stored);
  const doc = await insertDoc(db, ids, {
    fileName,
    mimeType: "text/plain",
    extra: { extractedText: stored, extractionStatus: "extracted", parseStatus: "parsed" },
  });
  const plan = await createPlan(app, ids, { subject: `fn-prefix-${RUN}`, weekOf: isoDay(0), documentId: doc.id });
  assert.equal(plan.state, "READY");
  assert.deepEqual(
    plan.objectives.map((o: any) => [o.text, o.sourceAnchor.line]),
    [
      ["Round decimals to the nearest tenth", 0],
      ["Estimate sums of decimals", 1],
    ],
  );
  // The ingestion pipeline's own verdict is honoured where a row carries it.
  const { documentSourceText } = await import("../src/lib/weekly-plan-parse-bridge.js");
  const row = { extractedText: "Some body text here", extractionStatus: "extracted", originalFileName: "x.pdf" };
  assert.equal(documentSourceText({ ...row, extractionFidelity: "unreadable" }).state, "unreadable");
  assert.equal(documentSourceText({ ...row, extractionOrigin: "none" }).state, "unreadable");
  assert.equal(documentSourceText({ ...row, extractionFidelity: "partial", extractionOrigin: "ocr" }).state, "readable");
  // A row that names its extractor revision is body text only — nothing is stripped from it.
  assert.deepEqual(
    documentSourceText({ extractedText: "x marks the spot", originalFileName: "x.pdf", extractorVersion: "v2" }),
    { state: "readable", text: "x marks the spot" },
  );
  assert.equal(documentSourceText({ extractedText: null, extractionStatus: "pending" }).state, "pending");
  assert.equal(documentSourceText({ extractedText: "", extractionStatus: "extracted" }).state, "unreadable");
  assert.equal(documentSourceText({ extractedText: null, extractionStatus: "pending", parseStatus: "failed" }).state, "unreadable");
  // Only an exact, whitespace-terminated prefix is dropped.
  assert.equal(withoutFilenamePrefix("Grade 5 Week 9 planning notes", fileName), "Grade 5 Week 9 planning notes");
  assert.equal(withoutFilenamePrefix("Something else", fileName), "Something else");
});

// ── retry ──────────────────────────────────────────────────────────────────
test("retry re-runs extraction under the expected revision, and a readable replacement document recovers the plan", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const bad = await insertDoc(db, ids, { fileName: INFORMATIVE_NAME, mimeType: "application/pdf", body: UNREADABLE_PDF });
  const plan = await createPlan(app, ids, { subject: `retry-${RUN}`, weekOf: isoDay(0), documentId: bad.id });
  assert.equal(plan.state, "PROCESSING");
  const url = `/api/teacher/weekly-plans/${plan.id}/retry`;

  // expectedRevision is required, and a stale one changes nothing.
  assert.equal((await call(app, ids.teacherToken, "POST", url, {})).statusCode, 400);
  const stale = await call(app, ids.teacherToken, "POST", url, { expectedRevision: 7 });
  assert.equal(stale.statusCode, 409);
  assert.equal(stale.json().code, "revision_conflict");
  assert.equal(stale.json().currentRevision, 1);
  assert.equal((await planRow(db, plan.id)).state, "PROCESSING");
  assert.equal((await call(app, ids.outsiderToken, "POST", url, { expectedRevision: 1 })).statusCode, 404);

  // Same file again: it is still unreadable — said plainly, source kept.
  const again = await call(app, ids.teacherToken, "POST", url, { expectedRevision: 1 });
  assert.equal(again.statusCode, 200, again.body);
  const failed = again.json().plan;
  assert.equal(failed.state, "NEEDS_CORRECTION");
  assert.equal(failed.status, "needs_correction");
  assert.deepEqual(failed.objectives, []);
  assert.deepEqual(failed.needsCorrection, { missing: ["objectives"], reason: "extraction_failed" });
  assert.equal(failed.documentId, bad.id);
  assert.equal(failed.revision, 2);

  // A replacement the caller did not upload is not theirs to attach.
  const foreign = await insertDoc(db, ids, {
    fileName: "other.txt",
    mimeType: "text/plain",
    body: READABLE_PLAN,
    uploadedBy: ids.outsiderId,
  });
  const notMine = await call(app, ids.teacherToken, "POST", url, { expectedRevision: 2, documentId: foreign.id });
  assert.equal(notMine.statusCode, 404);
  assert.equal(Number((await planRow(db, plan.id)).revision), 2);

  // A readable replacement: real stored bytes, extracted by the real extractor.
  const good = await insertDoc(db, ids, { fileName: "week-7.txt", mimeType: "text/plain", body: READABLE_PLAN });
  const recovered = await call(app, ids.teacherToken, "POST", url, { expectedRevision: 2, documentId: good.id });
  assert.equal(recovered.statusCode, 200, recovered.body);
  const ready = recovered.json().plan;
  assert.equal(ready.state, "READY");
  assert.equal(ready.status, "active");
  assert.equal(ready.inUse, true);
  assert.equal(ready.documentId, good.id);
  assert.equal(ready.revision, 3);
  assert.deepEqual(ready.needsCorrection, {});
  // Exactly the document's instructional lines: no heading, no teacher
  // label, and not one word of the file's name.
  assert.deepEqual(
    ready.objectives.map((o: any) => o.text),
    ["Compare fractions with unlike denominators", "Order decimals to the hundredths place"],
  );
  assert.deepEqual(ready.objectives.map((o: any) => o.sourceAnchor), [{ line: 2 }, { line: 3 }]);
  for (const o of ready.objectives) {
    assert.match(o.id, UUID_RE);
    assert.equal(o.sinceRevision, 3);
  }
  const row = await planRow(db, plan.id);
  assert.ok((row.statusEvents as any[]).some((e) => e.reason === "retry_extracted" && e.replacedDocumentId === bad.id));

  // A READY plan is corrected with PATCH, never re-extracted over.
  const onReady = await call(app, ids.teacherToken, "POST", url, { expectedRevision: 3 });
  assert.equal(onReady.statusCode, 409);
  assert.equal(onReady.json().error, "plan_not_retryable");

  // A typed plan has no document to retry.
  const typed = await createPlan(app, ids, { subject: `retry-typed-${RUN}`, objectives: ["Typed only"] });
  assert.equal(typed.state, "NEEDS_CORRECTION");
  const noDoc = await call(app, ids.teacherToken, "POST", `/api/teacher/weekly-plans/${typed.id}/retry`, {
    expectedRevision: typed.revision,
  });
  assert.equal(noDoc.statusCode, 422);
  assert.equal(noDoc.json().error, "plan_has_no_document");
});

test("a failed retry never discards what the teacher typed", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const bad = await insertDoc(db, ids, { fileName: "scan-of-plan.pdf", mimeType: "application/pdf", body: UNREADABLE_PDF });
  // Typed objectives + an unreadable attachment + no week yet.
  const plan = await createPlan(app, ids, {
    subject: `retry-typed-kept-${RUN}`,
    documentId: bad.id,
    objectives: ["Measure angles with a protractor"],
  });
  assert.equal(plan.state, "NEEDS_CORRECTION");
  assert.deepEqual(plan.needsCorrection, { missing: ["weekOf"], reason: "missing_week" });
  const res = await call(app, ids.teacherToken, "POST", `/api/teacher/weekly-plans/${plan.id}/retry`, {
    expectedRevision: 1,
  });
  assert.equal(res.statusCode, 200, res.body);
  const after = res.json().plan;
  assert.deepEqual(after.objectives.map((o: any) => o.text), ["Measure angles with a protractor"]);
  assert.equal(after.objectives[0].id, plan.objectives[0].id, "the typed objective keeps its identity");
  assert.equal(after.state, "NEEDS_CORRECTION");
  assert.deepEqual(after.needsCorrection, { missing: ["weekOf"], reason: "missing_week" });
  assert.equal((await planRow(db, plan.id)).weekStart, null, "a retry never invents the week");
});

// ── missing week ───────────────────────────────────────────────────────────
test("a missing week is named and never invented — at creation, through the bridge, and until the teacher supplies it", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const schema = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { bridgeDocumentIntoWeeklyPlans } = await import("../src/lib/weekly-plan-parse-bridge.js");

  // The document itself names a week; that is still not the plan's week.
  const doc = await insertDoc(db, ids, { fileName: "plan.pdf", mimeType: "application/pdf" });
  const plan = await createPlan(app, ids, { subject: `mw-${RUN}`, documentId: doc.id });
  assert.equal(plan.state, "PROCESSING");
  assert.deepEqual(plan.needsCorrection, { missing: ["weekOf"], reason: "missing_week" });
  await db
    .update(schema.curriculumDocuments)
    .set({
      extractedText: ["Week of September 14, 2026", "Identify the main idea of a passage"].join("\n"),
      extractionStatus: "extracted",
    })
    .where(eq(schema.curriculumDocuments.id, doc.id));
  await bridgeDocumentIntoWeeklyPlans(db, doc.id);
  const row = await planRow(db, plan.id);
  assert.equal(row.state, "NEEDS_CORRECTION", "objectives without a week are not a usable plan");
  assert.equal(row.weekStart, null);
  assert.equal(row.weekEnd, null);
  assert.deepEqual(row.needsCorrection, { missing: ["weekOf"], reason: "missing_week" });
  assert.deepEqual((row.objectives as any[]).map((o) => o.text), ["Identify the main idea of a passage"]);

  const listed = await call(
    app,
    ids.teacherToken,
    "GET",
    `/api/teacher/weekly-plans?contextType=LEARNER&contextId=${ids.learnerId}&subject=${encodeURIComponent(`mw-${RUN}`)}`,
  );
  const [seen] = listed.json().plans;
  assert.equal(seen.status, "needs_correction");
  assert.equal(seen.inUse, false);

  const fixed = await call(app, ids.teacherToken, "PATCH", `/api/teacher/weekly-plans/${plan.id}`, {
    expectedRevision: Number(row.revision),
    weekOf: isoDay(0),
  });
  assert.equal(fixed.statusCode, 200, fixed.body);
  assert.equal(fixed.json().plan.state, "READY");
  assert.deepEqual(fixed.json().plan.needsCorrection, {});
  // Supplying the week did not change what the objectives are.
  assert.deepEqual(fixed.json().plan.objectives.map((o: any) => o.id), (row.objectives as any[]).map((o) => o.id));
});

// ── readOnly / inUse ───────────────────────────────────────────────────────
test("reads carry readOnly, and inUse marks only the plan the resolver is serving", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const schema = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const subject = `inuse-${RUN}`;
  const current = await createPlan(app, ids, { subject, weekOf: isoDay(0), objectives: ["This week"] });
  const next = await createPlan(app, ids, { subject, weekOf: isoDay(7), objectives: ["Next week"] });
  const broken = await createPlan(app, ids, { subject, objectives: ["No week yet"] });
  assert.equal(current.inUse, true);
  assert.equal(next.status, "scheduled");
  assert.equal(next.inUse, false);
  assert.equal(broken.inUse, false);

  const listUrl = `/api/teacher/weekly-plans?contextType=LEARNER&contextId=${ids.learnerId}&subject=${encodeURIComponent(subject)}`;
  const list = await call(app, ids.teacherToken, "GET", listUrl);
  assert.equal(list.statusCode, 200);
  assert.equal(list.json().readOnly, false);
  const inUse = Object.fromEntries(list.json().plans.map((p: any) => [p.id, p.inUse]));
  assert.deepEqual(inUse, { [current.id]: true, [next.id]: false, [broken.id]: false });

  const one = await call(app, ids.teacherToken, "GET", `/api/teacher/weekly-plans/${current.id}`);
  assert.equal(one.statusCode, 200);
  assert.equal(one.json().readOnly, false);
  assert.equal(one.json().plan.id, current.id);
  assert.equal(one.json().plan.inUse, true);
  // No authority → not found, for the list and for the single read.
  assert.equal((await call(app, ids.outsiderToken, "GET", `/api/teacher/weekly-plans/${current.id}`)).statusCode, 404);
  assert.equal((await call(app, ids.outsiderToken, "GET", listUrl)).statusCode, 404);
  assert.equal((await call(app, ids.teacherToken, "GET", `/api/teacher/weekly-plans/${randomUUID()}`)).statusCode, 404);

  // The resolver stops serving a LEARNER plan whose author no longer teaches
  // the learner; `inUse` must agree. A second, still-live teacher of the same
  // learner reads the list while the author's grant is revoked.
  const [second] = await db
    .insert(schema.learnerTeachers)
    .values({
      tenantId: ids.tenantId,
      learnerId: ids.learnerId,
      teacherEmail: `rc-o-${RUN}@test.local`,
      teacherUserId: ids.outsiderId,
      invitedBy: ids.teacherId,
      status: "ACCEPTED",
    } as any)
    .returning();
  try {
    const before = await call(app, ids.outsiderToken, "GET", listUrl);
    assert.equal(before.statusCode, 200, before.body);
    assert.equal(before.json().plans.find((p: any) => p.id === current.id).inUse, true);
    await db.update(schema.learnerTeachers).set({ status: "REVOKED" }).where(eq(schema.learnerTeachers.id, ids.linkId));
    assert.equal((await call(app, ids.teacherToken, "GET", listUrl)).statusCode, 404);
    const during = await call(app, ids.outsiderToken, "GET", listUrl);
    assert.equal(during.statusCode, 200);
    const seen = during.json().plans.find((p: any) => p.id === current.id);
    assert.equal(seen.status, "active", "the plan row itself is unchanged");
    assert.equal(seen.inUse, false, "but it is not being served");
  } finally {
    await db.update(schema.learnerTeachers).set({ status: "ACCEPTED" }).where(eq(schema.learnerTeachers.id, ids.linkId));
    await db.delete(schema.learnerTeachers).where(eq(schema.learnerTeachers.id, second.id));
  }
  assert.equal((await call(app, ids.teacherToken, "GET", `/api/teacher/weekly-plans/${current.id}`)).json().plan.inUse, true);

  // Withdrawn → no longer served.
  const gone = await call(app, ids.teacherToken, "POST", `/api/teacher/weekly-plans/${current.id}/withdraw`, {
    expectedRevision: current.revision,
  });
  assert.equal(gone.json().plan.inUse, false);
  const after = await call(app, ids.teacherToken, "GET", listUrl);
  assert.ok(after.json().plans.every((p: any) => p.inUse === false));
});

// ── migration 0405 ─────────────────────────────────────────────────────────
test("migration 0405 gives legacy objectives an id, keeps existing ids, and is idempotent", { skip: SKIP }, async () => {
  const { db, ids } = await bootstrap();
  const schema = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const keptId = randomUUID();
  const [legacy] = await db
    .insert(schema.weeklyPlans)
    .values({
      tenantId: ids.tenantId,
      createdBy: ids.teacherId,
      scopeType: "LEARNER",
      scopeId: ids.learnerId,
      subject: `mig-${RUN}`,
      weekStart: isoDay(-30),
      weekEnd: isoDay(-24),
      objectives: [
        { orderIndex: 0, text: "Legacy first" },
        { orderIndex: 1, text: "Already identified", id: keptId },
        { orderIndex: 2, text: "Legacy third", skillRefs: [] },
      ],
      state: "READY",
      revision: 4,
    } as any)
    .returning();
  const here = path.dirname(fileURLToPath(import.meta.url));
  const migration = readFileSync(
    path.resolve(here, "../../../packages/db/drizzle/0405_weekly_plan_objective_ids.sql"),
    "utf8",
  );
  await db.execute(sql.raw(migration));
  const once = await planRow(db, legacy.id);
  const objs = once.objectives as any[];
  assert.deepEqual(objs.map((o) => o.text), ["Legacy first", "Already identified", "Legacy third"]);
  assert.match(objs[0].id, UUID_RE);
  assert.equal(objs[1].id, keptId);
  assert.match(objs[2].id, UUID_RE);
  assert.deepEqual(objs[2].skillRefs, []);
  assert.equal(new Set(objs.map((o) => o.id)).size, 3);
  assert.equal(Number(once.revision), 4, "a backfill is not a teacher revision");

  await db.execute(sql.raw(migration));
  const twice = await planRow(db, legacy.id);
  assert.deepEqual((twice.objectives as any[]).map((o) => o.id), objs.map((o) => o.id));
});
