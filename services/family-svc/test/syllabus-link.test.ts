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
    rivalId: rival.id,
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
    await db.delete(schema.curriculumLinkIntents).where(eq(schema.curriculumLinkIntents.tenantId, tenant.id));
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

// ── SG06 / SI05: the published link is ONE canonical transaction ────────────

async function liveRows(db: any, classId: string) {
  const schema = await import("@aivo/db");
  const { and, eq, inArray } = await import("drizzle-orm");
  return db
    .select()
    .from(schema.curriculumAssignments)
    .where(
      and(
        eq(schema.curriculumAssignments.scopeId, classId),
        inArray(schema.curriculumAssignments.status, ["active", "scheduled"]),
      ),
    );
}

async function link(app: any, token: string, payload: Record<string, unknown>) {
  return app.inject({
    method: "POST",
    url: "/api/teacher/syllabus-link",
    headers: { authorization: `Bearer ${token}` },
    payload,
  });
}

test("SG06: a link commits the assignment outbox events and the audit row with the assignment", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const schema = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  // The class is on B (previous test). Link A again: B ends, A is created.
  const res = await link(app, ids.teacherToken, { classId: ids.classId, source: "published", curriculumVersionId: ids.versionA });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.linkState, "linked");
  assert.equal(body.linked, true);
  assert.equal(body.effective, true);

  const live = await liveRows(db, ids.classId);
  assert.equal(live.length, 1, "exactly one live class assignment");
  assert.equal(String(live[0].id), body.assignmentId);
  assert.equal(live[0].reason, "syllabus_link");

  // The durable propagation path: a published event for the new row and a
  // superseded event for the row it replaced — not just a best-effort kick.
  const outbox = await db
    .select()
    .from(schema.adaptiveEventOutbox)
    .where(eq(schema.adaptiveEventOutbox.tenantId, ids.tenantId));
  const published = outbox.filter(
    (e: any) => e.eventType === "curriculum.assignment.published" && e.aggregateId === body.assignmentId,
  );
  // One row per consumer: brain-svc re-plans pacing, learning-svc withdraws
  // stored lessons written for the replaced curriculum (CC9).
  assert.deepEqual(
    published.map((e: any) => e.audience).sort(),
    ["brain-svc", "learning-svc"],
    "one published event per consumer for the new assignment",
  );
  for (const audience of ["brain-svc", "learning-svc"]) {
    assert.ok(
      outbox.some((e: any) => e.eventType === "curriculum.assignment.superseded" && e.audience === audience),
      `the replaced assignment's superseded event is enqueued for ${audience}`,
    );
  }

  const audits = await db
    .select()
    .from(schema.auditEvents)
    .where(and(eq(schema.auditEvents.eventType, "SYLLABUS_LINKED"), eq(schema.auditEvents.resourceId, ids.versionA)));
  assert.ok(
    audits.some((a: any) => (a.details?.assignmentIds ?? []).includes(body.assignmentId)),
    "the audit row names the assignment it committed with",
  );

  // The replaced version is still PUBLISHED and linkable — a link is not a
  // revision of the syllabus it replaced.
  const [b] = await db.select().from(schema.curriculumVersions).where(eq(schema.curriculumVersions.id, ids.versionB));
  assert.equal(b.status, "PUBLISHED");
  const [a] = await db.select().from(schema.curriculumVersions).where(eq(schema.curriculumVersions.id, ids.versionA));
  assert.equal(a.status, "PUBLISHED");
});

test("SG06: a failed link leaves the class on its current syllabus (nothing ended, nothing enqueued)", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const schema = await import("@aivo/db");
  const { eq, sql } = await import("drizzle-orm");
  const before = await liveRows(db, ids.classId);
  assert.equal(before.length, 1);
  const outboxBefore = (
    await db.select().from(schema.adaptiveEventOutbox).where(eq(schema.adaptiveEventOutbox.tenantId, ids.tenantId))
  ).length;

  // Make the NEW assignment's insert fail after the old one was ended
  // inside the transaction: the whole link must roll back.
  // (DDL takes no bind parameters; the id is this run's own fixture uuid and
  // scopes the trigger to it, so parallel suites are unaffected.)
  assert.match(ids.versionB, /^[0-9a-f-]{36}$/);
  await db.execute(
    sql.raw(`
    CREATE OR REPLACE FUNCTION sca_test_reject_link() RETURNS trigger AS $$
    BEGIN
      IF NEW.reason = 'syllabus_link' AND NEW.curriculum_version_id = '${ids.versionB}'::uuid THEN
        RAISE EXCEPTION 'injected link failure';
      END IF;
      RETURN NEW;
    END $$ LANGUAGE plpgsql`),
  );
  await db.execute(sql`
    CREATE TRIGGER sca_test_reject_link BEFORE INSERT ON curriculum_assignments
    FOR EACH ROW EXECUTE FUNCTION sca_test_reject_link()`);
  let res;
  try {
    res = await link(app, ids.teacherToken, { classId: ids.classId, source: "published", curriculumVersionId: ids.versionB });
  } finally {
    await db.execute(sql`DROP TRIGGER IF EXISTS sca_test_reject_link ON curriculum_assignments`);
    await db.execute(sql`DROP FUNCTION IF EXISTS sca_test_reject_link()`);
  }
  assert.equal(res.statusCode, 500);

  const after = await liveRows(db, ids.classId);
  assert.equal(after.length, 1, "the previous assignment is still the one live row");
  assert.equal(String(after[0].id), String(before[0].id));
  assert.equal(after[0].status, "active");
  assert.equal(after[0].effectiveTo, null);
  const outboxAfter = (
    await db.select().from(schema.adaptiveEventOutbox).where(eq(schema.adaptiveEventOutbox.tenantId, ids.tenantId))
  ).length;
  assert.equal(outboxAfter, outboxBefore, "no event without a commit");
});

