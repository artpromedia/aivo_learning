/**
 * D13: DELETE /api/teacher/curriculum/documents/:documentId against real
 * Postgres. A teacher removes their own uploaded curriculum document while no
 * version was ever published from it, so the staging fixture re-arm can stop
 * leaving one document behind per run:
 *
 *   - the document, its parse jobs, its never-published draft versions (with
 *     units and objectives) and the stored object are removed, and one
 *     CURRICULUM_DOCUMENT_DELETED audit row commits with the delete;
 *   - a document with a published (or once-published) version is refused 409
 *     document_has_published_version and nothing changes — published
 *     evidence stays;
 *   - a draft still referenced elsewhere (here an assignment) is refused 409
 *     document_in_use; a running parse is refused 409
 *     document_parse_in_progress;
 *   - another teacher, the same teacher under another tenant, and a non-
 *     teacher are refused (404 / 404 / 403) and nothing changes;
 *   - a failed audit write rolls the whole delete back (503 audit_unavailable,
 *     retryable); any other failure inside the transaction rolls back with
 *     500 document_delete_failed, so a caller never retries a permanent error;
 *   - a soft reference with no foreign key (planning-assistant session, pacing
 *     plan or receipt, holiday plan item, a superseding version of another
 *     document) refuses 409 document_in_use.
 *
 * DB-gated (dbSuiteSkip): skipped without DATABASE_URL; provisionTestDatabase
 * migrates. Rows are written directly, the route is driven through Fastify.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
// curriculum-storage reads its local directory at import time.
const STORAGE_DIR = mkdtempSync(path.join(tmpdir(), "d13-curriculum-"));
process.env.SYLLABUS_STORAGE_DIR = STORAGE_DIR;
delete process.env.SYLLABUS_S3_BUCKET;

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
  rmSync(STORAGE_DIR, { recursive: true, force: true });
});

let counter = 0;
const uniq = (p: string) => `${p}-${Date.now()}-${++counter}`;

async function token(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

/** Tenant + teacher + the teacher's source + one stored document. */
async function world(db: any) {
  const s: any = await import("@aivo/db");
  const [tenant] = await db.insert(s.tenants).values({ name: uniq("d13"), type: "B2B_DISTRICT" } as any).returning();
  const [other] = await db.insert(s.tenants).values({ name: uniq("d13-other"), type: "B2B_DISTRICT" } as any).returning();
  const mkUser = async (role: string, tenantId: string) =>
    (
      await db
        .insert(s.users)
        .values({ tenantId, name: role, role, email: `${uniq(role.toLowerCase())}@test.local`, emailVerified: true } as any)
        .returning()
    )[0];
  const teacher = await mkUser("TEACHER", tenant.id);
  const otherTeacher = await mkUser("TEACHER", tenant.id);
  const parent = await mkUser("PARENT", tenant.id);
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
  return { s, tenant, other, teacher, otherTeacher, parent, source };
}

async function storedDocument(w: Awaited<ReturnType<typeof world>>, db: any) {
  const { storeCurriculumDocument, readCurriculumDocument } = await import("../src/lib/curriculum-storage.js");
  const body = Buffer.from(`term plan ${uniq("body")}`);
  const stored = await storeCurriculumDocument(w.tenant.id, w.teacher.id, "plan.txt", body, "text/plain");
  assert.ok(await readCurriculumDocument(stored.key), "stored object exists before the delete");
  const [doc] = await db
    .insert(w.s.curriculumDocuments)
    .values({
      sourceId: w.source.id,
      tenantId: w.tenant.id,
      storageKey: stored.key,
      originalFileName: "plan.txt",
      mimeType: "text/plain",
      byteSize: body.length,
      sha256: "a".repeat(64),
      uploadedBy: w.teacher.id,
      malwareScanStatus: "clean",
    } as any)
    .returning();
  return { doc, key: stored.key };
}

