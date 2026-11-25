/**
 * R15 / R6 — learner erasure reaches kindergarten photos and artifact
 * reviews (migration 0449), on real Postgres through learning-svc's
 * governance lifecycle (`learningData`, the shared-DB subscriber behind
 * /__governance/erase and /__governance/export).
 *
 *   1. export lists the photo metadata and the reviews, never the photo's
 *      storage key or the reviewer's user id;
 *   2. erase deletes and counts both tables and queues every stored photo
 *      object in tutor_k_photo_object_deletions (keys only) in the same
 *      transaction, so tutor-svc's photo sweep removes the bytes
 *      (services/tutor-svc/tests/r15-k-artifact-review-photos.test.ts drains
 *      such a queue row); a photo already deleted queues nothing;
 *   3. another learner's photo is untouched.
 *
 * Skipped without DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

async function seedKinder(s: any, db: any, tenantId: string, label: string) {
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [parent] = await db.insert(s.users).values({ tenantId, name: `${label} Parent`, role: "PARENT", email: `${label}-p-${stamp}@test.local` } as any).returning();
  const [kid] = await db.insert(s.users).values({ tenantId, name: `${label} Kid`, role: "LEARNER", email: `${label}-k-${stamp}@test.local` } as any).returning();
  const [learner] = await db.insert(s.learners).values({ tenantId, userId: kid.id, parentId: parent.id, name: `${label} Kid`, gradeLevel: "K" } as any).returning();
  return { learnerId: learner.id as string, parentId: parent.id as string };
}

async function seedPhoto(s: any, db: any, tenantId: string, learnerId: string, opts: { deleted?: boolean } = {}) {
  const id = randomUUID();
  const storageKey = opts.deleted ? null : `scratch-pad/${tenantId}/${learnerId}/k-photo-${id}/photo.jpg`;
  await db.insert(s.tutorKPhotos).values({
    id, tenantId, learnerId, sessionId: randomUUID(), stepId: "seg-1:draw", storageKey, contentType: "image/jpeg",
    byteSize: 152, sha256: "a".repeat(64), width: 64, height: 48, consentRecordId: randomUUID(), capturedByRole: "learner",
    expiresAt: new Date(Date.now() + 90 * 86_400_000),
    ...(opts.deleted ? { deletedAt: new Date(), deletedReason: "guardian_deleted", deletedByRole: "guardian" } : {}),
  } as any);
  return { id, storageKey };
}

test("R15 erasure deletes kindergarten photos and reviews and queues every stored photo object", { skip: SKIP }, async () => {
  const s = await import("@aivo/db");
  const { learningData } = await import("../src/services/learning-data-lifecycle.js");
  const db = s.createDb(process.env.DATABASE_URL!);
  try {
    const [tenant] = await db.insert(s.tenants).values({ name: `r15-erase-${Date.now()}`, type: "B2C_FAMILY" } as any).returning();
    const kid = await seedKinder(s, db, tenant.id, "r15e");
    const sibling = await seedKinder(s, db, tenant.id, "r15s");
    const stored = await seedPhoto(s, db, tenant.id, kid.learnerId);
    await seedPhoto(s, db, tenant.id, kid.learnerId, { deleted: true });
    const siblingPhoto = await seedPhoto(s, db, tenant.id, sibling.learnerId);
    await db.insert(s.tutorKArtifactReviews).values({
      tenantId: tenant.id, learnerId: kid.learnerId, answerId: randomUUID(), sessionId: randomUUID(), stepId: "seg-1:draw",
      artifactKind: "photo", artifactKey: "b".repeat(64), reviewerId: kid.parentId, reviewerRelationship: "guardian", seen: true, note: "Synthetic note.",
    } as any);

    const exported = await learningData(db, { subjectId: kid.learnerId, tenantId: tenant.id });
    assert.equal(exported.counts.tutor_k_photos, 2);
    assert.equal(exported.counts.tutor_k_artifact_reviews, 1);
    const text = JSON.stringify(exported.bundle.tutor_k_photos);
    assert.doesNotMatch(text, /scratch-pad|storageKey/, "the export never carries the private key");
    assert.doesNotMatch(JSON.stringify(exported.bundle.tutor_k_artifact_reviews), new RegExp(kid.parentId), "nor the reviewer's user id");
    assert.match(JSON.stringify(exported.bundle.tutor_k_artifact_reviews), /Synthetic note\./, "the note about the child's work is exported");

    const erased = await learningData(db, { subjectId: kid.learnerId, tenantId: tenant.id }, true);
    assert.equal(erased.counts.tutor_k_photos, 2);
    assert.equal(erased.counts.tutor_k_artifact_reviews, 1);
    assert.equal(erased.counts.k_photo_object_deletion_queued, 1, "only the stored object is queued");
    assert.equal((await db.select().from(s.tutorKPhotos).where(eq(s.tutorKPhotos.learnerId, kid.learnerId))).length, 0);
    assert.equal((await db.select().from(s.tutorKArtifactReviews).where(eq(s.tutorKArtifactReviews.learnerId, kid.learnerId))).length, 0);
    const queued = await db.select().from(s.tutorKPhotoObjectDeletions).where(eq(s.tutorKPhotoObjectDeletions.storageKey, stored.storageKey!));
    assert.equal(queued.length, 1);
    assert.equal(queued[0].reason, "erasure");
    assert.equal(queued[0].tenantId, tenant.id);
    assert.equal((await db.select().from(s.tutorKPhotos).where(eq(s.tutorKPhotos.id, siblingPhoto.id))).length, 1, "the sibling's photo is untouched");
    const siblingQueued = await db.select().from(s.tutorKPhotoObjectDeletions).where(eq(s.tutorKPhotoObjectDeletions.storageKey, siblingPhoto.storageKey!));
    assert.equal(siblingQueued.length, 0);
  } finally {
    await (db as any).$client?.end?.();
  }
});
