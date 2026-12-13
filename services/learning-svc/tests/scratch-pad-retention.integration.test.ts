import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import {
  closeDb,
  createDb,
  HANDWRITING_DATA_CLASSES,
  legalHolds,
  retentionPolicies,
  scratchPadActivityLinks,
  scratchPadArtifacts,
  scratchPadExports,
  scratchPadFeedback,
  scratchPadPages,
  scratchPadRecognitionResults,
  scratchPadReviewEvents,
  scratchPadSessions,
  scratchPadStrokes,
  tutorKPhotoObjectDeletions,
} from "@aivo/db";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { buildArtifactKey } from "../src/lib/scratch-pad-storage.js";
import { DrizzleScratchPadStore } from "../src/services/scratch-pad-store.js";
import { runScratchPadRetentionSweep } from "../src/services/scratch-pad-retention.js";

const SKIP = dbSuiteSkip();
let db: any;

before(() => {
  if (SKIP) return;
  db = createDb(process.env.DATABASE_URL!);
});

after(async () => {
  if (db) await closeDb(db);
});

function monthsBefore(date: Date, months: number): Date {
  const result = new Date(date);
  result.setUTCMonth(result.getUTCMonth() - months);
  return result;
}

function daysBefore(date: Date, days: number): Date {
  return new Date(date.getTime() - days * 24 * 60 * 60 * 1000);
}

