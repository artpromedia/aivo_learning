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
    await db.insert(s.scratchPadSessions).values({
      id: scratchId,
      tenantId: tenant.id,
      learnerId: user.id,
      mode: "draw",
      template: "blank",
    });
    await db.insert(s.scratchPadArtifacts).values({
      id: randomUUID(),
      sessionId: scratchId,
      tenantId: tenant.id,
      storageKey: `scratch-pad/${tenant.id}/${user.id}/${scratchId}/synthetic.json`,
    });
    await assert.rejects(
      learningData(db, subject, true),
      /owner_review_required:scratch_pad_sessions/,
    );
    assert.equal(
      (
        await db
          .select()
          .from(s.scratchPadArtifacts)
          .where(eq(s.scratchPadArtifacts.sessionId, scratchId))
      ).length,
      1,
    );
    // No external object was created; remove only the synthetic blocker fixture.
    await db
      .delete(s.scratchPadArtifacts)
      .where(eq(s.scratchPadArtifacts.sessionId, scratchId));
    await db
      .delete(s.scratchPadSessions)
      .where(eq(s.scratchPadSessions.id, scratchId));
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
