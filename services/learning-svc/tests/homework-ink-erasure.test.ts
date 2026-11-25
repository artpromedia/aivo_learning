/**
 * Homework ink (migration 0454) in learner export and erasure, on real
 * Postgres through learning-svc's governance lifecycle (`learningData`, the
 * shared-DB subscriber behind /__governance/erase and /__governance/export).
 *
 *   1. export lists the ink's metadata (item, question revision, shape,
 *      digest), never its private storage key and never its strokes;
 *   2. erase deletes and counts the rows and queues every stored ink object
 *      in tutor_k_photo_object_deletions (keys only, reason `erasure`) in
 *      the same transaction, so tutor-svc's object sweep removes the bytes;
 *   3. another learner's ink is untouched.
 *
 * Skipped without DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

async function seedLearner(s: any, db: any, tenantId: string, label: string) {
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [parent] = await db.insert(s.users).values({ tenantId, name: `${label} Parent`, role: "PARENT", email: `${label}-p-${stamp}@test.local` } as any).returning();
  const [kid] = await db.insert(s.users).values({ tenantId, name: `${label} Kid`, role: "LEARNER", email: `${label}-k-${stamp}@test.local` } as any).returning();
  const [learner] = await db.insert(s.learners).values({ tenantId, userId: kid.id, parentId: parent.id, name: `${label} Kid`, gradeLevel: "4" } as any).returning();
  return learner.id as string;
}

async function seedInk(s: any, db: any, tenantId: string, learnerId: string, itemNumber: string) {
  const id = `hwink_${randomUUID()}`;
  const storageKey = `scratch-pad/${tenantId}/${learnerId}/hw-ink-${id}/ink-r2.json`;
  await db.insert(s.homeworkWorkInks).values({
    id, tenantId, learnerId, sessionId: randomUUID(), assignmentId: randomUUID(), itemNumber, questionId: `hw:synthetic:${itemNumber}`, questionRevision: 1,
    revision: 2, storageKey, contentType: "application/json", byteSize: 120, contentDigest: `sha256:${"c".repeat(64)}`, strokeCount: 2, pointCount: 5, width: 400, height: 300, savedByRole: "learner",
  } as any);
  return { id, storageKey };
}

test("homework ink is exported without its key and erased with its object queued", { skip: SKIP }, async () => {
  const s = await import("@aivo/db");
  const { learningData } = await import("../src/services/learning-data-lifecycle.js");
  const db = s.createDb(process.env.DATABASE_URL!);
  try {
    const [tenant] = await db.insert(s.tenants).values({ name: `hwink-erase-${Date.now()}`, type: "B2C_FAMILY" } as any).returning();
    const learnerId = await seedLearner(s, db, tenant.id, "hwinke");
    const siblingId = await seedLearner(s, db, tenant.id, "hwinks");
    const first = await seedInk(s, db, tenant.id, learnerId, "1");
    const second = await seedInk(s, db, tenant.id, learnerId, "2");
    const sibling = await seedInk(s, db, tenant.id, siblingId, "1");

    const exported = await learningData(db, { subjectId: learnerId, tenantId: tenant.id });
    assert.equal(exported.counts.homework_work_inks, 2);
    const text = JSON.stringify(exported.bundle.homework_work_inks);
    assert.doesNotMatch(text, /scratch-pad|storageKey/, "the export never carries the private key");
    assert.match(text, /"questionRevision":1/);
    assert.match(text, /"strokeCount":2/);

    const erased = await learningData(db, { subjectId: learnerId, tenantId: tenant.id }, true);
    assert.equal(erased.counts.homework_work_inks, 2);
    assert.equal(erased.counts.homework_ink_object_deletion_queued, 2);
    assert.equal((await db.select().from(s.homeworkWorkInks).where(eq(s.homeworkWorkInks.learnerId, learnerId))).length, 0);
    for (const { storageKey } of [first, second]) {
      const queued = await db.select().from(s.tutorKPhotoObjectDeletions).where(eq(s.tutorKPhotoObjectDeletions.storageKey, storageKey));
      assert.deepEqual(queued.map((q: any) => [q.reason, q.tenantId]), [["erasure", tenant.id]]);
    }
    assert.equal((await db.select().from(s.homeworkWorkInks).where(eq(s.homeworkWorkInks.id, sibling.id))).length, 1, "the sibling's ink is untouched");
    assert.equal((await db.select().from(s.tutorKPhotoObjectDeletions).where(eq(s.tutorKPhotoObjectDeletions.storageKey, sibling.storageKey))).length, 0);
  } finally {
    await (db as any).$client?.end?.();
  }
});
