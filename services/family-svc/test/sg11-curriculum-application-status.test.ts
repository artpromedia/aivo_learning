/**
 * SG11 — `GET /api/teacher/curriculum/versions/:versionId/application-status`.
 *
 * Real Postgres (migration 0395 applied by provisionTestDatabase). The
 * publication goes through the canonical `publishCurriculumVersion` helper;
 * the receipts are written the way brain-svc writes them (their lifecycle
 * is pinned in brain-svc's test_sg11_pacing_application_receipts_realdb).
 * Pins:
 *   - a committed publication with its event still queued is `pending`,
 *     never `applied`;
 *   - a delivered event with no receipt is `unknown`, never `applied`;
 *   - `pending` / `failed` / `applied` come from the receipt, and `applied`
 *     needs every live scope applied;
 *   - a receipt row claiming applied without an applied time fails closed;
 *   - teacher role, ownership (404 for another teacher), invalid id;
 *   - a draft with no live assignment is `unknown` with no scopes.
 *
 * Evidence level: DB-contract. No real brain-svc process or outbox drain
 * worker runs here.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { rollUpPacingStatus, scopeStatusFromReceipt } from "../src/routes/curriculum-application-status.js";

const SKIP = dbSuiteSkip();
const RUN = randomUUID().slice(0, 8);

// ---------------------------------------------------------------------------
// Pure mapping (always runs)
// ---------------------------------------------------------------------------

const receipt = (over: Record<string, unknown> = {}) => ({
  id: "r1",
  curriculumAssignmentId: "a1",
  status: "applied",
  detail: null,
  appliedAt: new Date("2026-09-01T10:00:00Z"),
  pendingLearnerIds: [],
  ...over,
});

test("no receipt: queued event is pending, dead-lettered is failed, delivered or absent is unknown", () => {
  for (const status of ["pending", "delivering", "failed"]) {
    const out = scopeStatusFromReceipt(undefined, { idempotencyKey: "k", status });
    assert.equal(out.status, "pending", status);
    assert.equal(out.detail, "event_queued");
    assert.equal(out.receiptId, null);
  }
  assert.equal(scopeStatusFromReceipt(undefined, { idempotencyKey: "k", status: "dead_letter" }).status, "failed");
  // The publish acknowledgement (a delivered event) alone is not "applied".
  assert.equal(scopeStatusFromReceipt(undefined, { idempotencyKey: "k", status: "delivered" }).status, "unknown");
  assert.equal(scopeStatusFromReceipt(undefined, undefined).status, "unknown");
  assert.equal(scopeStatusFromReceipt(undefined, { idempotencyKey: "k", status: "something-new" }).status, "unknown");
});

test("a receipt is applied only with an applied time and nobody pending; unknown statuses stay neutral", () => {
  assert.equal(scopeStatusFromReceipt(receipt(), undefined).status, "applied");
  assert.equal(scopeStatusFromReceipt(receipt({ appliedAt: null }), undefined).status, "unknown");
  assert.equal(scopeStatusFromReceipt(receipt({ pendingLearnerIds: ["l1"] }), undefined).status, "unknown");
  assert.equal(scopeStatusFromReceipt(receipt({ pendingLearnerIds: null }), undefined).status, "unknown");
  assert.equal(scopeStatusFromReceipt(receipt({ status: "pending" }), undefined).status, "pending");
  assert.equal(scopeStatusFromReceipt(receipt({ status: "failed" }), undefined).status, "failed");
  assert.equal(scopeStatusFromReceipt(receipt({ status: "superseded" }), undefined).status, "unknown");
  assert.equal(scopeStatusFromReceipt(receipt({ status: "completed" }), undefined).status, "unknown");
  // Free text in a receipt detail is never echoed to the client.
  assert.equal(scopeStatusFromReceipt(receipt({ detail: "<script>" }), undefined).detail, null);
  assert.equal(
    scopeStatusFromReceipt(receipt({ status: "pending", detail: "awaiting_effective_date" }), undefined).detail,
    "awaiting_effective_date",
  );
});

test("roll-up: one failed, pending or unknown scope decides; applied needs every scope", () => {
  const at = (iso: string) => new Date(iso);
  const applied = (id: string, iso: string) => ({ status: "applied" as const, receiptId: id, appliedAt: at(iso) });
  assert.deepEqual(rollUpPacingStatus([]), { status: "unknown", receiptId: null, appliedAt: null });
  assert.deepEqual(
    rollUpPacingStatus([applied("r1", "2026-09-01T10:00:00Z"), applied("r2", "2026-09-01T11:00:00Z")]),
    { status: "applied", receiptId: "r2", appliedAt: "2026-09-01T11:00:00.000Z" },
  );
  const mixed = [
    applied("r1", "2026-09-01T10:00:00Z"),
    { status: "unknown" as const, receiptId: null, appliedAt: null },
    { status: "pending" as const, receiptId: "r3", appliedAt: null },
  ];
  assert.deepEqual(rollUpPacingStatus(mixed), { status: "pending", receiptId: "r3", appliedAt: null });
  assert.equal(rollUpPacingStatus([...mixed, { status: "failed", receiptId: "r4", appliedAt: null }]).status, "failed");
  assert.equal(rollUpPacingStatus(mixed.slice(0, 2)).status, "unknown");
});

// ---------------------------------------------------------------------------
// Route against real Postgres
// ---------------------------------------------------------------------------

let _shared: { app: any; db: any } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerCurriculumApplicationStatusRoutes } = await import("../src/routes/curriculum-application-status.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerCurriculumApplicationStatusRoutes(app);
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
const uniq = (p: string) => `${p}-${RUN}-${++counter}`;

async function auth(user: any, tenantId: string, role: string) {
  const { signJWT } = await import("@aivo/security");
  return { authorization: `Bearer ${await signJWT({ sub: user.id, tenantId, role, email: user.email }, "10m")}` };
}

async function world(db: any) {
  const s = await import("@aivo/db");
  const [tenant] = await db.insert(s.tenants).values({ name: uniq("sg11"), type: "B2B_DISTRICT" } as any).returning();
  const mk = async (role: string, name: string) =>
    (
      await db
        .insert(s.users)
        .values({ tenantId: tenant.id, name, role, email: `${uniq(role.toLowerCase())}@test.local`, emailVerified: true } as any)
        .returning()
    )[0];
  const parent = await mk("PARENT", "Parent");
  const teacher = await mk("TEACHER", "Ms Rivera");
  const otherTeacher = await mk("TEACHER", "Mr Other");
  const learners: any[] = [];
  for (const name of ["Kid A", "Kid B"]) {
    const user = await mk("LEARNER", name);
    const [learner] = await db
      .insert(s.learners)
      .values({ tenantId: tenant.id, userId: user.id, parentId: parent.id, name, gradeLevel: "4" } as any)
      .returning();
    learners.push(learner);
  }
  return { tenant, parent, teacher, otherTeacher, learners };
}

async function draftVersion(db: any, w: any) {
  const s = await import("@aivo/db");
  const [source] = await db
    .insert(s.curriculumSources)
    .values({
      tenantId: w.tenant.id,
      authorityType: "classroom_teacher",
      authorityName: "Ms Rivera",
      authorityRef: w.teacher.id,
      sourceType: "teacher_upload",
      createdBy: w.teacher.id,
    } as any)
    .returning();
  const [version] = await db
    .insert(s.curriculumVersions)
    .values({
      tenantId: w.tenant.id,
      sourceId: source.id,
      title: "Grade 4 Math",
      subject: "math",
      gradeLevel: "4",
      termCount: 4,
      status: "NEEDS_REVIEW",
      versionNumber: 1,
      provenance: {},
      createdBy: w.teacher.id,
    } as any)
    .returning();
  const [unit] = await db
    .insert(s.curriculumVersionUnits)
    .values({ versionId: version.id, orderIndex: 0, title: "Whole-number word problems", durationWeeks: 3 } as any)
    .returning();
  await db
    .insert(s.curriculumUnitObjectives)
    .values({ unitId: unit.id, orderIndex: 0, objectiveText: "Solve multi-step whole-number word problems" } as any);
  return version;
}

/** Publish through the canonical helper, one LEARNER scope per learner. */
async function publish(db: any, w: any, version: any) {
  const { publishCurriculumVersion } = await import("@aivo/db");
  const today = new Date().toISOString().slice(0, 10);
  const out: any = await publishCurriculumVersion(db, {
    versionId: version.id,
    actorId: w.teacher.id,
    actorRole: "TEACHER",
    tenantId: w.tenant.id,
    effectiveFrom: today,
    calendarToday: today,
    scopes: w.learners.map((l: any) => ({ scopeType: "LEARNER", scopeId: l.id })),
    authorityLevel: "teacher",
    reason: "teacher_publish",
    publishableStatuses: ["NEEDS_REVIEW", "APPROVED"],
    acceptUnverifiedStandards: true,
    sourceService: "family-svc-test",
    idempotencyKey: uniq("sg11-publish"),
  } as any);
  assert.equal(out.ok, true, out.ok ? "" : out.message);
  return out;
}

