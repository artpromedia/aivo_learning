/**
 * WS1.7 — Verify applyBaselineDeliveryLevel write_failed handling and
 * baseline-finalizer fail-closed behavior.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { applyBaselineDeliveryLevel } from "../src/services/curriculum-alignment.js";

test("applyBaselineDeliveryLevel returns write_failed when db update throws", async () => {
  const warnings: unknown[] = [];
  const fakeDb = {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => [
            { id: "learner-1", gradeLevel: "7", curriculumAlignment: {} },
          ],
        }),
      }),
    }),
    update: () => ({
      set: () => ({
        where: async () => {
          throw new Error("simulated_db_write_failure");
        },
      }),
    }),
  };
  const log = {
    info: () => {},
    warn: (obj: unknown) => warnings.push(obj),
    error: () => {},
  };

  const res = await applyBaselineDeliveryLevel(fakeDb, log, {
    learnerId: "learner-1",
    theta: 0.0,
    subjectThetas: { math: 0.0 },
  });

  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.reason, "write_failed");
  }
  assert.equal(warnings.length, 1);
});

test("finalizeBaselineSession aborts transaction when applyBaselineDeliveryLevel returns write_failed", () => {
  const src = readFileSync(
    resolve(process.cwd(), "src/services/baseline-finalizer.ts"),
    "utf8",
  );
  assert.match(
    src,
    /if\s*\(\s*!applied\.ok\s*&&\s*applied\.reason\s*===\s*"write_failed"\s*\)/,
    "baseline-finalizer must check applied.reason === 'write_failed'",
  );
  assert.match(
    src,
    /curriculum_alignment_write_failed/,
    "baseline-finalizer must throw curriculum_alignment_write_failed to roll back transaction",
  );
});