test("SG06: concurrent links of two versions leave exactly one live assignment", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const results = await Promise.all([
    link(app, ids.teacherToken, { classId: ids.classId, source: "published", curriculumVersionId: ids.versionB }),
    link(app, ids.teacherToken, { classId: ids.classId, source: "published", curriculumVersionId: ids.versionA }),
    link(app, ids.teacherToken, { classId: ids.classId, source: "published", curriculumVersionId: ids.versionB }),
  ]);
  for (const r of results) assert.equal(r.statusCode, 200);
  const live = await liveRows(db, ids.classId);
  assert.equal(live.length, 1, "the scope lock serializes the links");
});

test("SG06: a mandate that appears on the class is never ended, and a version that left PUBLISHED is not linked", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const schema = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const before = await liveRows(db, ids.rivalClassId);
  const res = await link(app, ids.rivalToken, { classId: ids.rivalClassId, source: "published", curriculumVersionId: ids.versionB });
  assert.equal(res.statusCode, 409);
  assert.equal(res.json().error, "authority_conflict");
  const after = await liveRows(db, ids.rivalClassId);
  assert.deepEqual(after.map((r: any) => [r.id, r.status, r.authorityLevel]), before.map((r: any) => [r.id, r.status, r.authorityLevel]));

  // The helper itself refuses to link (and never publishes) a non-published
  // version, even if a caller's own read raced a status change.
  const out = await schema.publishCurriculumVersion(db, {
    versionId: ids.draftVersion,
    actorId: ids.teacherId,
    actorRole: "TEACHER",
    tenantId: ids.tenantId,
    scopes: [{ scopeType: "CLASSROOM", scopeId: ids.classId }],
    effectiveFrom: schema.todayIsoUtc(),
    authorityLevel: "teacher",
    reason: "syllabus_link",
    publishableStatuses: ["PUBLISHED", "NEEDS_REVIEW"],
    linkExisting: { rejectOtherAuthority: true },
    sourceService: "family-svc",
  });
  assert.equal(out.ok, false);
  assert.equal((out as any).code, "not_publishable");
  const [draft] = await db.select().from(schema.curriculumVersions).where(eq(schema.curriculumVersions.id, ids.draftVersion));
  assert.equal(draft.status, "NEEDS_REVIEW", "a link never publishes");
});