async function liveAssignments(db: any, versionId: string) {
  const s = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  return db.select().from(s.curriculumAssignments).where(eq(s.curriculumAssignments.curriculumVersionId, versionId));
}

async function writeReceipt(db: any, w: any, version: any, assignment: any, over: Record<string, unknown> = {}) {
  const s = await import("@aivo/db");
  const [row] = await db
    .insert(s.pacingApplicationReceipts)
    .values({
      idempotencyKey: uniq(`curriculum-assignment-live|${assignment.id}`),
      eventType: "curriculum.assignment.published",
      tenantId: w.tenant.id,
      curriculumVersionId: version.id,
      curriculumAssignmentId: assignment.id,
      scopeType: assignment.scopeType,
      scopeId: assignment.scopeId,
      subject: "math",
      status: "pending",
      detail: "fan_out_in_progress",
      learnersTotal: 1,
      pendingLearnerIds: [assignment.scopeId],
      ...over,
    } as any)
    .returning();
  return row;
}

const applied = { status: "applied", detail: null, learnersApplied: 1, pendingLearnerIds: [], appliedAt: new Date() };

async function get(app: any, versionId: string, headers: Record<string, string>) {
  return app.inject({ method: "GET", url: `/api/teacher/curriculum/versions/${versionId}/application-status`, headers });
}