async function version(w: Awaited<ReturnType<typeof world>>, db: any, documentId: string, extra: Record<string, unknown> = {}) {
  const [v] = await db
    .insert(w.s.curriculumVersions)
    .values({
      sourceId: w.source.id,
      tenantId: w.tenant.id,
      documentId,
      title: "Grade 4 Math",
      subject: "math",
      status: "NEEDS_REVIEW",
      createdBy: w.teacher.id,
      ...extra,
    } as any)
    .returning();
  const [unit] = await db
    .insert(w.s.curriculumVersionUnits)
    .values({ versionId: v.id, orderIndex: 0, title: "Fractions" } as any)
    .returning();
  await db.insert(w.s.curriculumUnitObjectives).values({ unitId: unit.id, orderIndex: 0, objectiveText: "Add fractions" } as any);
  return v;
}

async function parseJob(w: Awaited<ReturnType<typeof world>>, db: any, documentId: string, extra: Record<string, unknown> = {}) {
  const [j] = await db
    .insert(w.s.curriculumParseJobs)
    .values({ documentId, tenantId: w.tenant.id, idempotencyKey: uniq("job"), status: "succeeded", ...extra } as any)
    .returning();
  return j;
}

async function del(app: any, documentId: string, claims: Record<string, unknown>) {
  const res = await app.inject({
    method: "DELETE",
    url: `/api/teacher/curriculum/documents/${documentId}`,
    headers: { authorization: `Bearer ${await token(claims)}` },
  });
  return { status: res.statusCode, body: res.json() };
}

async function count(db: any, table: any, where: any) {
  return (await db.select().from(table).where(where)).length;
}

test("D13: the teacher deletes their own never-published document, its drafts, jobs and stored object", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { eq, and } = await import("drizzle-orm");
  const w = await world(db);
  const { doc, key } = await storedDocument(w, db);
  const draft = await version(w, db, doc.id);
  const archivedDraft = await version(w, db, doc.id, { status: "ARCHIVED", versionNumber: 2 });
  const job = await parseJob(w, db, doc.id, { resultVersionId: draft.id });

  const r = await del(app, doc.id, { sub: w.teacher.id, tenantId: w.tenant.id, role: "TEACHER" });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.deleted, true);
  assert.deepEqual([...r.body.deletedVersionIds].sort(), [draft.id, archivedDraft.id].sort());
  assert.equal(r.body.storedObjectRemoved, true);

  assert.equal(await count(db, w.s.curriculumDocuments, eq(w.s.curriculumDocuments.id, doc.id)), 0);
  assert.equal(await count(db, w.s.curriculumVersions, eq(w.s.curriculumVersions.documentId, doc.id)), 0);
  assert.equal(await count(db, w.s.curriculumParseJobs, eq(w.s.curriculumParseJobs.id, job.id)), 0);
  assert.equal(await count(db, w.s.curriculumVersionUnits, eq(w.s.curriculumVersionUnits.versionId, draft.id)), 0);
  const { readCurriculumDocument } = await import("../src/lib/curriculum-storage.js");
  assert.equal(await readCurriculumDocument(key), null, "stored object removed");

  const audits = await db
    .select()
    .from(w.s.auditEvents)
    .where(and(eq(w.s.auditEvents.eventType, "CURRICULUM_DOCUMENT_DELETED"), eq(w.s.auditEvents.resourceId, doc.id)));
  assert.equal(audits.length, 1);
  assert.equal(audits[0].userId, w.teacher.id);
  assert.equal(audits[0].tenantId, w.tenant.id);
  assert.deepEqual([...audits[0].details.deletedVersionIds].sort(), [draft.id, archivedDraft.id].sort());

  // A second delete finds nothing.
  const again = await del(app, doc.id, { sub: w.teacher.id, tenantId: w.tenant.id, role: "TEACHER" });
  assert.equal(again.status, 404);
  assert.equal(again.body.code, "document_not_found");
});

