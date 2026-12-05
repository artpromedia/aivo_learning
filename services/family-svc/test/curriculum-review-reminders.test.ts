import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq, inArray, like } from "drizzle-orm";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const RUN = randomUUID().slice(0, 8);

let shared: { db: any; schema: any } | null = null;
let teardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (shared) return shared;
  const schema = await import("@aivo/db");
  const { db, teardown: closeDb } = await schema.provisionTestDatabase();
  shared = { db, schema };
  teardown = closeDb;
  return shared;
}

after(async () => {
  if (teardown) await teardown();
  shared = null;
  teardown = null;
});

test(
  "curriculum review reminders are due after 24 hours, weekly thereafter, and stop after three",
  { skip: SKIP },
  async () => {
    const originalCommsUrl = process.env.COMMS_SVC_URL;
    const originalFetch = globalThis.fetch;
    const originalInternalKey = process.env.INTERNAL_SERVICE_KEY;
    process.env.INTERNAL_SERVICE_KEY = "test-internal-key";
    const commsCalls: Array<{ url: string; payload: any }> = [];
    process.env.COMMS_SVC_URL = "http://comms.test";
    globalThis.fetch = (async (input: any, init: any) => {
      commsCalls.push({
        url: String(typeof input === "string" ? input : input?.url ?? input),
        payload: JSON.parse(String(init?.body ?? "{}")),
      });
      return new Response(JSON.stringify({ status: "sent" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }) as typeof fetch;
    const { db, schema } = await bootstrap();
    const { sweepCurriculumReviewReminders } = await import("../src/lib/curriculum-notify.js");
    const [tenant] = await db.insert(schema.tenants).values({ name: `review-reminder-${RUN}`, type: "B2C_FAMILY" }).returning();
    const [teacher] = await db
      .insert(schema.users)
      .values({
        tenantId: tenant.id,
        name: "Reminder Teacher",
        role: "TEACHER",
        email: `reminder-${RUN}@test.local`,
      } as any)
      .returning();
    const [source] = await db
      .insert(schema.curriculumSources)
      .values({
        tenantId: tenant.id,
        authorityType: "classroom_teacher",
        authorityName: "Reminder Teacher",
        authorityRef: teacher.id,
        sourceType: "teacher_upload",
        createdBy: teacher.id,
      } as any)
      .returning();
    const [version] = await db
      .insert(schema.curriculumVersions)
      .values({
        sourceId: source.id,
        tenantId: tenant.id,
        title: "Reminder draft",
        subject: "math",
        status: "NEEDS_REVIEW",
        createdBy: teacher.id,
        createdAt: new Date(Date.now() - 26 * 60 * 60 * 1000),
      } as any)
      .returning();
    const prefix = `curriculum-review-reminder|${version.id}|`;
    try {
      assert.deepEqual(
        await sweepCurriculumReviewReminders(db, { warn() {} }, new Date(), [version.id]),
        { queued: 1, skipped: 0 },
      );
      assert.deepEqual(
        await sweepCurriculumReviewReminders(db, { warn() {} }, new Date(), [version.id]),
        { queued: 0, skipped: 1 },
      );
      assert.deepEqual(
        await sweepCurriculumReviewReminders(db, { warn() {} }, new Date(Date.now() + 8 * 24 * 60 * 60 * 1000), [version.id]),
        { queued: 1, skipped: 0 },
      );
      assert.deepEqual(
        await sweepCurriculumReviewReminders(db, { warn() {} }, new Date(Date.now() + 16 * 24 * 60 * 60 * 1000), [version.id]),
        { queued: 1, skipped: 0 },
      );
      assert.deepEqual(
        await sweepCurriculumReviewReminders(db, { warn() {} }, new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), [version.id]),
        { queued: 0, skipped: 1 },
      );
      const reminders = await db
        .select({
          dedupeKey: schema.emailOutbox.dedupeKey,
          status: schema.emailOutbox.status,
          lastError: schema.emailOutbox.lastError,
        })
        .from(schema.emailOutbox)
        .where(like(schema.emailOutbox.dedupeKey, `${prefix}%`));
      assert.deepEqual(
        reminders
          .map((row: any) => ({ dedupeKey: row.dedupeKey, status: row.status, lastError: row.lastError }))
          .sort((a: any, b: any) => String(a.dedupeKey).localeCompare(String(b.dedupeKey))),
        [1, 2, 3].map((number) => ({
          dedupeKey: `${prefix}${number}`,
          status: "sent",
          lastError: null,
        })),
      );
      assert.deepEqual(
        commsCalls.map((call) => [call.payload.kind, call.payload.subject, call.payload.reminderNumber]),
        [1, 2, 3].map((number) => ["needs_review", "Math", number]),
      );
    } finally {
      await db.delete(schema.emailOutbox).where(like(schema.emailOutbox.dedupeKey, `${prefix}%`));
      await db.delete(schema.curriculumVersions).where(eq(schema.curriculumVersions.id, version.id));
      await db.delete(schema.curriculumSources).where(eq(schema.curriculumSources.id, source.id));
      await db.delete(schema.users).where(eq(schema.users.id, teacher.id));
      await db.delete(schema.tenants).where(eq(schema.tenants.id, tenant.id));
      globalThis.fetch = originalFetch;
      if (originalCommsUrl === undefined) delete process.env.COMMS_SVC_URL;
      else process.env.COMMS_SVC_URL = originalCommsUrl;
      if (originalInternalKey === undefined) delete process.env.INTERNAL_SERVICE_KEY;
      else process.env.INTERNAL_SERVICE_KEY = originalInternalKey;
    }
  },
);

test(
  "curriculum parse dead letters enqueue deduped notices for the uploader and linked requesting parent",
  { skip: SKIP },
  async () => {
    const originalCommsUrl = process.env.COMMS_SVC_URL;
    const originalFetch = globalThis.fetch;
    const originalInternalKey = process.env.INTERNAL_SERVICE_KEY;
    process.env.INTERNAL_SERVICE_KEY = "test-internal-key";
    const commsCalls: Array<{ url: string; payload: any }> = [];
    process.env.COMMS_SVC_URL = "http://comms.test";
    globalThis.fetch = (async (input: any, init: any) => {
      commsCalls.push({
        url: String(typeof input === "string" ? input : input?.url ?? input),
        payload: JSON.parse(String(init?.body ?? "{}")),
      });
      return new Response(JSON.stringify({ status: "sent" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }) as typeof fetch;
    const { db, schema } = await bootstrap();
    const { sendCurriculumParseFailureNotices } = await import("../src/lib/curriculum-notify.js");
    const [tenant] = await db.insert(schema.tenants).values({ name: `parse-failure-${RUN}`, type: "B2C_FAMILY" }).returning();
    const [teacher] = await db
      .insert(schema.users)
      .values({ tenantId: tenant.id, name: "Failure Teacher", role: "TEACHER", email: `uploader-${RUN}@test.local` } as any)
      .returning();
    const [parent] = await db
      .insert(schema.users)
      .values({ tenantId: tenant.id, name: "Failure Parent", role: "PARENT", email: `parent-${RUN}@test.local` } as any)
      .returning();
    const [learnerUser] = await db
      .insert(schema.users)
      .values({ tenantId: tenant.id, name: "Failure Learner", role: "LEARNER", email: `learner-${RUN}@test.local` } as any)
      .returning();
    const [learner] = await db
      .insert(schema.learners)
      .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "Failure Learner" } as any)
      .returning();
    const [source] = await db
      .insert(schema.curriculumSources)
      .values({
        tenantId: tenant.id,
        authorityType: "classroom_teacher",
        authorityName: "Failure Teacher",
        authorityRef: teacher.id,
        sourceType: "teacher_upload",
        createdBy: teacher.id,
      } as any)
      .returning();
    const [document] = await db
      .insert(schema.curriculumDocuments)
      .values({
        sourceId: source.id,
        tenantId: tenant.id,
        storageKey: `parse-failure/${RUN}.txt`,
        originalFileName: "curriculum.txt",
        mimeType: "text/plain",
        sha256: "c".repeat(64),
        uploadedBy: teacher.id,
      } as any)
      .returning();
    const [request] = await db
      .insert(schema.curriculumRequests)
      .values({
        tenantId: tenant.id,
        learnerId: learner.id,
        parentId: parent.id,
        teacherUserId: teacher.id,
        subject: "math",
        status: "IN_PROGRESS",
        linkedDocumentId: document.id,
      } as any)
      .returning();
    const [parentSource] = await db
      .insert(schema.curriculumSources)
      .values({
        tenantId: tenant.id,
        authorityType: "parent_homeschool",
        authorityName: "Failure Parent",
        authorityRef: parent.id,
        sourceType: "authored",
        createdBy: parent.id,
      } as any)
      .returning();
    const [parentDocument] = await db
      .insert(schema.curriculumDocuments)
      .values({
        sourceId: parentSource.id,
        tenantId: tenant.id,
        storageKey: `parse-failure-parent/${RUN}.txt`,
        originalFileName: "parent-curriculum.txt",
        mimeType: "text/plain",
        sha256: "d".repeat(64),
        uploadedBy: parent.id,
      } as any)
      .returning();
    await db.insert(schema.curriculumParseJobs).values({
      documentId: parentDocument.id,
      tenantId: tenant.id,
      idempotencyKey: `parse|${parentDocument.id}|${"d".repeat(64)}`,
      status: "failed",
      requestedBy: parent.id,
      resultMeta: { learnerId: learner.id },
    } as any);
    const prefix = `curriculum-parse-failed|${document.id}|`;
    const parentUploaderKey = `curriculum-parse-failed|${parentDocument.id}|uploader`;
    try {
      await sendCurriculumParseFailureNotices(db, { warn() {} }, { documentId: document.id });
      const rows = await db
        .select({
          dedupeKey: schema.emailOutbox.dedupeKey,
          toEmail: schema.emailOutbox.toEmail,
          status: schema.emailOutbox.status,
          lastError: schema.emailOutbox.lastError,
          templateModel: schema.emailOutbox.templateModel,
        })
        .from(schema.emailOutbox)
        .where(like(schema.emailOutbox.dedupeKey, `${prefix}%`));
      assert.deepEqual(
        rows
          .map((row: any) => ({
            dedupeKey: row.dedupeKey,
            status: row.status,
            lastError: row.lastError,
          }))
          .sort((a: any, b: any) => String(a.dedupeKey).localeCompare(String(b.dedupeKey))),
        [`${prefix}parent|${parent.id}`, `${prefix}uploader`]
          .sort()
          .map((dedupeKey) => ({ dedupeKey, status: "sent", lastError: null })),
      );
      assert.deepEqual(new Set(rows.map((row: any) => row.toEmail)), new Set([teacher.email, parent.email]));
      const teacherUploader = rows.find((row: any) => row.dedupeKey === `${prefix}uploader`)!.templateModel;
      const requester = rows.find((row: any) => row.dedupeKey === `${prefix}parent|${parent.id}`)!.templateModel;
      const { actionUrl: teacherActionUrl, ...teacherUploaderFields } = teacherUploader as any;
      const { actionUrl: requesterActionUrl, ...requesterFields } = requester as any;
      assert.deepEqual(teacherUploaderFields, {
        kind: "parse_failed",
        audience: "uploader",
      });
      assert.ok(teacherActionUrl.endsWith(`/teacher/curriculum/documents/${document.id}`));
      assert.deepEqual(requesterFields, {
        kind: "parse_failed",
        subject: "Math",
        learnerName: "Failure",
        audience: "requester",
      });
      assert.ok(requesterActionUrl.endsWith(`/parent/learners/${learner.id}/curriculum`));

      await sendCurriculumParseFailureNotices(db, { warn() {} }, { documentId: parentDocument.id });
      const parentUploader = await db
        .select({ status: schema.emailOutbox.status, templateModel: schema.emailOutbox.templateModel })
        .from(schema.emailOutbox)
        .where(eq(schema.emailOutbox.dedupeKey, parentUploaderKey))
        .limit(1);
      assert.equal(parentUploader[0]?.status, "sent");
      const parentModel = parentUploader[0]?.templateModel as any;
      const { actionUrl: parentActionUrl, ...parentModelFields } = parentModel;
      assert.deepEqual(parentModelFields, {
        kind: "parse_failed",
        learnerName: "Failure",
        audience: "uploader",
      });
      assert.ok(parentActionUrl.endsWith(`/parent/learners/${learner.id}/curriculum`));
      assert.equal(commsCalls.length, 3);
      assert.equal(commsCalls[2]!.payload.to, parent.email);
      await sendCurriculumParseFailureNotices(db, { warn() {} }, { documentId: document.id });
      const again = await db
        .select({ id: schema.emailOutbox.id })
        .from(schema.emailOutbox)
        .where(like(schema.emailOutbox.dedupeKey, `${prefix}%`));
      assert.equal(again.length, 2);
    } finally {
      await db.delete(schema.emailOutbox).where(eq(schema.emailOutbox.dedupeKey, parentUploaderKey));
      await db.delete(schema.curriculumParseJobs).where(eq(schema.curriculumParseJobs.documentId, parentDocument.id));
      await db.delete(schema.curriculumDocuments).where(eq(schema.curriculumDocuments.id, parentDocument.id));
      await db.delete(schema.curriculumSources).where(eq(schema.curriculumSources.id, parentSource.id));
      await db.delete(schema.emailOutbox).where(like(schema.emailOutbox.dedupeKey, `${prefix}%`));
      await db.delete(schema.curriculumRequests).where(eq(schema.curriculumRequests.id, request.id));
      await db.delete(schema.curriculumDocuments).where(eq(schema.curriculumDocuments.id, document.id));
      await db.delete(schema.curriculumSources).where(eq(schema.curriculumSources.id, source.id));
      await db.delete(schema.learners).where(eq(schema.learners.id, learner.id));
      await db.delete(schema.users).where(inArray(schema.users.id, [teacher.id, parent.id, learnerUser.id]));
      await db.delete(schema.tenants).where(eq(schema.tenants.id, tenant.id));
      globalThis.fetch = originalFetch;
      if (originalCommsUrl === undefined) delete process.env.COMMS_SVC_URL;
      else process.env.COMMS_SVC_URL = originalCommsUrl;
      if (originalInternalKey === undefined) delete process.env.INTERNAL_SERVICE_KEY;
      else process.env.INTERNAL_SERVICE_KEY = originalInternalKey;
    }
  },
);

test(
  "curriculum notices send matching template models for every kind and audience",
  { skip: SKIP },
  async () => {
    const originalCommsUrl = process.env.COMMS_SVC_URL;
    const originalInternalKey = process.env.INTERNAL_SERVICE_KEY;
    const originalFetch = globalThis.fetch;
    process.env.COMMS_SVC_URL = "http://comms.test";
    process.env.INTERNAL_SERVICE_KEY = "test-internal-key";
    const commsPayloads: any[] = [];
    globalThis.fetch = (async (_input: any, init: any) => {
      commsPayloads.push(JSON.parse(String(init?.body ?? "{}")));
      return new Response(JSON.stringify({ status: "sent" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }) as typeof fetch;
    const { db, schema } = await bootstrap();
    const { sendCurriculumUpdateEmail } = await import("../src/lib/curriculum-notify.js");
    const [tenant] = await db.insert(schema.tenants).values({ name: `curriculum-fields-${RUN}`, type: "B2C_FAMILY" }).returning();
    const prefix = `curriculum-email-fields|${RUN}|`;
    const cases = [
      {
        kind: "published",
        subject: "math",
        learnerFirstName: "Mira",
        actionUrl: "/parent/learners/learner-1/curriculum",
        expected: { kind: "published", subject: "Math", learnerName: "Mira", actionUrl: "/parent/learners/learner-1/curriculum" },
      },
      {
        kind: "declined",
        subject: "social_studies",
        learnerFirstName: "Mira",
        actionUrl: "/parent/learners/learner-1/curriculum",
        expected: { kind: "declined", subject: "Social Studies", learnerName: "Mira", actionUrl: "/parent/learners/learner-1/curriculum" },
      },
      {
        kind: "expired",
        subject: "science",
        learnerFirstName: "Mira",
        actionUrl: "/parent/learners/learner-1/curriculum",
        expected: { kind: "expired", subject: "Science", learnerName: "Mira", actionUrl: "/parent/learners/learner-1/curriculum" },
      },
      {
        kind: "parse_failed",
        audience: "uploader",
        actionUrl: "/teacher/curriculum/documents/doc-1",
        expected: { kind: "parse_failed", audience: "uploader", actionUrl: "/teacher/curriculum/documents/doc-1" },
      },
      {
        kind: "parse_failed",
        audience: "requester",
        subject: "reading",
        learnerFirstName: "Mira",
        actionUrl: "/parent/learners/learner-1/curriculum",
        expected: { kind: "parse_failed", subject: "Reading", learnerName: "Mira", audience: "requester", actionUrl: "/parent/learners/learner-1/curriculum" },
      },
      {
        kind: "pacing_failed",
        subject: "social_studies",
        datedUnits: 2,
        totalUnits: 5,
        actionUrl: "/teacher/curriculum/versions/version-1",
        expected: { kind: "pacing_failed", subject: "Social Studies", datedUnits: 2, totalUnits: 5, actionUrl: "/teacher/curriculum/versions/version-1" },
      },
      {
        kind: "needs_review",
        subject: "math",
        reminderNumber: 2,
        actionUrl: "/teacher/curriculum/versions/version-1",
        expected: { kind: "needs_review", subject: "Math", reminderNumber: 2, actionUrl: "/teacher/curriculum/versions/version-1" },
      },
    ] as const;
    try {
      for (let i = 0; i < cases.length; i++) {
        const item = cases[i]!;
        const dedupeKey = `${prefix}${i}`;
        assert.equal(
          (
            await sendCurriculumUpdateEmail(db, { warn() {} }, {
              to: `curriculum-fields-${RUN}-${i}@test.local`,
              learnerId: "learner-1",
              tenantId: tenant.id,
              dedupeKey,
              ...item,
            } as any)
          ).status,
          "sent",
        );
        const [row] = await db
          .select({ templateModel: schema.emailOutbox.templateModel })
          .from(schema.emailOutbox)
          .where(eq(schema.emailOutbox.dedupeKey, dedupeKey))
          .limit(1);
        assert.deepEqual(row?.templateModel, item.expected);
        const dispatched = commsPayloads[i]!;
        assert.equal(dispatched.to, `curriculum-fields-${RUN}-${i}@test.local`);
        const { to: _to, ...model } = dispatched;
        assert.deepEqual(model, row?.templateModel);
      }
    } finally {
      await db.delete(schema.emailOutbox).where(like(schema.emailOutbox.dedupeKey, `${prefix}%`));
      await db.delete(schema.tenants).where(eq(schema.tenants.id, tenant.id));
      globalThis.fetch = originalFetch;
      if (originalCommsUrl === undefined) delete process.env.COMMS_SVC_URL;
      else process.env.COMMS_SVC_URL = originalCommsUrl;
      if (originalInternalKey === undefined) delete process.env.INTERNAL_SERVICE_KEY;
      else process.env.INTERNAL_SERVICE_KEY = originalInternalKey;
    }
  },
);

test(
  "Comms 400 is dead-lettered while 5xx and network failures remain retryable",
  { skip: SKIP },
  async () => {
    const originalCommsUrl = process.env.COMMS_SVC_URL;
    const originalInternalKey = process.env.INTERNAL_SERVICE_KEY;
    const originalFetch = globalThis.fetch;
    process.env.COMMS_SVC_URL = "http://comms.test";
    process.env.INTERNAL_SERVICE_KEY = "test-internal-key";
    globalThis.fetch = (async (_input: any, init: any) => {
      const { to } = JSON.parse(String(init?.body ?? "{}"));
      if (String(to).includes("-400@")) return new Response("invalid", { status: 400 });
      if (String(to).includes("-503@")) return new Response("unavailable", { status: 503 });
      throw new Error("network unavailable");
    }) as typeof fetch;
    const { db, schema } = await bootstrap();
    const { sendCurriculumUpdateEmail } = await import("../src/lib/curriculum-notify.js");
    const [tenant] = await db.insert(schema.tenants).values({ name: `curriculum-errors-${RUN}`, type: "B2C_FAMILY" }).returning();
    const prefix = `curriculum-email-error|${RUN}|`;
    try {
      for (const status of ["400", "503", "network"]) {
        await sendCurriculumUpdateEmail(db, { warn() {} }, {
          to: `curriculum-error-${RUN}-${status}@test.local`,
          tenantId: tenant.id,
          dedupeKey: `${prefix}${status}`,
          kind: "parse_failed",
          audience: "uploader",
          actionUrl: "/teacher/curriculum/documents/doc-1",
        });
      }
      const rows = await db
        .select({
          dedupeKey: schema.emailOutbox.dedupeKey,
          status: schema.emailOutbox.status,
          lastError: schema.emailOutbox.lastError,
          nextRetryAt: schema.emailOutbox.nextRetryAt,
        })
        .from(schema.emailOutbox)
        .where(like(schema.emailOutbox.dedupeKey, `${prefix}%`));
      const byKey = new Map(rows.map((row: any) => [row.dedupeKey, row]));
      assert.equal(byKey.get(`${prefix}400`)?.status, "dead_letter");
      assert.equal(byKey.get(`${prefix}400`)?.lastError, "comms 400");
      for (const failure of ["503", "network"]) {
        const row = byKey.get(`${prefix}${failure}`) as any;
        assert.equal(row.status, "failed");
        assert.ok(new Date(row.nextRetryAt).getTime() <= Date.now());
      }
    } finally {
      await db.delete(schema.emailOutbox).where(like(schema.emailOutbox.dedupeKey, `${prefix}%`));
      await db.delete(schema.tenants).where(eq(schema.tenants.id, tenant.id));
      globalThis.fetch = originalFetch;
      if (originalCommsUrl === undefined) delete process.env.COMMS_SVC_URL;
      else process.env.COMMS_SVC_URL = originalCommsUrl;
      if (originalInternalKey === undefined) delete process.env.INTERNAL_SERVICE_KEY;
      else process.env.INTERNAL_SERVICE_KEY = originalInternalKey;
    }
  },
);

test(
  "previously held curriculum rows remain superseded when their template is enabled",
  { skip: SKIP },
  async () => {
    const originalCommsUrl = process.env.COMMS_SVC_URL;
    const originalInternalKey = process.env.INTERNAL_SERVICE_KEY;
    const originalFetch = globalThis.fetch;
    process.env.COMMS_SVC_URL = "http://comms.test";
    process.env.INTERNAL_SERVICE_KEY = "test-internal-key";
    let calls = 0;
    globalThis.fetch = (async () => {
      calls++;
      return new Response(JSON.stringify({ status: "sent" }), { status: 200 });
    }) as typeof fetch;
    const { db, schema } = await bootstrap();
    const { sendCurriculumUpdateEmail } = await import("../src/lib/curriculum-notify.js");
    const [tenant] = await db.insert(schema.tenants).values({ name: `curriculum-held-${RUN}`, type: "B2C_FAMILY" }).returning();
    const dedupeKey = `curriculum-held|${RUN}`;
    try {
      await db.insert(schema.emailOutbox).values({
        dedupeKey,
        sendKind: "template",
        toEmail: `held-${RUN}@test.local`,
        templateAlias: "curriculum_update",
        templateModel: { kind: "parse_failed", audience: "uploader", actionUrl: "/teacher/curriculum/documents/doc-1" },
        tag: "curriculum_update",
        metadata: { kind: "parse_failed" },
        tenantId: tenant.id,
        status: "superseded",
        lastError: "template_required:parse_failed",
      } as any);
      assert.deepEqual(
        await sendCurriculumUpdateEmail(db, { warn() {} }, {
          to: `held-${RUN}@test.local`,
          tenantId: tenant.id,
          dedupeKey,
          kind: "parse_failed",
          audience: "uploader",
          actionUrl: "/teacher/curriculum/documents/doc-1",
        }),
        { status: "pending", reason: "template_required" },
      );
      const [row] = await db
        .select({ status: schema.emailOutbox.status, lastError: schema.emailOutbox.lastError })
        .from(schema.emailOutbox)
        .where(eq(schema.emailOutbox.dedupeKey, dedupeKey))
        .limit(1);
      assert.deepEqual(row, { status: "superseded", lastError: "template_required:parse_failed" });
      assert.equal(calls, 0);
    } finally {
      await db.delete(schema.emailOutbox).where(eq(schema.emailOutbox.dedupeKey, dedupeKey));
      await db.delete(schema.tenants).where(eq(schema.tenants.id, tenant.id));
      globalThis.fetch = originalFetch;
      if (originalCommsUrl === undefined) delete process.env.COMMS_SVC_URL;
      else process.env.COMMS_SVC_URL = originalCommsUrl;
      if (originalInternalKey === undefined) delete process.env.INTERNAL_SERVICE_KEY;
      else process.env.INTERNAL_SERVICE_KEY = originalInternalKey;
    }
  },
);