test("a committed publication is pending while its event is queued, unknown once delivered without a receipt", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const s = await import("@aivo/db");
  const { inArray } = await import("drizzle-orm");
  const w = await world(db);
  const version = await draftVersion(db, w);
  const headers = await auth(w.teacher, w.tenant.id, "TEACHER");

  // Draft: nothing governs anyone yet.
  const draft = await get(app, version.id, headers);
  assert.equal(draft.statusCode, 200);
  assert.deepEqual(draft.json(), {
    versionId: version.id,
    pacing: { status: "unknown", receiptId: null, appliedAt: null },
    scopes: [],
  });

  await publish(db, w, version);
  const assignments = await liveAssignments(db, version.id);
  assert.equal(assignments.length, 2, "one live assignment per learner scope");

  // Publication committed + event enqueued: that is NOT pacing applied.
  const queued = (await get(app, version.id, headers)).json();
  assert.equal(queued.pacing.status, "pending");
  assert.equal(queued.pacing.receiptId, null);
  assert.equal(queued.pacing.appliedAt, null);
  assert.equal(queued.scopes.length, 2);
  for (const scope of queued.scopes) {
    assert.equal(scope.scopeType, "LEARNER");
    assert.equal(scope.status, "pending");
    assert.equal(scope.detail, "event_queued");
    assert.equal(scope.receiptId, null);
  }

  // The drain delivered the events (2xx from brain-svc) but no receipt
  // exists: an acknowledgement alone proves nothing about pacing.
  await db
    .update(s.adaptiveEventOutbox)
    .set({ status: "delivered", deliveredAt: new Date() })
    .where(inArray(s.adaptiveEventOutbox.idempotencyKey, assignments.map((a: any) => `curriculum-assignment-live|${a.id}`)));
  const acked = (await get(app, version.id, headers)).json();
  assert.equal(acked.pacing.status, "unknown");
  assert.equal(acked.pacing.appliedAt, null);
  assert.ok(acked.scopes.every((sc: any) => sc.status === "unknown" && sc.detail === "no_receipt"));
});