test("SG06: a link never rewrites the published version row (revision, content hash, validation receipt)", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const schema = await import("@aivo/db");
  const { eq, sql } = await import("drizzle-orm");

  // A class of its own, so the outcome does not depend on what the earlier
  // cases left linked to the shared class.
  const [cls] = await db
    .insert(schema.classrooms)
    .values({ schoolId: ids.schoolId, tenantId: ids.tenantId, name: "Math 5 Frozen", subject: "math", teacherId: ids.teacherId })
    .returning();

  async function publishedVersion(title: string) {
    const [v] = await db
      .insert(schema.curriculumVersions)
      .values({
        sourceId: ids.sourceId,
        tenantId: ids.tenantId,
        title,
        subject: "math",
        status: "PUBLISHED",
        publishedAt: new Date(),
        createdBy: ids.teacherId,
      })
      .returning();
    const [unit] = await db
      .insert(schema.curriculumVersionUnits)
      .values({ versionId: v.id, termNumber: 1, orderIndex: 0, title: "Fractions", durationWeeks: 2 })
      .returning();
    await db
      .insert(schema.curriculumUnitObjectives)
      .values({ unitId: unit.id, orderIndex: 0, objectiveText: "Add fractions with unlike denominators" });
    return { id: String(v.id), unitId: String(unit.id) };
  }
  const versionRow = async (id: string) => {
    const res = await db.execute(sql`SELECT to_jsonb(v) AS row FROM curriculum_versions v WHERE v.id = ${id}`);
    const [first] = (Array.isArray(res) ? res : (res as any).rows) as Array<{ row: unknown }>;
    return typeof first.row === "string" ? JSON.parse(first.row) : first.row;
  };

  // (1) Published before revisions were recorded: revision 1, no content hash.
  const legacy = await publishedVersion("Math 5 Legacy Published");
  // (2) Published with a recorded revision, then changed by a writer that
  //     does not know about revisions: the stored content no longer matches
  //     the hash recorded at publication.
  const drifted = await publishedVersion("Math 5 Drifted Published");
  const [driftedRow] = await db.select().from(schema.curriculumVersions).where(eq(schema.curriculumVersions.id, drifted.id));
  const publishedHash = schema.curriculumContentHash(driftedRow, await schema.loadCurriculumTree(db, drifted.id));
  await db
    .update(schema.curriculumVersions)
    .set({ revision: 4, contentHash: publishedHash, validatedRevision: 4, revisionSavedAt: new Date("2026-09-01T00:00:00Z") })
    .where(eq(schema.curriculumVersions.id, drifted.id));
  await db
    .update(schema.curriculumVersionUnits)
    .set({ title: "Fractions and decimals" })
    .where(eq(schema.curriculumVersionUnits.id, drifted.unitId));

  for (const v of [legacy, drifted]) {
    const before = await versionRow(v.id);
    const res = await link(app, ids.teacherToken, { classId: cls.id, source: "published", curriculumVersionId: v.id });
    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.equal(body.linkState, "linked");
    const live = await liveRows(db, cls.id);
    assert.equal(live.length, 1);
    assert.equal(String(live[0].curriculumVersionId), v.id, "the link itself took effect");
    assert.deepEqual(await versionRow(v.id), before, "the published version row is byte-for-byte what it was");
  }

  const after = await versionRow(drifted.id);
  assert.equal(after.revision, 4);
  assert.equal(after.content_hash, publishedHash, "the hash recorded at publication is the receipt and stays");
  assert.equal(after.validated_revision, 4);
});

// ── SG06 / SI06: durable upload intent; parsed is not linked ────────────────

test("SG06: an upload link keeps the class intent and reports parsing, then needs_review — never linked", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const schema = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db
    .update(schema.curriculumParseJobs)
    .set({ status: "running", lastError: null })
    .where(eq(schema.curriculumParseJobs.id, ids.jobId));

  const parsing = await link(app, ids.teacherToken, { classId: ids.classId, source: "upload", documentId: ids.docId });
  assert.equal(parsing.statusCode, 200);
  assert.equal(parsing.json().status, "parsing");
  assert.equal(parsing.json().linkState, "parsing");
  assert.equal(parsing.json().linked, false);
  const intents = await db
    .select()
    .from(schema.curriculumLinkIntents)
    .where(eq(schema.curriculumLinkIntents.documentId, ids.docId));
  assert.equal(intents.length, 1);
  assert.equal(String(intents[0].classroomId), ids.classId);
  assert.equal(String(intents[0].parseJobId), ids.jobId);
  assert.equal(String(intents[0].requestedBy), ids.teacherId);

  // Replay: same intent row, not a second one.
  const replay = await link(app, ids.teacherToken, { classId: ids.classId, source: "upload", documentId: ids.docId });
  assert.equal(replay.json().intentId, parsing.json().intentId);

  // The parse finishes as a NEEDS_REVIEW draft.
  await db
    .update(schema.curriculumParseJobs)
    .set({ status: "succeeded", resultVersionId: ids.draftVersion })
    .where(eq(schema.curriculumParseJobs.id, ids.jobId));
  const before = await liveRows(db, ids.classId);

  const parsed = await link(app, ids.teacherToken, { classId: ids.classId, source: "upload", documentId: ids.docId });
  assert.equal(parsed.statusCode, 200);
  assert.equal(parsed.json().versionId, ids.draftVersion);
  assert.equal(parsed.json().linkState, "needs_review");
  assert.equal(parsed.json().linked, false);
  assert.equal(parsed.json().effective, false);
  assert.equal(parsed.json().versionStatus, "NEEDS_REVIEW");

  // Reload: the job read alone recovers the class and the honest state.
  const job = await app.inject({
    method: "GET",
    url: `/api/teacher/sync-jobs/${ids.jobId}`,
    headers: { authorization: `Bearer ${ids.teacherToken}` },
  });
  assert.equal(job.statusCode, 200);
  assert.equal(job.json().stage, "ready");
  assert.equal(job.json().linkState, "needs_review");
  assert.equal(job.json().linked, false);
  assert.equal(job.json().link.classId, ids.classId);
  assert.equal(job.json().link.classroomName, "Math 5");

  // Nothing was published or assigned by parsing.
  const [draft] = await db.select().from(schema.curriculumVersions).where(eq(schema.curriculumVersions.id, ids.draftVersion));
  assert.equal(draft.status, "NEEDS_REVIEW");
  const after = await liveRows(db, ids.classId);
  assert.deepEqual(after.map((r: any) => r.id), before.map((r: any) => r.id));
});

