/**
 * D13 (owner accepted the recommended default on 2026-11-15) against real
 * Postgres:
 *
 *   - GET /api/teacher/curriculum/versions leaves out ARCHIVED versions by
 *     default; an explicit status=ARCHIVED (and any other status) still
 *     filters exactly as before;
 *   - POST /api/teacher/curriculum/versions/:id/archive with
 *     `onlyIfUnassigned: true` refuses (409 version_has_assignments) a
 *     version that has ever been assigned — live or ended — and changes
 *     nothing; an unassigned published version archives;
 *   - without the flag the archive route is unchanged: it archives and ends
 *     the version's live assignments, and accepts an empty body.
 *
 * DB-gated (dbSuiteSkip): skipped without DATABASE_URL.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let shared: { app: any; db: any; teardown: () => Promise<void> } | null = null;

async function bootstrap() {
  if (shared) return shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerCurriculumWorkspaceRoutes } = await import("../src/routes/curriculum-workspace.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerCurriculumWorkspaceRoutes(app);
  await app.ready();
  shared = {
    app,
    db,
    teardown: async () => {
      await app.close();
      await teardown();
    },
  };
  return shared;
}

after(async () => {
  if (shared) await shared.teardown();
  shared = null;
});

let counter = 0;
const uniq = (p: string) => `${p}-${Date.now()}-${++counter}`;

async function world(db: any) {
  const s: any = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const [tenant] = await db.insert(s.tenants).values({ name: uniq("d13v"), type: "B2B_DISTRICT" } as any).returning();
  const [teacher] = await db
    .insert(s.users)
    .values({ tenantId: tenant.id, name: "T", role: "TEACHER", email: `${uniq("d13v-t")}@test.local`, emailVerified: true } as any)
    .returning();
  const [source] = await db
    .insert(s.curriculumSources)
    .values({
      tenantId: tenant.id,
      authorityType: "classroom_teacher",
      authorityName: "Teacher",
      authorityRef: teacher.id,
      sourceType: "teacher_upload",
      verificationStatus: "unverified",
      createdBy: teacher.id,
    } as any)
    .returning();
  let n = 0;
  const version = async (status: string, title = uniq("v")) =>
    (
      await db
        .insert(s.curriculumVersions)
        .values({
          sourceId: source.id,
          tenantId: tenant.id,
          title,
          subject: "math",
          status,
          versionNumber: ++n,
          createdBy: teacher.id,
          ...(status === "PUBLISHED" ? { publishedAt: new Date() } : {}),
        } as any)
        .returning()
    )[0];
  const assign = async (versionId: string, status = "active") =>
    (
      await db
        .insert(s.curriculumAssignments)
        .values({
          curriculumVersionId: versionId,
          tenantId: tenant.id,
          scopeType: "LEARNER",
          scopeId: "00000000-0000-4000-8000-000000000001",
          subject: "math",
          effectiveFrom: "2026-09-01",
          assignedBy: teacher.id,
          status,
        } as any)
        .returning()
    )[0];
  const token = await signJWT({ sub: teacher.id, tenantId: tenant.id, role: "TEACHER" }, "10m");
  return { s, tenant, teacher, version, assign, token };
}

async function list(app: any, token: string, query = "") {
  const res = await app.inject({
    method: "GET",
    url: `/api/teacher/curriculum/versions${query}`,
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(res.statusCode, 200, res.body);
  return res.json().versions.map((v: any) => v.id) as string[];
}

function archive(app: any, token: string, versionId: string, payload?: unknown) {
  return app.inject({
    method: "POST",
    url: `/api/teacher/curriculum/versions/${versionId}/archive`,
    headers: { authorization: `Bearer ${token}` },
    ...(payload === undefined ? {} : { payload }),
  });
}

test("D13: the versions list leaves out ARCHIVED by default; an explicit status still filters", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const w = await world(db);
  const draft = await w.version("NEEDS_REVIEW");
  const published = await w.version("PUBLISHED");
  const archived = await w.version("ARCHIVED");

  const all = await list(app, w.token);
  assert.deepEqual([...all].sort(), [draft.id, published.id].sort());
  assert.ok(!all.includes(archived.id));
  assert.deepEqual(await list(app, w.token, "?status=ARCHIVED"), [archived.id]);
  assert.deepEqual(await list(app, w.token, "?status=archived"), [archived.id]);
  assert.deepEqual(await list(app, w.token, "?status=PUBLISHED"), [published.id]);
});

test("D13: onlyIfUnassigned refuses a version with a live or ended assignment and changes nothing", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { eq } = await import("drizzle-orm");
  const w = await world(db);
  const live = await w.version("PUBLISHED");
  const liveAssignment = await w.assign(live.id, "active");
  const ended = await w.version("PUBLISHED");
  await w.assign(ended.id, "ended");

  for (const v of [live, ended]) {
    const res = await archive(app, w.token, v.id, { onlyIfUnassigned: true });
    assert.equal(res.statusCode, 409, res.body);
    assert.equal(res.json().code, "version_has_assignments");
    const [row] = await db.select().from(w.s.curriculumVersions).where(eq(w.s.curriculumVersions.id, v.id));
    assert.equal(row.status, "PUBLISHED");
  }
  const [a] = await db.select().from(w.s.curriculumAssignments).where(eq(w.s.curriculumAssignments.id, liveAssignment.id));
  assert.equal(a.status, "active", "the live assignment was not ended");
});

test("D13: onlyIfUnassigned archives an unassigned published version", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { eq } = await import("drizzle-orm");
  const w = await world(db);
  const v = await w.version("PUBLISHED");
  const res = await archive(app, w.token, v.id, { onlyIfUnassigned: true });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().archived, true);
  const [row] = await db.select().from(w.s.curriculumVersions).where(eq(w.s.curriculumVersions.id, v.id));
  assert.equal(row.status, "ARCHIVED");
  assert.ok(!(await list(app, w.token)).includes(v.id));
});

test("D13: without the flag the archive route is unchanged — it archives and ends live assignments; an empty body is accepted", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { eq } = await import("drizzle-orm");
  const w = await world(db);
  const v = await w.version("PUBLISHED");
  const assignment = await w.assign(v.id, "active");
  const res = await archive(app, w.token, v.id, {});
  assert.equal(res.statusCode, 200, res.body);
  const [a] = await db.select().from(w.s.curriculumAssignments).where(eq(w.s.curriculumAssignments.id, assignment.id));
  assert.equal(a.status, "ended");

  const bare = await w.version("NEEDS_REVIEW");
  const noBody = await archive(app, w.token, bare.id);
  assert.equal(noBody.statusCode, 200, noBody.body);
});

test("D13: onlyIfUnassigned decides under the version row lock — an assignment committed while the archive waits is kept, not ended", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { eq } = await import("drizzle-orm");
  const w = await world(db);
  const v = await w.version("PUBLISHED");

  // Stand in for a publish in flight: it holds the version row lock (as
  // publishCurriculumVersion does) and inserts an assignment before it commits.
  let lockTaken!: () => void;
  const taken = new Promise<void>((r) => (lockTaken = r));
  let release!: () => void;
  const released = new Promise<void>((r) => (release = r));
  let assignmentId = "";
  const holder = db.transaction(async (tx: any) => {
    await tx.select().from(w.s.curriculumVersions).where(eq(w.s.curriculumVersions.id, v.id)).for("update");
    lockTaken();
    await released;
    const [row] = await tx
      .insert(w.s.curriculumAssignments)
      .values({
        curriculumVersionId: v.id,
        tenantId: w.tenant.id,
        scopeType: "LEARNER",
        scopeId: "00000000-0000-4000-8000-000000000002",
        subject: "math",
        effectiveFrom: "2026-09-01",
        assignedBy: w.teacher.id,
        status: "active",
      } as any)
      .returning();
    assignmentId = row.id;
  });
  await taken;
  const pending = archive(app, w.token, v.id, { onlyIfUnassigned: true });
  await new Promise((r) => setTimeout(r, 300));
  release();
  await holder;
  const res = await pending;

  assert.equal(res.statusCode, 409, res.body);
  assert.equal(res.json().code, "version_has_assignments");
  const [row] = await db.select().from(w.s.curriculumVersions).where(eq(w.s.curriculumVersions.id, v.id));
  assert.equal(row.status, "PUBLISHED", "the version was not archived");
  const [a] = await db.select().from(w.s.curriculumAssignments).where(eq(w.s.curriculumAssignments.id, assignmentId));
  assert.equal(a.status, "active", "the assignment created during the archive was not ended");
});