test("status follows the receipts: pending → failed → applied only when every scope is applied", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const s = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const w = await world(db);
  const version = await draftVersion(db, w);
  const headers = await auth(w.teacher, w.tenant.id, "TEACHER");
  await publish(db, w, version);
  const [a1, a2] = await liveAssignments(db, version.id);

  const r1 = await writeReceipt(db, w, version, a1, applied);
  const r2 = await writeReceipt(db, w, version, a2);
  const half = (await get(app, version.id, headers)).json();
  assert.equal(half.pacing.status, "pending", "one applied scope does not make the version applied");
  assert.equal(half.pacing.receiptId, r2.id);
  assert.equal(half.pacing.appliedAt, null);
  const byScope = Object.fromEntries(half.scopes.map((sc: any) => [sc.scopeId, sc]));
  assert.equal(byScope[a1.scopeId].status, "applied");
  assert.equal(byScope[a1.scopeId].receiptId, r1.id);
  assert.equal(byScope[a2.scopeId].status, "pending");
  assert.equal(byScope[a2.scopeId].detail, "fan_out_in_progress");

  await db
    .update(s.pacingApplicationReceipts)
    .set({ status: "failed", detail: "refresh_failed", learnersFailed: 1, attempts: 5 })
    .where(eq(s.pacingApplicationReceipts.id, r2.id));
  const failed = (await get(app, version.id, headers)).json();
  assert.equal(failed.pacing.status, "failed");
  assert.equal(failed.pacing.receiptId, r2.id);
  assert.equal(failed.pacing.appliedAt, null);

  const appliedAt = new Date(Date.now() + 1000);
  await db
    .update(s.pacingApplicationReceipts)
    .set({ ...applied, appliedAt })
    .where(eq(s.pacingApplicationReceipts.id, r2.id));
  const done = (await get(app, version.id, headers)).json();
  assert.deepEqual(done.pacing, { status: "applied", receiptId: r2.id, appliedAt: appliedAt.toISOString() });
  assert.ok(done.scopes.every((sc: any) => sc.status === "applied" && typeof sc.receiptId === "string"));

  // A stale (superseded) receipt for the same assignment never hides the
  // applied one, and an ended assignment drops out of the live scopes.
  await writeReceipt(db, w, version, a1, {
    status: "superseded",
    detail: "stale_event_after_end",
    pendingLearnerIds: [],
    acceptedAt: new Date(Date.now() + 60_000),
  });
  assert.equal((await get(app, version.id, headers)).json().pacing.status, "applied");
  await db.update(s.curriculumAssignments).set({ status: "ended" }).where(eq(s.curriculumAssignments.id, a2.id));
  const afterEnd = (await get(app, version.id, headers)).json();
  assert.equal(afterEnd.scopes.length, 1);
  assert.equal(afterEnd.scopes[0].scopeId, a1.scopeId);
});

test("authority: teacher role, ownership and a valid id are all required", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await world(db);
  const version = await draftVersion(db, w);
  await publish(db, w, version);
  const [a1] = await liveAssignments(db, version.id);
  await writeReceipt(db, w, version, a1, applied);

  assert.equal((await get(app, version.id, {})).statusCode, 401);
  assert.equal((await get(app, version.id, await auth(w.parent, w.tenant.id, "PARENT"))).statusCode, 403);
  const other = await get(app, version.id, await auth(w.otherTeacher, w.tenant.id, "TEACHER"));
  assert.equal(other.statusCode, 404, "another teacher's version is not found, and leaks no status");
  assert.equal(other.json().pacing, undefined);
  const headers = await auth(w.teacher, w.tenant.id, "TEACHER");
  assert.equal((await get(app, "not-a-uuid", headers)).statusCode, 400);
  assert.equal((await get(app, randomUUID(), headers)).statusCode, 404);
});