test("SG06: published_not_linked → linked only after the canonical link; intents are owner-checked at read time", { skip: SKIP }, async () => {
  const { app, db, ids } = await bootstrap();
  const schema = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const intentsUrl = `/api/teacher/syllabus-link/intents?classId=${ids.classId}`;
  const get = (url: string, token: string) =>
    app.inject({ method: "GET", url, headers: { authorization: `Bearer ${token}` } });

  // A human publishes the draft (the publish flow is another route; here the
  // row is flipped to model its outcome). Still not linked to the class.
  await db
    .update(schema.curriculumVersions)
    .set({ status: "PUBLISHED", publishedAt: new Date() })
    .where(eq(schema.curriculumVersions.id, ids.draftVersion));
  const published = await get(intentsUrl, ids.teacherToken);
  assert.equal(published.statusCode, 200);
  assert.equal(published.json().intents.length, 1);
  assert.equal(published.json().intents[0].linkState, "published_not_linked");
  assert.equal(published.json().intents[0].linked, false);
  assert.equal(published.json().intents[0].versionId, ids.draftVersion);

  const linked = await link(app, ids.teacherToken, { classId: ids.classId, source: "published", curriculumVersionId: ids.draftVersion });
  assert.equal(linked.statusCode, 200);
  const now = await get(intentsUrl, ids.teacherToken);
  assert.equal(now.json().intents[0].linkState, "linked");
  assert.equal(now.json().intents[0].effective, true);
  const job = await get(`/api/teacher/sync-jobs/${ids.jobId}?classId=${ids.classId}`, ids.teacherToken);
  assert.equal(job.json().linkState, "linked");

  // Another teacher cannot read this class's intents…
  assert.equal((await get(intentsUrl, ids.rivalToken)).statusCode, 404);
  // …and once the class is reassigned, the original teacher's job read no
  // longer carries the class link context (ownership re-checked NOW).
  await db.update(schema.classrooms).set({ teacherId: ids.rivalId }).where(eq(schema.classrooms.id, ids.classId));
  try {
    assert.equal((await get(intentsUrl, ids.teacherToken)).statusCode, 404);
    const stale = await get(`/api/teacher/sync-jobs/${ids.jobId}`, ids.teacherToken);
    assert.equal(stale.statusCode, 200);
    assert.equal(stale.json().link, null);
    assert.equal(stale.json().linked, false);
    assert.equal(stale.json().linkState, "published_not_linked");
    const relink = await link(app, ids.teacherToken, { classId: ids.classId, source: "upload", documentId: ids.docId });
    assert.equal(relink.statusCode, 404);
  } finally {
    await db.update(schema.classrooms).set({ teacherId: ids.teacherId }).where(eq(schema.classrooms.id, ids.classId));
  }
});

test("deriveSyllabusLinkStatus: unknown inputs stay neutral; a future window is scheduled, not linked", { skip: SKIP }, async () => {
  const { deriveSyllabusLinkStatus } = await import("../src/routes/syllabus-link.js");
  const today = "2026-11-10";
  const d = (over: Record<string, unknown>) =>
    deriveSyllabusLinkStatus({ jobStatus: "succeeded", versionStatus: "PUBLISHED", assignment: null, today, ...over } as any);
  assert.equal(d({}).linkState, "published_not_linked");
  assert.equal(d({ versionStatus: "SOMETHING_NEW" }).linkState, "unknown");
  assert.equal(d({ versionStatus: "ARCHIVED" }).linkState, "unknown");
  assert.equal(d({ jobStatus: "mystery" }).linkState, "unknown");
  assert.equal(d({ jobStatus: "dead_letter", versionStatus: null }).linkState, "parse_failed");
  const scheduled = d({ assignment: { status: "scheduled", effectiveFrom: "2026-12-01", effectiveTo: null } });
  assert.deepEqual([scheduled.linkState, scheduled.linked, scheduled.effective], ["scheduled", true, false]);
  const expired = d({ assignment: { status: "active", effectiveFrom: "2026-01-01", effectiveTo: "2026-06-01" } });
  assert.deepEqual([expired.linkState, expired.linked], ["published_not_linked", false]);
});