test("D13: a document with a published (or once-published) version is refused and kept", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { eq } = await import("drizzle-orm");
  const w = await world(db);
  for (const extra of [
    { status: "PUBLISHED", publishedAt: new Date(), publishedBy: null },
    // Archived after publication: the evidence is still a published version's.
    { status: "ARCHIVED", publishedAt: new Date(Date.now() - 86_400_000) },
    { status: "SUPERSEDED" },
  ]) {
    const { doc, key } = await storedDocument(w, db);
    await version(w, db, doc.id);
    const published = await version(w, db, doc.id, { versionNumber: 2, ...extra, publishedBy: w.teacher.id });
    const r = await del(app, doc.id, { sub: w.teacher.id, tenantId: w.tenant.id, role: "TEACHER" });
    assert.equal(r.status, 409, JSON.stringify(r.body));
    assert.equal(r.body.code, "document_has_published_version");
    assert.deepEqual(r.body.versionIds, [published.id]);
    assert.equal(await count(db, w.s.curriculumDocuments, eq(w.s.curriculumDocuments.id, doc.id)), 1);
    assert.equal(await count(db, w.s.curriculumVersions, eq(w.s.curriculumVersions.documentId, doc.id)), 2);
    const { readCurriculumDocument } = await import("../src/lib/curriculum-storage.js");
    assert.ok(await readCurriculumDocument(key), "stored object kept");
  }
});

test("D13: a referenced draft and a running parse are refused", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { eq } = await import("drizzle-orm");
  const w = await world(db);
  const claims = { sub: w.teacher.id, tenantId: w.tenant.id, role: "TEACHER" };

  const referenced = await storedDocument(w, db);
  const draft = await version(w, db, referenced.doc.id, { status: "APPROVED" });
  await db.insert(w.s.curriculumAssignments).values({
    curriculumVersionId: draft.id,
    tenantId: w.tenant.id,
    scopeType: "LEARNER",
    scopeId: "00000000-0000-4000-8000-000000000001",
    subject: "math",
    effectiveFrom: "2026-09-01",
    assignedBy: w.teacher.id,
  } as any);
  const r1 = await del(app, referenced.doc.id, claims);
  assert.equal(r1.status, 409, JSON.stringify(r1.body));
  assert.equal(r1.body.code, "document_in_use");
  assert.deepEqual(r1.body.references, ["curriculum_assignments"]);
  assert.equal(await count(db, w.s.curriculumDocuments, eq(w.s.curriculumDocuments.id, referenced.doc.id)), 1);

  const parsing = await storedDocument(w, db);
  await parseJob(w, db, parsing.doc.id, { status: "running", leaseOwner: "worker-1", leaseExpiresAt: new Date(Date.now() + 60_000) });
  const r2 = await del(app, parsing.doc.id, claims);
  assert.equal(r2.status, 409, JSON.stringify(r2.body));
  assert.equal(r2.body.code, "document_parse_in_progress");
  assert.equal(await count(db, w.s.curriculumDocuments, eq(w.s.curriculumDocuments.id, parsing.doc.id)), 1);
});

test("D13: another teacher, another tenant and a non-teacher are refused", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { eq } = await import("drizzle-orm");
  const w = await world(db);
  const { doc } = await storedDocument(w, db);
  await version(w, db, doc.id);

  const otherTeacher = await del(app, doc.id, { sub: w.otherTeacher.id, tenantId: w.tenant.id, role: "TEACHER" });
  assert.equal(otherTeacher.status, 404);
  assert.equal(otherTeacher.body.code, "document_not_found");
  const otherTenant = await del(app, doc.id, { sub: w.teacher.id, tenantId: w.other.id, role: "TEACHER" });
  assert.equal(otherTenant.status, 404);
  const parent = await del(app, doc.id, { sub: w.parent.id, tenantId: w.tenant.id, role: "PARENT" });
  assert.equal(parent.status, 403);
  const bad = await del(app, "not-a-uuid", { sub: w.teacher.id, tenantId: w.tenant.id, role: "TEACHER" });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.code, "invalid_document_id");

  assert.equal(await count(db, w.s.curriculumDocuments, eq(w.s.curriculumDocuments.id, doc.id)), 1);
  assert.equal(await count(db, w.s.curriculumVersions, eq(w.s.curriculumVersions.documentId, doc.id)), 1);
});