test("scratch-pad retention applies the default, tenant period, legal holds, and tombstone queue", { skip: SKIP }, async () => {
  const now = new Date("2026-12-15T00:00:00.000Z");
  const defaultTenant = randomUUID();
  const defaultLearner = randomUUID();
  const shortTenant = randomUUID();
  const capTenant = randomUUID();
  const heldTenant = randomUUID();
  const learnerHoldTenant = randomUUID();
  const learnerHeldLearner = randomUUID();

  const expiredId = `retention-${randomUUID()}`;
  const retainedMonthId = `retention-${randomUUID()}`;
  const shortExpiredId = `retention-${randomUUID()}`;
  const shortRetainedId = `retention-${randomUUID()}`;
  const cappedId = `retention-${randomUUID()}`;
  const heldTenantId = `retention-${randomUUID()}`;
  const heldLearnerId = `retention-${randomUUID()}`;
  const pageId = `page-${randomUUID()}`;

  const defaultRefKey = buildArtifactKey(defaultTenant, defaultLearner, expiredId, "page-ref.json");
  const ledgerRefKey = buildArtifactKey(defaultTenant, defaultLearner, expiredId, "ledger-ref.json");
  const artifactKey = buildArtifactKey(defaultTenant, defaultLearner, expiredId, "artifact.json");
  const previewKey = buildArtifactKey(defaultTenant, defaultLearner, expiredId, "preview.svg");
  const exportKey = buildArtifactKey(defaultTenant, defaultLearner, expiredId, "export.pdf");

  await db.insert(retentionPolicies).values([
    {
      tenantId: shortTenant,
      dataClass: HANDWRITING_DATA_CLASSES.turnedInWork,
      retentionDays: 30,
      disposition: "purge",
      legalHold: false,
    },
    {
      tenantId: capTenant,
      dataClass: HANDWRITING_DATA_CLASSES.turnedInWork,
      retentionDays: 400,
      disposition: "purge",
      legalHold: false,
    },
    {
      tenantId: heldTenant,
      dataClass: HANDWRITING_DATA_CLASSES.turnedInWork,
      retentionDays: 30,
      disposition: "purge",
      legalHold: true,
    },
  ]);
  await db.insert(legalHolds).values({
    tenantId: learnerHoldTenant,
    scopeType: "learner",
    scopeId: learnerHeldLearner,
    reason: "retention test",
    custodian: "test",
  });

  const sessions = [
    { id: expiredId, tenantId: defaultTenant, learnerId: defaultLearner, date: monthsBefore(now, 13) },
    { id: retainedMonthId, tenantId: defaultTenant, learnerId: defaultLearner, date: monthsBefore(now, 1) },
    { id: shortExpiredId, tenantId: shortTenant, learnerId: randomUUID(), date: daysBefore(now, 31) },
    { id: shortRetainedId, tenantId: shortTenant, learnerId: randomUUID(), date: daysBefore(now, 29) },
    { id: cappedId, tenantId: capTenant, learnerId: randomUUID(), date: daysBefore(now, 370) },
    { id: heldTenantId, tenantId: heldTenant, learnerId: randomUUID(), date: monthsBefore(now, 13) },
    { id: heldLearnerId, tenantId: learnerHoldTenant, learnerId: learnerHeldLearner, date: monthsBefore(now, 13) },
  ];
  await db.insert(scratchPadSessions).values(
    sessions.map(({ id, tenantId, learnerId, date }) => ({
      id,
      tenantId,
      learnerId,
      mode: "math_grid",
      template: "math_grid",
      prompt: "synthetic retention fixture",
      lessonSessionId: id === expiredId ? "lesson-retention" : "",
      status: "submitted",
      createdAt: date,
      updatedAt: date,
      submittedAt: date,
    })),
  );

  await db.insert(scratchPadPages).values({
    id: pageId,
    sessionId: expiredId,
    tenantId: defaultTenant,
    strokesJson: {
      $ref: "scratch-pad-object/1",
      key: defaultRefKey,
      digest: `sha256:${"c".repeat(64)}`,
      byteSize: 1,
      strokeCount: 0,
      objectCount: 0,
    },
    objectsJson: [],
  });
  await db.insert(scratchPadStrokes).values({
    id: `ledger-${randomUUID()}`,
    sessionId: expiredId,
    pageId,
    tenantId: defaultTenant,
    seq: 1,
    payloadJson: {
      $ref: "scratch-pad-object/1",
      key: ledgerRefKey,
      digest: `sha256:${"d".repeat(64)}`,
      byteSize: 1,
      strokeCount: 0,
      objectCount: 0,
    },
    payloadDigest: "sha256:synthetic",
  });
  await db.insert(scratchPadArtifacts).values({
    id: `artifact-${randomUUID()}`,
    sessionId: expiredId,
    tenantId: defaultTenant,
    storageKey: artifactKey,
    previewStorageKey: previewKey,
  });
  await db.insert(scratchPadExports).values({
    id: `export-${randomUUID()}`,
    sessionId: expiredId,
    tenantId: defaultTenant,
    format: "pdf",
    storageKey: exportKey,
  });
  await db.insert(scratchPadActivityLinks).values({
    id: `link-${randomUUID()}`,
    sessionId: expiredId,
    tenantId: defaultTenant,
  });
  await db.insert(scratchPadRecognitionResults).values({
    id: `recognition-${randomUUID()}`,
    sessionId: expiredId,
    tenantId: defaultTenant,
    recognitionType: "math_expression",
  });
  await db.insert(scratchPadFeedback).values({
    id: `feedback-${randomUUID()}`,
    sessionId: expiredId,
    tenantId: defaultTenant,
    actorType: "teacher",
  });
  await db.insert(scratchPadReviewEvents).values({
    id: `review-${randomUUID()}`,
    sessionId: expiredId,
    tenantId: defaultTenant,
    learnerId: defaultLearner,
    actorType: "teacher",
    action: "viewed",
  });

  const stats = await runScratchPadRetentionSweep(db, now, {});
  assert.deepEqual(stats, { expired: 3, held: 2, skipped: 0 });

  const tombstoned = await db.select().from(scratchPadSessions).where(eq(scratchPadSessions.id, expiredId));
  assert.equal(tombstoned[0]?.status, "deleted");
  assert.equal(tombstoned[0]?.prompt, "");
  assert.ok(tombstoned[0]?.deletedAt);
  const expiredSessions = await db
    .select({ id: scratchPadSessions.id, status: scratchPadSessions.status })
    .from(scratchPadSessions)
    .where(inArray(scratchPadSessions.id, [expiredId, shortExpiredId, cappedId]));
  assert.deepEqual(
    new Set(expiredSessions.filter((row: { status: string }) => row.status === "deleted").map((row: { id: string }) => row.id)),
    new Set([expiredId, shortExpiredId, cappedId]),
  );
  for (const [table, idColumn] of [
    [scratchPadPages, scratchPadPages.sessionId],
    [scratchPadStrokes, scratchPadStrokes.sessionId],
    [scratchPadArtifacts, scratchPadArtifacts.sessionId],
    [scratchPadExports, scratchPadExports.sessionId],
    [scratchPadActivityLinks, scratchPadActivityLinks.sessionId],
    [scratchPadRecognitionResults, scratchPadRecognitionResults.sessionId],
    [scratchPadFeedback, scratchPadFeedback.sessionId],
  ] as const) {
    const rows = await db.select().from(table).where(eq(idColumn, expiredId));
    assert.equal(rows.length, 0);
  }
  const reviews = await db.select().from(scratchPadReviewEvents).where(eq(scratchPadReviewEvents.sessionId, expiredId));
  assert.equal(reviews.length, 1);

  const queued = await db
    .select({ storageKey: tutorKPhotoObjectDeletions.storageKey })
    .from(tutorKPhotoObjectDeletions)
    .where(
      and(
        eq(tutorKPhotoObjectDeletions.tenantId, defaultTenant),
        inArray(tutorKPhotoObjectDeletions.storageKey, [
          defaultRefKey,
          ledgerRefKey,
          artifactKey,
          previewKey,
          exportKey,
        ]),
      ),
    );
  assert.deepEqual(new Set(queued.map((row: { storageKey: string }) => row.storageKey)), new Set([
    defaultRefKey,
    ledgerRefKey,
    artifactKey,
    previewKey,
    exportKey,
  ]));

  const retained = await db
    .select({ id: scratchPadSessions.id, deletedAt: scratchPadSessions.deletedAt })
    .from(scratchPadSessions)
    .where(inArray(scratchPadSessions.id, [retainedMonthId, shortRetainedId]));
  assert.deepEqual(new Set(retained.map((row: { id: string }) => row.id)), new Set([retainedMonthId, shortRetainedId]));
  assert.ok(retained.every((row: { deletedAt: Date | null }) => row.deletedAt === null));
  const heldSessions = await db
    .select({ id: scratchPadSessions.id, deletedAt: scratchPadSessions.deletedAt })
    .from(scratchPadSessions)
    .where(inArray(scratchPadSessions.id, [heldTenantId, heldLearnerId]));
  assert.ok(heldSessions.every((row: { deletedAt: Date | null }) => row.deletedAt === null));

  const scratchStore = new DrizzleScratchPadStore(db);
  const history = await scratchStore.listHistory(defaultTenant, defaultLearner, 50);
  const lessonListing = await scratchStore.listByLesson(defaultTenant, "lesson-retention");
  assert.equal(history.some((row) => row.id === expiredId), false);
  assert.equal(lessonListing.some((row) => row.id === expiredId), false);

  const mismatchTenant = randomUUID();
  const mismatchLearner = randomUUID();
  const mismatchId = `retention-${randomUUID()}`;
  await db.insert(scratchPadSessions).values({
    id: mismatchId,
    tenantId: mismatchTenant,
    learnerId: mismatchLearner,
    mode: "math_grid",
    template: "math_grid",
    prompt: "synthetic retention fixture",
    status: "submitted",
    createdAt: monthsBefore(now, 13),
    updatedAt: monthsBefore(now, 13),
    submittedAt: monthsBefore(now, 13),
  });
  await db.insert(scratchPadPages).values({
    id: `page-${randomUUID()}`,
    sessionId: mismatchId,
    tenantId: mismatchTenant,
    strokesJson: {
      $ref: "scratch-pad-object/1",
      key: buildArtifactKey(randomUUID(), randomUUID(), mismatchId, "page-ref.json"),
      digest: `sha256:${"e".repeat(64)}`,
      byteSize: 1,
      strokeCount: 0,
      objectCount: 0,
    },
    objectsJson: [],
  });
  await assert.rejects(() => runScratchPadRetentionSweep(db, now, {}), {
    message: "scratch_object_scope_unverified",
  });
});
