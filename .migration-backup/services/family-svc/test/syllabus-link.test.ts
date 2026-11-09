/**
 * D03/CC-05 — POST /api/teacher/syllabus-link + GET /api/teacher/sync-jobs
 * against real Postgres.
 *
 * The one-call link journey: linking a published version to an OWNED class
 * creates the active CLASSROOM assignment (superseding the teacher's prior
 * same-subject link atomically), is idempotent, refuses to silently end a
 * district-authority mandate (409), and refuses drafts (parsed ≠ published,
 * 422). Ownership is the authority: another teacher's class reads 404. The
 * sync-jobs read returns durable server-persisted parse stages and leaks
 * neither other users' jobs nor raw error internals.
 *
 * DB-gated: skipped without DATABASE_URL. The integration-svc re-resolve
 * kick is stubbed at the fetch boundary (best-effort by design).
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

const RUN = randomUUID().slice(0, 8);

let _shared: { app: any; db: any; ids: Record<string, string> } | null = null;
let _teardown: (() => Promise<void>) | null = null;
const realFetch = globalThis.fetch;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerSyllabusLinkRoutes } = await import("../src/routes/syllabus-link.js");
  const schema = await import("@aivo/db");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerSyllabusLinkRoutes(app);
  await app.ready();

  // Fixtures: tenant, school, two teachers with a class each, two published
  // versions + one draft, a district-authority assignment on the other
  // teacher's class, a parse job, an LMS mapping.
  const [tenant] = await db
    .insert(schema.tenants)
    .values({ name: `SylLink ${RUN}`, type: "B2B_DISTRICT" })
    .returning();
  const [teacher] = await db
    .insert(schema.users)
    .values({ tenantId: tenant.id, name: "Link Teacher", role: "TEACHER", email: `syl-t-${RUN}@test.local` })
    .returning();
  const [rival] = await db
    .insert(schema.users)
    .values({ tenantId: tenant.id, name: "Rival Teacher", role: "TEACHER", email: `syl-r-${RUN}@test.local` })
    .returning();
  const [school] = await db.insert(schema.schools).values({ tenantId: tenant.id, name: `SylLink School ${RUN}` }).returning();
  const [cls] = await db
    .insert(schema.classrooms)
    .values({ schoolId: school.id, tenantId: school.tenantId, name: "Math 5", subject: "math", teacherId: teacher.id })
    .returning();
  const [rivalClass] = await db
    .insert(schema.classrooms)
    .values({ schoolId: school.id, tenantId: school.tenantId, name: "Math 5B", subject: "math", teacherId: rival.id })
    .returning();

  const [source] = await db
    .insert(schema.curriculumSources)
    .values({ tenantId: tenant.id, authorityType: "school", authorityName: "SylLink", sourceType: "authored", createdBy: teacher.id })
    .returning();
  async function version(title: string, status: string) {
    const [v] = await db
      .insert(schema.curriculumVersions)
      .values({
        sourceId: source.id,
        tenantId: tenant.id,
        title,
        subject: "math",
        status,
        publishedAt: status === "PUBLISHED" ? new Date() : null,
        createdBy: teacher.id,
      })
      .returning();
    return v.id;
  }
  const versionA = await version("Math 5 Syllabus A", "PUBLISHED");
  const versionB = await version("Math 5 Syllabus B", "PUBLISHED");
  const draftVersion = await version("Math 5 Draft", "NEEDS_REVIEW");

  // District mandate on the RIVAL class (for the authority-conflict case).
  await db.insert(schema.curriculumAssignments).values({
    curriculumVersionId: versionA,
    tenantId: tenant.id,
    scopeType: "CLASSROOM",
    scopeId: rivalClass.id,
    subject: "math",
    effectiveFrom: "2026-08-01",
    status: "active",
    assignedBy: rival.id,
    authorityLevel: "district",
  });

  const [doc] = await db
    .insert(schema.curriculumDocuments)
    .values({
      sourceId: source.id,
      tenantId: tenant.id,
      storageKey: `syl-${RUN}`,
      originalFileName: "syllabus.pdf",
      mimeType: "application/pdf",
      byteSize: 10,
      sha256: `sha-${RUN}`,
      uploadedBy: teacher.id,
    })
    .returning();
  const [job] = await db
    .insert(schema.curriculumParseJobs)
    .values({
      documentId: doc.id,
      tenantId: tenant.id,
      idempotencyKey: `parse|${doc.id}|sha-${RUN}`,
      status: "running",
      requestedBy: teacher.id,
    })
    .returning();

  const { signJWT } = await import("@aivo/security");
  const ids = {
    tenantId: tenant.id,
    teacherId: teacher.id,
    classId: cls.id,
    rivalClassId: rivalClass.id,
    versionA,
    versionB,
    draftVersion,
    docId: doc.id,
    jobId: job.id,
    schoolId: school.id,
    sourceId: source.id,
    teacherToken: await signJWT({ sub: teacher.id, role: "TEACHER", tenantId: tenant.id }, "10m"),
    rivalToken: await signJWT({ sub: rival.id, role: "TEACHER", tenantId: tenant.id }, "10m"),
  } as Record<string, string>;

  // The re-resolve kick goes to integration-svc; stub the boundary.
  process.env.INTEGRATION_SVC_URL = "http://integration.test";
  process.env.INTERNAL_SERVICE_TOKEN = `internal-${RUN}`;
  (globalThis as any).fetch = async (url: any, init?: any) => {
    if (String(url).includes("/api/internal/classroom-sync/")) {
      (bootstrap as any).reResolveCalls = ((bootstrap as any).reResolveCalls ?? 0) + 1;
      return new Response(JSON.stringify({ courses: 0 }), { status: 200 });
    }
    return realFetch(url, init);
  };

  _teardown = async () => {
    await app.close();
    const { eq } = await import("drizzle-orm");
    await db.delete(schema.curriculumParseJobs).where(eq(schema.curriculumParseJobs.tenantId, tenant.id));
    await db.delete(schema.curriculumDocuments).where(eq(schema.curriculumDocuments.tenantId, tenant.id));
    await db.delete(schema.adaptiveEventOutbox).where(eq(schema.adaptiveEventOutbox.tenantId, tenant.id));
    await db.delete(schema.curriculumAssignments).where(eq(schema.curriculumAssignments.tenantId, tenant.id));
    await db.delete(schema.curriculumVersions).where(eq(schema.curriculumVersions.tenantId, tenant.id));
    await db.delete(schema.curriculumSources).where(eq(schema.curriculumSources.tenantId, tenant.id));
    await db.delete(schema.classrooms).where(eq(schema.classrooms.schoolId, school.id));
    await db.delete(schema.schools).where(eq(schema.schools.tenantId, tenant.id));
    await db.delete(schema.users).where(eq(schema.users.tenantId, tenant.id));
    await db.delete(schema.tenants).where(eq(schema.tenants.id, tenant.id));
    await teardown();
    globalThis.fetch = realFetch;
  };
  _shared = { app, db, ids };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

test("link published version → active CLASSROOM assignment + immediate re-resolve kick", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const res = await app.inject({
    method: "POST",
    url: "/api/teacher/syllabus-link",
    headers: { authorization: `Bearer ${ids.teacherToken}` },
    payload: { classId: ids.classId, source: "published", curriculumVersionId: ids.versionA },
  });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.status, "ready");
  assert.equal(body.versionId, ids.versionA);
  assert.ok((bootstrap as any).reResolveCalls >= 1, "re-resolve kick fired");

  const schema = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const rows = await db
    .select()
    .from(schema.curriculumAssignments)
    .where(
      and(
        eq(schema.curriculumAssignments.scopeId, ids.classId),
        eq(schema.curriculumAssignments.status, "active"),
      ),
    );
  assert.equal(rows.length, 1);
  assert.equal(String(rows[0].curriculumVersionId), ids.versionA);
  assert.equal(rows[0].authorityLevel, "teacher");
});

test("re-link is idempotent; a NEW version supersedes the old link atomically", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const again = await app.inject({
    method: "POST",
    url: "/api/teacher/syllabus-link",
    headers: { authorization: `Bearer ${ids.teacherToken}` },
    payload: { classId: ids.classId, source: "published", curriculumVersionId: ids.versionA },
  });
  assert.equal(again.statusCode, 200);
  assert.equal(again.json().alreadyLinked, true);

  const switched = await app.inject({
    method: "POST",
    url: "/api/teacher/syllabus-link",
    headers: { authorization: `Bearer ${ids.teacherToken}` },
    payload: { classId: ids.classId, source: "published", curriculumVersionId: ids.versionB },
  });
  assert.equal(switched.statusCode, 200);

  const schema = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const rows = await db
    .select()
    .from(schema.curriculumAssignments)
    .where(and(eq(schema.curriculumAssignments.scopeId, ids.classId)));
  const active = rows.filter((r: any) => r.status === "active");
  const ended = rows.filter((r: any) => r.status === "ended");
  assert.equal(active.length, 1);
  assert.equal(String(active[0].curriculumVersionId), ids.versionB);
  assert.equal(ended.length, 1);
  assert.equal(ended[0].endedReason, "superseded_by_syllabus_link");
});

test("a draft cannot be linked (parsed ≠ published) and a foreign class reads 404", { skip: SKIP }, async () => {
  const { app, ids } = await bootstrap();
  const draft = await app.inject({
    method: "POST",
    url: "/api/teacher/syllabus-link",
    headers: { authorization: `Bearer ${ids.teacherToken}` },
    payload: { classId: ids.classId, source: "published", curriculumVersionId: ids.draftVersion },
  });
  assert.equal(draft.statusCode, 422);

  const foreign = await app.inject({
    method: "POST",
    url: "/api/teacher/syllabus-link",
    headers: { authorization: `Bearer ${ids.teacherToken}` },
    payload: { classId: ids.rivalClassId, source: "published", curriculumVersionId: ids.versionA },
  });
  assert.equal(foreign.statusCode, 404);
});

test("a district-authority assignment is never silently ended: 409 authority_conflict", { skip: SKIP }, async () => {
  const { app, ids } = await bootstrap();
  const res = await app.inject({
    method: "POST",
    url: "/api/teacher/syllabus-link",
    headers: { authorization: `Bearer ${ids.rivalToken}` },
    payload: { classId: ids.rivalClassId, source: "published", curriculumVersionId: ids.versionB },
  });
  assert.equal(res.statusCode, 409);
  assert.equal(res.json().error, "authority_conflict");
});

test("sync-jobs: durable stage read, owner-only, no raw internals on failure", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const running = await app.inject({
    method: "GET",
    url: `/api/teacher/sync-jobs/${ids.jobId}`,
    headers: { authorization: `Bearer ${ids.teacherToken}` },
  });
  assert.equal(running.statusCode, 200);
  assert.deepEqual(
    { stage: running.json().stage, pct: running.json().pct },
    { stage: "extracting", pct: 60 },
  );

  // Not the requester's job → 404, no existence leak.
  const foreign = await app.inject({
    method: "GET",
    url: `/api/teacher/sync-jobs/${ids.jobId}`,
    headers: { authorization: `Bearer ${ids.rivalToken}` },
  });
  assert.equal(foreign.statusCode, 404);

  const schema = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db
    .update(schema.curriculumParseJobs)
    .set({ status: "failed", lastError: "TypeError: secret internal stack at /srv/app.js:42" })
    .where(eq(schema.curriculumParseJobs.id, ids.jobId));
  const failed = await app.inject({
    method: "GET",
    url: `/api/teacher/sync-jobs/${ids.jobId}`,
    headers: { authorization: `Bearer ${ids.teacherToken}` },
  });
  assert.equal(failed.statusCode, 200);
  assert.equal(failed.json().stage, "failed");
  assert.ok(!JSON.stringify(failed.json()).includes("secret internal stack"), "internals never leak");
});