test("D13: a failed audit write rolls the delete back", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  const { eq } = await import("drizzle-orm");
  const Fastify = (await import("fastify")).default;
  const { registerCurriculumWorkspaceRoutes } = await import("../src/routes/curriculum-workspace.js");
  const w = await world(db);
  const { doc, key } = await storedDocument(w, db);
  await version(w, db, doc.id);
  // The same database, but every audit append fails inside the delete's
  // transaction: the hash-chain lock (appendAudit's first statement, run in
  // a nested transaction) is refused.
  const wrap = (conn: any): any =>
    new Proxy(conn, {
      get(t, p, r) {
        if (p === "transaction") {
          return (fn: (tx: any) => Promise<unknown>, ...rest: unknown[]) => t.transaction((tx: any) => fn(wrap(tx)), ...rest);
        }
        if (p === "execute") {
          return (q: any) => {
            if (JSON.stringify(q?.queryChunks ?? "").includes("pg_advisory_xact_lock")) {
              return Promise.reject(new Error("synthetic audit outage"));
            }
            return t.execute(q);
          };
        }
        const v = Reflect.get(t, p, r);
        return typeof v === "function" ? v.bind(t) : v;
      },
    });
  const failingAudit = wrap(db);
  const app = Fastify({ logger: false });
  (app as any).db = failingAudit;
  await registerCurriculumWorkspaceRoutes(app);
  await app.ready();
  try {
    const r = await del(app, doc.id, { sub: w.teacher.id, tenantId: w.tenant.id, role: "TEACHER" });
    assert.equal(r.status, 503, JSON.stringify(r.body));
    assert.equal(r.body.code, "audit_unavailable");
  } finally {
    await app.close();
  }
  assert.equal(await count(db, w.s.curriculumDocuments, eq(w.s.curriculumDocuments.id, doc.id)), 1);
  assert.equal(await count(db, w.s.curriculumVersions, eq(w.s.curriculumVersions.documentId, doc.id)), 1);
  const { readCurriculumDocument } = await import("../src/lib/curriculum-storage.js");
  assert.ok(await readCurriculumDocument(key), "stored object kept when the rows stay");
});

test("D13: a failure other than the audit write answers 500 document_delete_failed and changes nothing", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  const { eq } = await import("drizzle-orm");
  const Fastify = (await import("fastify")).default;
  const { registerCurriculumWorkspaceRoutes } = await import("../src/routes/curriculum-workspace.js");
  const w = await world(db);
  const { doc, key } = await storedDocument(w, db);
  await version(w, db, doc.id);
  // Inside the transaction the document delete fails the way a permanent
  // error (a constraint, a missing column) would: the old route answered
  // 503 audit_unavailable for it, inviting an endless retry.
  const inTx = (tx: any): any =>
    new Proxy(tx, {
      get(t, p, r) {
        if (p === "delete") {
          return (table: unknown) => {
            if (table === w.s.curriculumDocuments) throw new Error("synthetic permanent failure");
            return t.delete(table);
          };
        }
        const v = Reflect.get(t, p, r);
        return typeof v === "function" ? v.bind(t) : v;
      },
    });
  const app = Fastify({ logger: false });
  (app as any).db = new Proxy(db, {
    get(t, p, r) {
      if (p === "transaction") {
        return (fn: (tx: any) => Promise<unknown>, ...rest: unknown[]) => t.transaction((tx: any) => fn(inTx(tx)), ...rest);
      }
      const v = Reflect.get(t, p, r);
      return typeof v === "function" ? v.bind(t) : v;
    },
  });
  await registerCurriculumWorkspaceRoutes(app);
  await app.ready();
  try {
    const r = await del(app, doc.id, { sub: w.teacher.id, tenantId: w.tenant.id, role: "TEACHER" });
    assert.equal(r.status, 500, JSON.stringify(r.body));
    assert.equal(r.body.code, "document_delete_failed");
  } finally {
    await app.close();
  }
  assert.equal(await count(db, w.s.curriculumDocuments, eq(w.s.curriculumDocuments.id, doc.id)), 1);
  assert.equal(await count(db, w.s.curriculumVersions, eq(w.s.curriculumVersions.documentId, doc.id)), 1);
  const { readCurriculumDocument } = await import("../src/lib/curriculum-storage.js");
  assert.ok(await readCurriculumDocument(key), "stored object kept when the rows stay");
});

