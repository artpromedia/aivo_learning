/**
 * Durable school-admin persistence — route + store behavior.
 *
 * These tests inject the in-memory store implementations directly (via the
 * optional `store` argument on each register* function), so they exercise
 * the full Fastify wiring and the store contract. Scope resolution AND the
 * durable-operation lifecycle (transactional audit + operation receipt,
 * admin-estate Prompt 4) run against the real test database when
 * DATABASE_URL is set — mutations now genuinely commit audit rows, so a
 * fake db is no longer enough for them, so the MUTATION tests skip
 * without DATABASE_URL (CI's verify job runs db-less; the real path is
 * covered by the integration + full-stack certification suites); read-only
 * tests still tolerate the fake. The Postgres store variants are covered by their own integration
 * tests.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { signJWT } from "@aivo/security";
import { createDb, createSchoolScopeFakeDb, schools, tenants } from "@aivo/db";
import { templateCsv } from "@aivo/learner-import";
import { registerClassroomRoutes } from "../src/routes/classrooms.js";
import { registerNotificationRoutes } from "../src/routes/notifications.js";
import { registerLearnerImportRoutes } from "../src/routes/learner-import.js";
import { InMemoryClassroomStore, selectClassroomStore } from "../src/stores/classroom-store.js";
import { InMemoryNotificationStore } from "../src/stores/notification-store.js";
import { InMemoryLearnerImportStore } from "../src/stores/learner-import-store.js";

// DELIBERATELY DIFFERENT ids for the tenant and its school (school-scope
// canonicalization): the routes authorize the organization and the school
// independently through the shared resolver — the former
// payload.tenantId === :schoolId equality is the defect these fixtures
// must never reintroduce.
const TENANT = "aaaa0000-1111-4000-8000-0000000000aa";
const SCHOOL = "bbbb0000-2222-4000-8000-0000000000bb";
const OTHER_TENANT = "cccc0000-3333-4000-8000-0000000000cc";

async function adminAuth() {
  const token = await signJWT({
    sub: "00000000-0000-0000-0000-000000000001",
    role: "SCHOOL_ADMIN",
    email: "admin@aivo.dev",
    tenantId: TENANT,
    name: "Test Admin",
  } as any);
  return { Authorization: `Bearer ${token}` };
}

// Fixture db for the scope guard AND the durable-operation lifecycle: one
// single-campus (B2B_SCHOOL) tenant whose canonical school record is
// SCHOOL. With DATABASE_URL the fixtures are seeded into the real test
// database (idempotently — fixed ids, ON CONFLICT DO NOTHING) so mutation
// routes can commit their transactional audit + receipt rows; without it,
// the read-only tests fall back to the structural fake.
const realDb = process.env.DATABASE_URL ? createDb(process.env.DATABASE_URL) : null;
let seeded = false;

async function scopeDb(): Promise<any> {
  if (!realDb) {
    return createSchoolScopeFakeDb({
      tenants: [
        { id: TENANT, type: "B2B_SCHOOL", name: "Store-Test School" },
        { id: OTHER_TENANT, type: "B2B_SCHOOL", name: "Other School" },
      ],
      schools: [{ id: SCHOOL, tenantId: TENANT, name: "Store-Test Campus" }],
    });
  }
  if (!seeded) {
    await realDb
      .insert(tenants)
      .values([
        { id: TENANT, name: "Store-Test School", type: "B2B_SCHOOL" },
        { id: OTHER_TENANT, name: "Other School", type: "B2B_SCHOOL" },
      ])
      .onConflictDoNothing();
    await realDb
      .insert(schools)
      .values([{ id: SCHOOL, tenantId: TENANT, name: "Store-Test Campus" }])
      .onConflictDoNothing();
    seeded = true;
  }
  return realDb;
}

// --- classrooms ------------------------------------------------------------

test("classroom CRUD + roster persists through the injected store", { skip: !process.env.DATABASE_URL && "mutations commit real audit+receipt rows (Prompt 4) — DATABASE_URL required" }, async () => {
  const store = new InMemoryClassroomStore();
  const app = Fastify({ logger: false });
  registerClassroomRoutes(app, await scopeDb(), store);
  await app.ready();
  const headers = await adminAuth();
  try {
    // Create
    const created = await app.inject({
      method: "POST",
      url: `/admin/schools/${SCHOOL}/classrooms`,
      headers,
      payload: { name: "Room A", grade: "5", teacherIds: ["t1"] },
    });
    assert.equal(created.statusCode, 201);
    const cls = created.json() as { id: string };
    assert.ok(cls.id.startsWith("cls_"));

    // The store actually holds it.
    assert.equal((await store.get(cls.id))?.name, "Room A");

    // List with teacher filter
    const list = await app.inject({
      method: "GET",
      url: `/admin/schools/${SCHOOL}/classrooms?teacherId=t1`,
      headers,
    });
    assert.equal(list.json().total, 1);

    // Roster add
    const roster = await app.inject({
      method: "POST",
      url: `/admin/schools/${SCHOOL}/classrooms/${cls.id}/roster`,
      headers,
      payload: { addLearnerIds: ["l1", "l2"], addCoTeacherIds: ["c1"] },
    });
    assert.equal(roster.statusCode, 200);
    const stored = await store.get(cls.id);
    assert.deepEqual(stored?.learnerIds, ["l1", "l2"]);
    assert.deepEqual(stored?.coTeacherIds, ["c1"]);

    // Delete
    const del = await app.inject({
      method: "DELETE",
      url: `/admin/schools/${SCHOOL}/classrooms/${cls.id}`,
      headers,
    });
    assert.equal(del.statusCode, 200);
    assert.equal(await store.get(cls.id), undefined);
  } finally {
    await app.close();
  }
});

test("classroom roster GET resolves names + counts (empty roster, no db)", async () => {
  const store = new InMemoryClassroomStore();
  await store.insert({
    id: "cls_r",
    schoolId: SCHOOL,
    name: "Room R",
    grade: "3",
    teacherIds: [],
    coTeacherIds: [],
    learnerIds: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  const app = Fastify({ logger: false });
  registerClassroomRoutes(app, await scopeDb(), store);
  await app.ready();
  const headers = await adminAuth();
  try {
    const res = await app.inject({
      method: "GET",
      url: `/admin/schools/${SCHOOL}/classrooms/cls_r/roster`,
      headers,
    });
    assert.equal(res.statusCode, 200);
    const body = res.json() as {
      name: string;
      grade: string | null;
      teachers: unknown[];
      coTeachers: unknown[];
      learners: unknown[];
      counts: { learners: number; teachers: number };
    };
    assert.equal(body.name, "Room R");
    assert.equal(body.grade, "3");
    assert.deepEqual(body.teachers, []);
    assert.deepEqual(body.coTeachers, []);
    assert.deepEqual(body.learners, []);
    assert.deepEqual(body.counts, { learners: 0, teachers: 0 });

    // A classroom that is not in the caller's school is 404 on the roster too.
    await store.insert({
      id: "cls_other",
      schoolId: "other-school",
      name: "Elsewhere",
      grade: null,
      teacherIds: [],
      coTeacherIds: [],
      learnerIds: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    const notFound = await app.inject({
      method: "GET",
      url: `/admin/schools/${SCHOOL}/classrooms/cls_other/roster`,
      headers,
    });
    assert.equal(notFound.statusCode, 404);
  } finally {
    await app.close();
  }
});

test("classroom routes reject a cross-school id with 404", async () => {
  const store = new InMemoryClassroomStore();
  await store.insert({
    id: "cls_x",
    schoolId: "other-school",
    name: "Elsewhere",
    grade: null,
    teacherIds: [],
    coTeacherIds: [],
    learnerIds: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  const app = Fastify({ logger: false });
  registerClassroomRoutes(app, await scopeDb(), store);
  await app.ready();
  const headers = await adminAuth();
  try {
    const res = await app.inject({
      method: "GET",
      url: `/admin/schools/${SCHOOL}/classrooms/cls_x`,
      headers,
    });
    assert.equal(res.statusCode, 404);
  } finally {
    await app.close();
  }
});

test("classroom routes refuse a SCHOOL_ADMIN from another school (403 IDOR guard, S-04)", async () => {
  const store = new InMemoryClassroomStore();
  const app = Fastify({ logger: false });
  registerClassroomRoutes(app, await scopeDb(), store);
  await app.ready();
  // Token scoped to a DIFFERENT tenant than the school in the URL.
  const otherToken = await signJWT({
    sub: "00000000-0000-0000-0000-000000000002",
    role: "SCHOOL_ADMIN",
    email: "other@aivo.dev",
    tenantId: OTHER_TENANT,
  } as any);
  try {
    const res = await app.inject({
      method: "GET",
      url: `/admin/schools/${SCHOOL}/classrooms`,
      headers: { Authorization: `Bearer ${otherToken}` },
    });
    assert.equal(res.statusCode, 403);
    assert.equal((res.json() as any).error, "school_not_in_tenant");
  } finally {
    await app.close();
  }
});

// --- notifications ---------------------------------------------------------

test("notification matrix seeds a default then persists an update", { skip: !process.env.DATABASE_URL && "mutations commit real audit+receipt rows (Prompt 4) — DATABASE_URL required" }, async () => {
  const store = new InMemoryNotificationStore();
  const app = Fastify({ logger: false });
  registerNotificationRoutes(app, await scopeDb(), store);
  await app.ready();
  const headers = await adminAuth();
  try {
    const initial = await app.inject({
      method: "GET",
      url: `/admin/schools/${SCHOOL}/notifications`,
      headers,
    });
    assert.equal(initial.statusCode, 200);
    const body = initial.json() as { matrix: Record<string, Record<string, boolean>> };
    // Admin defaults on, teacher off.
    assert.equal(body.matrix.classroom_created.school_admin, true);
    assert.equal(body.matrix.classroom_created.teacher, false);

    const updated = { classroom_created: { teacher: true } };
    const put = await app.inject({
      method: "PUT",
      url: `/admin/schools/${SCHOOL}/notifications`,
      headers,
      payload: { matrix: updated },
    });
    assert.equal(put.statusCode, 200);
    assert.deepEqual(await store.getRaw(SCHOOL), updated);
  } finally {
    await app.close();
  }
});

// --- learner import --------------------------------------------------------

async function waitForJob(
  app: ReturnType<typeof Fastify>,
  headers: Record<string, string>,
  jobId: string,
): Promise<any> {
  for (let i = 0; i < 50; i++) {
    const res = await app.inject({
      method: "GET",
      url: `/admin/schools/${SCHOOL}/learners/import/${jobId}`,
      headers,
    });
    const body = res.json() as { status: string };
    if (body.status === "done" || body.status === "failed") return body;
    await new Promise((r) => setTimeout(r, 5));
  }
  throw new Error("job did not finish");
}

test("learner import runs, persists rows, and is idempotent on re-run", async () => {
  const store = new InMemoryLearnerImportStore();
  const app = Fastify({ logger: false });
  registerLearnerImportRoutes(app, await scopeDb(), store);
  await app.ready();
  const headers = await adminAuth();
  const csvText = templateCsv();
  try {
    // Dry-run sees both rows as adds (nothing imported yet).
    const dry = await app.inject({
      method: "POST",
      url: `/admin/schools/${SCHOOL}/learners/import/run`,
      headers,
      payload: { csvText, dryRun: true },
    });
    assert.equal(dry.json().adds, 2);
    assert.equal(dry.json().updates, 0);

    // Real run.
    const run = await app.inject({
      method: "POST",
      url: `/admin/schools/${SCHOOL}/learners/import/run`,
      headers,
      payload: { csvText },
    });
    const { jobId } = run.json() as { jobId: string };
    const done = await waitForJob(app, headers, jobId);
    assert.equal(done.status, "done");
    assert.equal(done.summary.created, 2);

    // Rows are now durable in the STAGING store.
    assert.equal((await store.existingExternalIds(SCHOOL)).size, 2);

    // F-21: staged rows were PROMOTED into real, countable learners.
    assert.equal(await store.countLearners(SCHOOL), 2);

    // A second dry-run now classifies both as updates.
    const dry2 = await app.inject({
      method: "POST",
      url: `/admin/schools/${SCHOOL}/learners/import/run`,
      headers,
      payload: { csvText, dryRun: true },
    });
    assert.equal(dry2.json().updates, 2);
    assert.equal(dry2.json().adds, 0);
  } finally {
    await app.close();
  }
});

test("promoteLearners is idempotent and reports per-row partial failures (F-21)", async () => {
  const store = new InMemoryLearnerImportStore();
  const rows = [
    { rowNumber: 1, external_id: "ext-1", first_name: "Ada", last_name: "Lovelace", grade: 5, dob: "2014-01-01", email_parent: "p1@x.dev", language_pref: "en", iep_flag: true, "504_flag": false },
    { rowNumber: 2, external_id: "ext-2", first_name: "Alan", last_name: "Turing", grade: 6, dob: "2013-01-01", email_parent: null, language_pref: null, iep_flag: false, "504_flag": false },
  ];
  await store.upsertLearners(SCHOOL, rows as any);

  // First promotion creates both real learners.
  const first = await store.promoteLearners(SCHOOL, ["ext-1", "ext-2"]);
  assert.equal(first.promoted, 2);
  assert.equal(first.failed, 0);
  assert.deepEqual(first.results.map((r) => r.status).sort(), ["created", "created"]);
  assert.ok(first.results.every((r) => r.learnerId));
  assert.equal(await store.countLearners(SCHOOL), 2);

  // Re-promoting the same rows updates in place (no duplicates) — idempotent.
  const again = await store.promoteLearners(SCHOOL, ["ext-1", "ext-2"]);
  assert.deepEqual(again.results.map((r) => r.status).sort(), ["updated", "updated"]);
  assert.equal(await store.countLearners(SCHOOL), 2);

  // A row not present in staging is a per-row failure, not a batch abort.
  const partial = await store.promoteLearners(SCHOOL, ["ext-1", "ext-missing"]);
  assert.equal(partial.promoted, 1);
  assert.equal(partial.failed, 1);
  assert.equal(partial.results.find((r) => r.externalId === "ext-missing")?.status, "failed");
  assert.equal(await store.countLearners(SCHOOL), 2);
});

test("bulk import enforces the tenant seat cap (F-21b): overflow rows are rejected", async () => {
  const { planSeatAllocation } = await import("../src/stores/learner-import-store.js");
  // Pure allocator: 2 seats used, cap 3 → only 1 new add fits; updates are free.
  const existing = new Set(["ext-1"]); // ext-1 already promoted (an update, free)
  const staged = ["ext-1", "ext-2", "ext-3", "ext-4"]; // 1 update + 3 new adds
  const plan = planSeatAllocation({ seatLimit: 3, used: 2 }, existing, staged);
  // 1 seat available → the update + exactly 1 new add promote; 2 adds rejected.
  assert.deepEqual(plan.allowed.sort(), ["ext-1", "ext-2"]);
  assert.deepEqual(plan.rejected.sort(), ["ext-3", "ext-4"]);
  // Unlimited (null) cap promotes everything.
  const unlimited = planSeatAllocation({ seatLimit: null, used: 999 }, existing, staged);
  assert.equal(unlimited.rejected.length, 0);

  // End-to-end: a run against a 1-seat tenant promotes only the first learner.
  const store = new InMemoryLearnerImportStore();
  store.seatLimit = 1;
  const app = Fastify({ logger: false });
  registerLearnerImportRoutes(app, await scopeDb(), store);
  await app.ready();
  const headers = await adminAuth();
  try {
    const run = await app.inject({
      method: "POST",
      url: `/admin/schools/${SCHOOL}/learners/import/run`,
      headers,
      payload: { csvText: templateCsv() }, // 2 rows
    });
    const { jobId } = run.json() as { jobId: string };
    const done = await waitForJob(app, headers, jobId);
    // Only 1 learner promoted; the 2nd is a seat_limit_exceeded partial failure.
    assert.equal(await store.countLearners(SCHOOL), 1);
    assert.ok((done.errors ?? []).some((e: string) => e.includes("seat limit reached")));
  } finally {
    await app.close();
  }
});

// --- production safety guard ------------------------------------------------

test("selectClassroomStore refuses the in-memory store in production", () => {
  const prevEnv = process.env.NODE_ENV;
  const prevUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  process.env.NODE_ENV = "production";
  try {
    assert.throws(() => selectClassroomStore({}), /DATABASE_URL required in production/);
  } finally {
    process.env.NODE_ENV = prevEnv;
    if (prevUrl !== undefined) process.env.DATABASE_URL = prevUrl;
  }
});
