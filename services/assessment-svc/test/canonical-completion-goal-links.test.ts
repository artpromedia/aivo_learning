/**
 * `announceCanonicalCompletion` (assessment.canonical_completed publisher —
 * IMPLEMENTATION_REPORT.md follow-up #5): explicit goal/skill-graph
 * `goalLinks` pass through UNCHANGED into the durable outbox payload when a
 * caller supplies them, and are entirely ABSENT (never a present-but-empty
 * key) when it doesn't — matching iep-svc's "absent = unlinked evidence"
 * consumer contract.
 *
 * Uses a minimal fake db that records every `insert(...).values(v)` call (the
 * two `enqueueAdaptiveEvent` calls this function makes) and makes any
 * `select(...)` chain reject — `recomputeReadiness`'s DB reads are exercised
 * elsewhere (full readiness-gate DB-backed suite); this test targets ONLY the
 * payload-shaping change and never depends on live Postgres.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { announceCanonicalCompletion } from "../src/services/baseline-readiness.js";

function fakeDb() {
  const rows: Array<Record<string, unknown>> = [];
  const insertChain = {
    values: (v: Record<string, unknown>) => {
      rows.push(v);
      return { onConflictDoNothing: () => ({ returning: async () => [{ id: `outbox-${rows.length}` }] }) };
    },
  };
  // Any select chain rejects — recomputeReadiness's reads are out of scope
  // for this unit test (it runs strictly AFTER the two enqueue calls under
  // test, so the rejection never masks what we're asserting on).
  const selectChain: Record<string, unknown> = {};
  const reject = () => Promise.reject(new Error("fake_db_select_unsupported"));
  for (const method of ["from", "where", "limit", "orderBy", "groupBy", "leftJoin"]) {
    selectChain[method] = () => selectChain;
  }
  (selectChain as { then?: unknown }).then = (_res: unknown, rej: (e: unknown) => void) =>
    reject().catch(rej);
  return {
    rows,
    db: {
      insert: () => insertChain,
      select: () => selectChain,
      update: () => selectChain,
      transaction: async (fn: (tx: unknown) => unknown) =>
        fn({ insert: () => insertChain, select: () => selectChain }),
    },
  };
}

const baseInput = {
  learner: { id: "lrn-1", tenantId: "tnt-1" },
  canonicalSourceType: "teacher_assessments" as const,
  canonicalSourceId: "ta-1",
  respondentUserId: "u-1",
  respondentRole: "teacher" as const,
  instrumentVersion: "v1",
  requirementGrade: true,
  // Pre-resolved so the function skips its own relationship-id SELECT (which
  // this unit test's fake db does not model) and goes straight to the two
  // enqueue calls under test.
  relationshipId: "rel-1",
};

test("announceCanonicalCompletion omits goalLinks entirely when the caller has none", async () => {
  const { db, rows } = fakeDb();
  await announceCanonicalCompletion(db as never, baseInput).catch(() => undefined);

  assert.equal(rows.length, 3); // brain-svc + comms-svc + iep-svc audiences
  for (const row of rows) {
    const payload = row.payload as Record<string, unknown>;
    assert.equal(Object.prototype.hasOwnProperty.call(payload, "goalLinks"), false);
    assert.equal(payload.requirementGrade, true);
    assert.equal(payload.canonicalSourceType, "teacher_assessments");
  }
});

test("announceCanonicalCompletion forwards explicit goalLinks unchanged to every audience", async () => {
  const { db, rows } = fakeDb();
  const goalLinks = {
    goalId: "goal-1",
    skillRefs: [{ skillGraphId: "ela-graph-2026", skillId: "reading.comprehension.inference" }],
  };
  await announceCanonicalCompletion(db as never, { ...baseInput, goalLinks }).catch(() => undefined);

  assert.equal(rows.length, 3);
  const audiences = rows.map((r) => r.audience);
  assert.deepEqual(new Set(audiences), new Set(["brain-svc", "comms-svc", "iep-svc"]));
  for (const row of rows) {
    const payload = row.payload as { goalLinks?: typeof goalLinks };
    assert.deepEqual(payload.goalLinks, goalLinks);
  }
});

test("goalId-only links (no skillRefs) also pass through", async () => {
  const { db, rows } = fakeDb();
  await announceCanonicalCompletion(db as never, {
    ...baseInput,
    goalLinks: { goalId: "goal-2" },
  }).catch(() => undefined);

  for (const row of rows) {
    const payload = row.payload as { goalLinks?: { goalId?: string; skillRefs?: unknown } };
    assert.equal(payload.goalLinks?.goalId, "goal-2");
    assert.equal(payload.goalLinks?.skillRefs, undefined);
  }
});
