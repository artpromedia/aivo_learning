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
    const commsCalls: string[] = [];
    process.env.COMMS_SVC_URL = "http://comms.test";
    globalThis.fetch = (async (input: any) => {
      commsCalls.push(String(typeof input === "string" ? input : input?.url ?? input));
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
          status: "superseded",
          lastError: "template_required:needs_review",
        })),
      );
      assert.deepEqual(commsCalls, [], "Comms does not receive unsupported reminder kinds");
    } finally {
      await db.delete(schema.emailOutbox).where(like(schema.emailOutbox.dedupeKey, `${prefix}%`));
      await db.delete(schema.curriculumVersions).where(eq(schema.curriculumVersions.id, version.id));
      await db.delete(schema.curriculumSources).where(eq(schema.curriculumSources.id, source.id));
      await db.delete(schema.users).where(eq(schema.users.id, teacher.id));
      await db.delete(schema.tenants).where(eq(schema.tenants.id, tenant.id));
      globalThis.fetch = originalFetch;
      if (originalCommsUrl === undefined) delete process.env.COMMS_SVC_URL;
      else process.env.COMMS_SVC_URL = originalCommsUrl;
    }
  },
);

test(
  "curriculum parse dead letters enqueue deduped notices for the uploader and linked requesting parent",
  { skip: SKIP },
  async () => {
    const originalCommsUrl = process.env.COMMS_SVC_URL;
    const originalFetch = globalThis.fetch;
    const commsCalls: string[] = [];
    process.env.COMMS_SVC_URL = "http://comms.test";
    globalThis.fetch = (async (input: any) => {
      commsCalls.push(String(typeof input === "string" ? input : input?.url ?? input));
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
    const prefix = `curriculum-parse-failed|${document.id}|`;
    try {
      await sendCurriculumParseFailureNotices(db, { warn() {} }, { documentId: document.id });
      const rows = await db
        .select({
          dedupeKey: schema.emailOutbox.dedupeKey,
          toEmail: schema.emailOutbox.toEmail,
          status: schema.emailOutbox.status,
          lastError: schema.emailOutbox.lastError,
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
          .map((dedupeKey) => ({ dedupeKey, status: "superseded", lastError: "template_required:parse_failed" })),
      );
      assert.deepEqual(new Set(rows.map((row: any) => row.toEmail)), new Set([teacher.email, parent.email]));
      assert.deepEqual(commsCalls, [], "Comms does not receive unsupported parse-failure kinds");
      await sendCurriculumParseFailureNotices(db, { warn() {} }, { documentId: document.id });
      const again = await db
        .select({ id: schema.emailOutbox.id })
        .from(schema.emailOutbox)
        .where(like(schema.emailOutbox.dedupeKey, `${prefix}%`));
      assert.equal(again.length, 2);
    } finally {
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
    }
  },
);
