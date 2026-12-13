import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import {
  closeDb,
  createDb,
  HANDWRITING_DATA_CLASSES,
  homeworkWorkInks,
  legalHolds,
  retentionPolicies,
  tutorKPhotoObjectDeletions,
} from "@aivo/db";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { homeworkInkStorageKey } from "../src/lib/homework-ink.js";
import type { KArtifactStore } from "../src/lib/k-artifact-storage.js";
import { runKPhotoRetentionSweep } from "../src/lib/k-photo-retention.js";
import { sweepHomeworkInkRetention } from "../src/lib/homework-ink-retention.js";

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

function inkFixture(tenantId: string, learnerId: string, updatedAt: Date) {
  const id = `hwink_${randomUUID()}`;
  return {
    id,
    tenantId,
    learnerId,
    sessionId: randomUUID(),
    assignmentId: randomUUID(),
    itemNumber: "1",
    questionId: "synthetic-question",
    questionRevision: 1,
    revision: 1,
    storageKey: homeworkInkStorageKey(tenantId, learnerId, id, 1),
    contentType: "application/json",
    byteSize: 1,
    contentDigest: "sha256:synthetic",
    strokeCount: 0,
    pointCount: 0,
    width: 400,
    height: 300,
    savedByRole: "learner",
    createdAt: monthsBefore(updatedAt, 13),
    updatedAt,
  };
}

test("homework ink retention tracks tenant and learner holds separately", { skip: SKIP }, async () => {
  const now = new Date("2026-12-15T00:00:00.000Z");
  const defaultTenant = randomUUID();
  const defaultLearner = randomUUID();
  const shortTenant = randomUUID();
  const heldTenant = randomUUID();
  const learnerHoldTenant = randomUUID();
  const heldLearner = randomUUID();

  await db.insert(retentionPolicies).values([
    {
      tenantId: shortTenant,
      dataClass: HANDWRITING_DATA_CLASSES.homeworkInk,
      retentionDays: 30,
      disposition: "purge",
      legalHold: false,
    },
    {
      tenantId: heldTenant,
      dataClass: HANDWRITING_DATA_CLASSES.homeworkInk,
      retentionDays: 30,
      disposition: "purge",
      legalHold: true,
    },
  ]);
  await db.insert(legalHolds).values({
    tenantId: learnerHoldTenant,
    scopeType: "learner",
    scopeId: heldLearner,
    reason: "homework ink retention test",
    custodian: "test",
  });

  const expired = inkFixture(defaultTenant, defaultLearner, monthsBefore(now, 13));
  const retained = inkFixture(defaultTenant, defaultLearner, monthsBefore(now, 1));
  const shortExpired = inkFixture(shortTenant, randomUUID(), daysBefore(now, 31));
  const shortRetained = inkFixture(shortTenant, randomUUID(), daysBefore(now, 29));
  const tenantHeld = inkFixture(heldTenant, randomUUID(), monthsBefore(now, 13));
  const learnerHeld = inkFixture(learnerHoldTenant, heldLearner, monthsBefore(now, 13));
  const rows = [expired, retained, shortExpired, shortRetained, tenantHeld, learnerHeld];
  await db.insert(homeworkWorkInks).values(rows);

  const stats = await sweepHomeworkInkRetention(db, now, {});
  assert.deepEqual(stats, { expired: 2, held: 2, skipped: 0 });

  const remaining = await db
    .select({ id: homeworkWorkInks.id })
    .from(homeworkWorkInks)
    .where(inArray(homeworkWorkInks.id, rows.map((row) => row.id)));
  assert.deepEqual(
    new Set(remaining.map((row: { id: string }) => row.id)),
    new Set([retained.id, shortRetained.id, tenantHeld.id, learnerHeld.id]),
  );

  const queued = await db
    .select({ storageKey: tutorKPhotoObjectDeletions.storageKey, reason: tutorKPhotoObjectDeletions.reason })
    .from(tutorKPhotoObjectDeletions)
    .where(inArray(tutorKPhotoObjectDeletions.storageKey, [expired.storageKey, shortExpired.storageKey]));
  assert.deepEqual(
    new Map(queued.map((row: { storageKey: string; reason: string }) => [row.storageKey, row.reason])),
    new Map([
      [expired.storageKey, "retention"],
      [shortExpired.storageKey, "retention"],
    ]),
  );

  const integrated = inkFixture(randomUUID(), randomUUID(), monthsBefore(now, 13));
  await db.insert(homeworkWorkInks).values(integrated);
  const deletedKeys: string[] = [];
  const store: KArtifactStore = {
    async put() {},
    async get() {
      return null;
    },
    async delete(key) {
      deletedKeys.push(key);
    },
  };
  const sweep = await runKPhotoRetentionSweep(db, store, now, {});
  assert.equal(sweep.inkExpired, 1);
  assert.equal(sweep.inkHeld, 2);
  assert.equal(sweep.inkSkipped, 0);
  assert.ok(deletedKeys.includes(integrated.storageKey));
  assert.equal((await db.select().from(homeworkWorkInks).where(eq(homeworkWorkInks.id, integrated.id))).length, 0);
});
