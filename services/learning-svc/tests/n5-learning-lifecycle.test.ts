import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import * as s from "@aivo/db";
import { eq } from "drizzle-orm";
import {
  learningData,
  LEARNING_DATA,
  LEARNING_PARENTS,
} from "../src/services/learning-data-lifecycle.js";
import { LEARNING_EXPORT_FIELDS } from "../src/services/learning-export-fields.js";
import { getTableConfig } from "drizzle-orm/pg-core";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const skip = dbSuiteSkip();
if (skip && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1")
  throw new Error("N5 requires DATABASE_URL");

test(
  "N5 adult subjects have empty learning data; unknown, child and wrong-tenant aliases still require resolution",
  { skip },
  async () => {
    const db = s.createDb(process.env.DATABASE_URL!);
    try {
      const [tenant] = await db
        .insert(s.tenants)
        .values({ name: "Synthetic adult lifecycle" })
        .returning();
      const [user] = await db
        .insert(s.users)
        .values({
          tenantId: tenant.id,
          role: "PARENT",
          name: "Synthetic",
          email: `${randomUUID()}@test.local`,
        })
        .returning();
      for (const erase of [false, true])
        assert.deepEqual(
          await learningData(
            db,
            { subjectId: user.id, tenantId: tenant.id },
            erase,
          ),
          { counts: {}, bundle: {} },
        );
      await assert.rejects(
        learningData(db, { subjectId: randomUUID(), tenantId: tenant.id }),
        /alias_review_required/,
      );
      await assert.rejects(
        learningData(db, { subjectId: user.id, tenantId: randomUUID() }),
        /alias_review_required/,
      );
      await db
        .update(s.users)
        .set({ role: "LEARNER" })
        .where(eq(s.users.id, user.id));
      await assert.rejects(
        learningData(db, { subjectId: user.id, tenantId: tenant.id }),
        /alias_review_required/,
      );
    } finally {
      await (db as any).$client?.end?.();
    }
  },
);

test("T15 every FK child of owned session/outcome parents has an explicit lifecycle disposition", () => {
  const owned = new Set<string>(
    [...LEARNING_DATA, ...LEARNING_PARENTS].map(([name]) => name),
  );
  owned.add("lesson_content");
  for (const table of Object.values(s)) {
    let config;
    try {
      config = getTableConfig(table as any);
    } catch {
      continue;
    }
    for (const fk of config.foreignKeys) {
      const parent = getTableConfig(fk.reference().foreignTable).name;
      if (
        ["tutor_sessions", "tutor_outcome_records", "lesson_sessions"].includes(
          parent,
        )
      )
        assert.ok(
          owned.has(config.name),
          `${config.name} needs a lifecycle disposition before ${parent}`,
        );
    }
  }
});
test("N5 every learning-svc inventory class is exported/erased here with a reviewed projection", () => {
  const owned = new Set<string>(
    [...LEARNING_DATA, ...LEARNING_PARENTS].map(([name]) => name),
  );
  // Exported/erased explicitly in learningData before the owned loop.
  for (const name of ["entry_check_sessions", "entry_check_evidence", "cbm_series"])
    owned.add(name);
  const claimed = s.LEARNER_LIFECYCLE_INVENTORY.filter(
    ([, , , disposition]) => disposition === "learning-svc/export+erase",
  ).map(([, name]) => name as string);
  assert.deepEqual(
    claimed.filter((name) => !owned.has(name)),
    [],
    "inventory says learning-svc/export+erase but learningData does not cover it",
  );
  for (const [name, table] of [...LEARNING_DATA, ...LEARNING_PARENTS]) {
    const fields = LEARNING_EXPORT_FIELDS[name];
    assert.ok(fields, `${name} needs an export projection`);
    for (const field of fields)
      assert.ok((table as any)[field], `${name}.${field} is not a column`);
  }
});
test(
  "T15 real FK export/erase resolves aliases, blocks unowned files and rolls back midway database failure",
  { skip },
  async () => {
    const db = s.createDb(process.env.DATABASE_URL!);
    const [tenant] = await db
      .insert(s.tenants)
      .values({ name: "N5 lifecycle synthetic", type: "B2C_FAMILY" } as any)
      .returning();
    const [user] = await db
      .insert(s.users)
      .values({
        tenantId: tenant.id,
        name: "Synthetic",
        role: "LEARNER",
        email: `${randomUUID()}@test.local`,
      } as any)
      .returning();
    const [learner] = await db
      .insert(s.learners)
      .values({
        tenantId: tenant.id,
        userId: user.id,
        parentId: user.id,
        name: "Synthetic",
      } as any)
      .returning();
    const [session] = await db
      .insert(s.tutorSessions)
      .values({
        tenantId: tenant.id,
        learnerId: learner.id,
        tutorSku: "nova",
        tutorName: "Nova",
      })
      .returning();
    const planId = randomUUID();
    await db.insert(s.tutorLearningPlans).values({
      tenantId: tenant.id,
      learnerId: learner.id,
      sessionId: session.id,
      planId,
      planVersion: 1,
      tutorKey: "nova",
      document: {},
    });
    const [record] = await db
      .insert(s.tutorOutcomeRecords)
      .values({
        tenantId: tenant.id,
        learnerId: learner.id,
        sessionId: session.id,
        planId,
        planVersion: 1,
        tutorKey: "nova",
        document: {},
      })
      .returning();
    await db.insert(s.tutorOutcomeReceiptClaims).values({
      tenantId: tenant.id,
      learnerId: learner.id,
      sessionId: session.id,
      outcomeRecordId: record.id,
      receiptKey: randomUUID(),
      segmentId: "synthetic",
    });
    const subject = { subjectId: user.id, tenantId: tenant.id };
    await db.insert(s.learnerSettings).values({ learnerId: learner.id });
    await assert.rejects(
      learningData(db, subject, true),
      /owner_review_required:learner_settings/,
    );
    await db
      .delete(s.learnerSettings)
      .where(eq(s.learnerSettings.learnerId, learner.id));
    const exported = await learningData(db, subject);
    assert.equal(exported.counts.tutor_learning_plans, 1);
    assert.equal(exported.counts.tutor_outcome_records, 1);
    assert.equal(exported.counts.tutor_outcome_receipt_claims, 1);
    const scratchId = randomUUID();
    const scratchPageId = randomUUID();
    const scratchArtifactId = randomUUID();
    const scratchExportId = randomUUID();
    const vectorKey = `scratch-pad/${tenant.id}/${user.id}/${scratchId}/synthetic-vector.json`;
    const previewKey = `scratch-pad/${tenant.id}/${user.id}/${scratchId}/synthetic-preview.svg`;
    const exportKey = `scratch-pad/${tenant.id}/${user.id}/${scratchId}/synthetic-export.svg`;
    const scratchSession = { id: scratchId, tenantId: tenant.id, learnerId: user.id };
    const pointStrokes = [{ tool: "pencil", points: [{ x: 12, y: 34, t: 56 }] }];
    const ledgerPayload = {
      schemaVersion: 1,
      sessionId: scratchId,
      pageId: scratchPageId,
      seq: 1,
      strokes: pointStrokes,
      objects: [],
      removedStrokeIds: [],
      removedObjectIds: [],
      clientClock: "2026-01-01T00:00:01.000Z",
    };
    const { writeLedgerPayload, writePageSnapshot } = await import(
      "../src/services/scratch-pad-points.js"
    );
    const { computePayloadDigest } = await import(
      "../src/services/scratch-pad-store.js"
    );
    const pageRef = await writePageSnapshot(
      scratchSession,
      { id: scratchPageId },
      { strokes: pointStrokes, objects: [] },
      1,
    );
    const ledgerRef = await writeLedgerPayload(scratchSession, ledgerPayload);
    const scratchObjectKeys = [
      vectorKey,
      previewKey,
      exportKey,
      pageRef.key,
      ledgerRef.key,
    ];
    await db.insert(s.scratchPadSessions).values({
      id: scratchId,
      tenantId: tenant.id,
      learnerId: user.id,
      mode: "math_grid",
      template: "blank",
      prompt: "Synthetic scratch-pad lifecycle",
      status: "submitted",
    });
    await db.insert(s.scratchPadPages).values({
      id: scratchPageId,
      sessionId: scratchId,
      tenantId: tenant.id,
      pageIndex: 0,
      strokesJson: pageRef,
      objectsJson: [],
    });
    await db.insert(s.scratchPadStrokes).values({
      id: randomUUID(),
      sessionId: scratchId,
      pageId: scratchPageId,
      tenantId: tenant.id,
      seq: 1,
      payloadJson: ledgerRef,
      payloadDigest: computePayloadDigest(ledgerPayload as any),
      strokeCount: 1,
    });
    await db.insert(s.scratchPadActivityLinks).values({
      id: randomUUID(),
      sessionId: scratchId,
      tenantId: tenant.id,
    });
    await db.insert(s.scratchPadRecognitionResults).values({
      id: randomUUID(),
      sessionId: scratchId,
      tenantId: tenant.id,
      recognitionType: "math_expression",
      resultJson: { recognizedExpression: "synthetic" },
    });
    await db.insert(s.scratchPadFeedback).values({
      id: randomUUID(),
      sessionId: scratchId,
      tenantId: tenant.id,
      actorType: "teacher",
      feedbackText: "Synthetic feedback",
    });
    await db.insert(s.scratchPadExports).values({
      id: scratchExportId,
      sessionId: scratchId,
      tenantId: tenant.id,
      storageKey: exportKey,
      requestedByRole: "parent",
    });
    await db.insert(s.scratchPadArtifacts).values({
      id: scratchArtifactId,
      sessionId: scratchId,
      tenantId: tenant.id,
      storageKey: vectorKey,
      previewStorageKey: previewKey,
    });
    await db.insert(s.scratchPadReviewEvents).values({
      id: randomUUID(),
      sessionId: scratchId,
      tenantId: tenant.id,
      learnerId: user.id,
      actorType: "parent",
      actorId: user.id,
      action: "viewed",
    });

    const scratchExport = await learningData(db, subject);
    const scratchBundle = scratchExport.bundle as Record<string, any[]>;
    assert.equal(scratchExport.counts.scratch_pad_sessions, 1);
    assert.equal(scratchBundle.scratch_pad_sessions.length, 1);
    assert.equal(scratchBundle.scratch_pad_pages.length, 1);
    assert.equal(scratchBundle.scratch_pad_artifacts.length, 1);
    assert.deepEqual(scratchBundle.scratch_pad_pages[0].strokesJson, pointStrokes);
    const bundleJson = JSON.stringify(scratchExport.bundle);
    for (const key of scratchObjectKeys) assert.equal(bundleJson.includes(key), false);
    assert.doesNotMatch(bundleJson, /scratch-pad-object\/1/);
    assert.doesNotMatch(bundleJson, /"storageKey"|"previewStorageKey"|"storage_key"|"preview_storage_key"/);

    const unsafeSessionId = randomUUID();
    const unsafeKey = `scratch-pad/${tenant.id}/${randomUUID()}/${unsafeSessionId}/unsafe.json`;
    const safeArtifactKey = `scratch-pad/${tenant.id}/${user.id}/${unsafeSessionId}/safe.json`;
    const unsafePageId = randomUUID();
    await db.insert(s.scratchPadSessions).values({
      id: unsafeSessionId,
      tenantId: tenant.id,
      learnerId: user.id,
      mode: "math_grid",
      template: "blank",
    });
    await db.insert(s.scratchPadArtifacts).values({
      id: randomUUID(),
      sessionId: unsafeSessionId,
      tenantId: tenant.id,
      storageKey: safeArtifactKey,
    });
    await db.insert(s.scratchPadPages).values({
      id: unsafePageId,
      sessionId: unsafeSessionId,
      tenantId: tenant.id,
      strokesJson: {
        $ref: "scratch-pad-object/1",
        key: unsafeKey,
        digest: `sha256:${"b".repeat(64)}`,
        byteSize: 1,
        strokeCount: 1,
        objectCount: 0,
      },
      objectsJson: [],
    });
    await assert.rejects(
      learningData(db, subject, true),
      /scratch_object_scope_unverified/,
    );
    assert.equal(
      (await db.select().from(s.scratchPadSessions).where(eq(s.scratchPadSessions.id, unsafeSessionId))).length,
      1,
    );
    assert.equal(
      (await db.select().from(s.scratchPadArtifacts).where(eq(s.scratchPadArtifacts.sessionId, unsafeSessionId))).length,
      1,
    );
    assert.equal(
      (await db.select().from(s.scratchPadPages).where(eq(s.scratchPadPages.id, unsafePageId))).length,
      1,
    );
    await db.delete(s.scratchPadArtifacts).where(eq(s.scratchPadArtifacts.sessionId, unsafeSessionId));
    await db.delete(s.scratchPadPages).where(eq(s.scratchPadPages.sessionId, unsafeSessionId));
    await db.delete(s.scratchPadSessions).where(eq(s.scratchPadSessions.id, unsafeSessionId));
    const failingDb = {
      transaction: (fn: (tx: any) => Promise<unknown>) =>
        db.transaction((tx: any) =>
          fn(
            new Proxy(tx, {
              get(target, property) {
                if (property === "delete")
                  return (table: unknown) => {
                    if (table === s.tutorSessions)
                      throw new Error("controlled midway database failure");
                    return target.delete(table);
                  };
                const value = target[property];
                return typeof value === "function" ? value.bind(target) : value;
              },
            }),
          ),
        ),
    };
    await assert.rejects(
      learningData(failingDb, subject, true),
      /controlled midway/,
    );
    assert.equal(
      (
        await db
          .select()
          .from(s.tutorLearningPlans)
          .where(eq(s.tutorLearningPlans.sessionId, session.id))
      ).length,
      1,
    );
    assert.equal(
      (
        await db
          .select()
          .from(s.tutorOutcomeRecords)
          .where(eq(s.tutorOutcomeRecords.sessionId, session.id))
      ).length,
      1,
    );
    const erased = await learningData(db, subject, true);
    assert.equal(erased.counts.tutor_outcome_records, 1);
    assert.equal(erased.counts.tutor_sessions, 1);
    assert.equal(erased.counts.scratch_pad_object_deletion_queued, 5);
    assert.equal(erased.counts.scratch_pad_sessions, 1);
    assert.equal(erased.counts.scratch_pad_review_events, 1);
    for (const table of [
      s.scratchPadRecognitionResults,
      s.scratchPadActivityLinks,
      s.scratchPadFeedback,
      s.scratchPadExports,
      s.scratchPadArtifacts,
      s.scratchPadStrokes,
      s.scratchPadPages,
      s.scratchPadReviewEvents,
    ]) {
      assert.equal(
        (await db.select().from(table).where(eq((table as any).sessionId, scratchId))).length,
        0,
      );
    }
    assert.equal(
      (await db.select().from(s.scratchPadSessions).where(eq(s.scratchPadSessions.id, scratchId))).length,
      0,
    );
    for (const storageKey of scratchObjectKeys) {
      const [queued] = await db
        .select()
        .from(s.tutorKPhotoObjectDeletions)
        .where(eq(s.tutorKPhotoObjectDeletions.storageKey, storageKey));
      assert.equal(queued?.reason, "erasure");
    }
    assert.equal(
      (
        await db
          .select()
          .from(s.tutorSessions)
          .where(eq(s.tutorSessions.id, session.id))
      ).length,
      0,
    );
    assert.equal(
      (await learningData(db, subject, true)).counts.tutor_sessions,
      0,
    );
    await (db as any).$client?.end?.();
  },
);
