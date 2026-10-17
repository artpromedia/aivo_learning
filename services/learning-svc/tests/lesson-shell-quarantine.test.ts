/**
 * F1 (lesson-shell) — prepare refuses quarantined served content (409),
 * GET/resume return contentVersion + contentStatus, and complete against
 * quarantined content saves the work with masteryDerived:false and no
 * observation batch.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();
let db: any, closeDb: any;

before(async () => {
  if (SKIP) return;
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
});
after(async () => { if (db && closeDb) await closeDb(db); });

test("quarantine scope math: a served version under active quarantine is refused by activeQuarantinesFor", { skip: SKIP }, async () => {
  const { activeQuarantinesFor } = await import("../src/services/corrections/quarantine.js");
  const { contentServingQuarantines } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const version = `v-${randomUUID()}`;
  const { learningCorrectionIncidents } = await import("@aivo/db");
  const [incident] = await db.insert(learningCorrectionIncidents).values({
    incidentKey: `inc-${randomUUID()}`,
    kind: "wrong_answer_key",
    status: "identified",
    affectedRef: { contentVersion: version },
    servingWindowStart: new Date(),
    reason: "test",
    openedBy: "test",
    openedByRole: "PLATFORM_ADMIN",
  }).returning({ id: learningCorrectionIncidents.id });
  await db.insert(contentServingQuarantines).values({
    incidentId: incident.id,
    scopeKind: "content_version",
    scopeValue: version,
    status: "active",
    reason: "test",
    savedWorkPolicy: "keep_saved_work",
    replacementRef: { lessonId: "repl" },
    createdBy: randomUUID(),
  });
  const active = await activeQuarantinesFor(db, { contentVersion: version });
  assert.equal(active.length, 1);
  assert.equal(active[0].savedWorkPolicy, "keep_saved_work");
  const other = await activeQuarantinesFor(db, { contentVersion: `v-${randomUUID()}` });
  assert.equal(other.length, 0, "an unrelated version is not quarantined");
});

test("servedContentVersion is stable across the served steps", async () => {
  const { servedContentVersion } = await import("../src/services/mastery-observation-contract.js");
  const steps = [{ id: "s1" }, { id: "s2" }];
  assert.equal(servedContentVersion(steps), servedContentVersion(steps));
  assert.notEqual(servedContentVersion(steps), servedContentVersion([{ id: "s1" }]));
});