test("D13: a soft reference (no foreign key) to the document or a draft refuses 409 document_in_use", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { eq } = await import("drizzle-orm");
  const w = await world(db);
  const claims = { sub: w.teacher.id, tenantId: w.tenant.id, role: "TEACHER" };
  const [learnerUser] = await db
    .insert(w.s.users)
    .values({ tenantId: w.tenant.id, name: "Kid", role: "LEARNER", email: `${uniq("learner")}@test.local`, emailVerified: true } as any)
    .returning();
  const [learner] = await db
    .insert(w.s.learners)
    .values({ tenantId: w.tenant.id, userId: learnerUser.id, parentId: w.parent.id, name: "Soft Ref", gradeLevel: "4" } as any)
    .returning();

  const cases: Array<{ table: string; refer: (docId: string, versionId: string) => Promise<void> }> = [
    {
      table: "planning_assistant_sessions",
      refer: async (docId) => {
        await db.insert(w.s.planningAssistantSessions).values({
          tenantId: w.tenant.id,
          actorUserId: w.teacher.id,
          actorRole: "TEACHER",
          workflow: "teacher_syllabus",
          curriculumDocumentId: docId,
        } as any);
      },
    },
    {
      table: "planning_assistant_sessions",
      refer: async (_docId, versionId) => {
        await db.insert(w.s.planningAssistantSessions).values({
          tenantId: w.tenant.id,
          actorUserId: w.teacher.id,
          actorRole: "TEACHER",
          workflow: "teacher_syllabus",
          curriculumVersionId: versionId,
        } as any);
      },
    },
    {
      table: "pacing_application_receipts",
      refer: async (_docId, versionId) => {
        await db.insert(w.s.pacingApplicationReceipts).values({
          idempotencyKey: uniq("pacing"),
          eventType: "curriculum.published",
          tenantId: w.tenant.id,
          curriculumVersionId: versionId,
          curriculumAssignmentId: "00000000-0000-4000-8000-000000000002",
          scopeType: "LEARNER",
          scopeId: learner.id,
          subject: "math",
        } as any);
      },
    },
    {
      table: "learner_pacing_plans",
      refer: async (_docId, versionId) => {
        await db.insert(w.s.learnerPacingPlans).values({
          tenantId: w.tenant.id,
          learnerId: learner.id,
          subject: "math",
          planStart: "2026-09-01",
          curriculumVersionId: versionId,
        } as any);
      },
    },
    {
      table: "holiday_learning_plan_items",
      refer: async (_docId, versionId) => {
        const [plan] = await db
          .insert(w.s.holidayLearningPlans)
          .values({ tenantId: w.tenant.id, learnerId: learner.id } as any)
          .returning();
        await db.insert(w.s.holidayLearningPlanItems).values({
          planId: plan.id,
          plannedDate: "2026-12-21",
          subject: "math",
          activityType: "review",
          minutes: 15,
          curriculumVersionId: versionId,
        } as any);
      },
    },
    {
      table: "curriculum_versions",
      refer: async (_docId, versionId) => {
        const other = await storedDocument(w, db);
        await version(w, db, other.doc.id, { supersedesVersionId: versionId });
      },
    },
  ];
  for (const c of cases) {
    const { doc } = await storedDocument(w, db);
    const draft = await version(w, db, doc.id);
    await c.refer(doc.id, draft.id);
    const r = await del(app, doc.id, claims);
    assert.equal(r.status, 409, `${c.table}: ${JSON.stringify(r.body)}`);
    assert.equal(r.body.code, "document_in_use");
    assert.deepEqual(r.body.references, [c.table]);
    assert.equal(await count(db, w.s.curriculumDocuments, eq(w.s.curriculumDocuments.id, doc.id)), 1, c.table);
    assert.equal(await count(db, w.s.curriculumVersions, eq(w.s.curriculumVersions.id, draft.id)), 1, c.table);
  }
});
