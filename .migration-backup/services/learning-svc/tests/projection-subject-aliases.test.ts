/**
 * CC-08 (review-2 P1): the fold command, the observation batch and the
 * reconciliation must agree on subject keys.
 *
 * learning-svc keys the brain PROJECTION by the family vocabulary
 * (familySubjectKey → `ela`) and the observation batch / mastery-svc rows
 * by the CANONICAL vocabulary (@aivo/scoring canonicalSubjectKey →
 * `reading`). `projectionSubjectKeys` yields both for a session subject,
 * the fold carries both, and the reconciliation's static alias table
 * (PROJECTION_SUBJECT_ALIASES in scripts/reconcile-mastery-authority.mjs)
 * must be EXACTLY the pairs the brand tutor domains produce — pinned in
 * both directions so neither side can drift.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { BRAND_SUBJECT_DOMAINS, projectionSubjectKeys } from "../src/services/completion-rollup.js";

type ReconcileModule = {
  PROJECTION_SUBJECT_ALIASES: Record<string, readonly string[]>;
  projectionKeysFor: (canonicalKey: string, pairs?: Array<{ projectionKey: string; canonicalKey: string }>) => string[];
};
async function loadReconcile(): Promise<ReconcileModule> {
  const url = new URL("../../../scripts/reconcile-mastery-authority.mjs", import.meta.url);
  return (await import(url.href)) as ReconcileModule;
}

test("the two key spaces really differ for ELA / SEL / history (the review's silent no-op vector)", () => {
  assert.deepEqual(projectionSubjectKeys("English Language Arts"), { projectionKey: "ela", canonicalKey: "reading" });
  assert.deepEqual(projectionSubjectKeys("Social-Emotional Learning"), { projectionKey: "sel", canonicalKey: "social" });
  assert.deepEqual(projectionSubjectKeys("History & Social Studies"), { projectionKey: "history", canonicalKey: "social-studies" });
  assert.deepEqual(projectionSubjectKeys("Mathematics"), { projectionKey: "math", canonicalKey: "math" });
  // Unknown subject: canonical slug vs family slug; never empty.
  assert.deepEqual(projectionSubjectKeys("Some Future Subject"), { projectionKey: "some_future_subject", canonicalKey: "some-future-subject" });
});

test("the reconciliation alias table is exactly the brand-domain pairs (bidirectional pin)", async () => {
  const { PROJECTION_SUBJECT_ALIASES, projectionKeysFor } = await loadReconcile();
  const expected: Record<string, Set<string>> = {};
  for (const domain of BRAND_SUBJECT_DOMAINS) {
    const { projectionKey, canonicalKey } = projectionSubjectKeys(domain);
    (expected[canonicalKey] ??= new Set()).add(projectionKey);
    assert.ok(projectionKeysFor(canonicalKey).includes(projectionKey), `${domain}: ${canonicalKey} → ${projectionKey}`);
    assert.ok(projectionKeysFor(canonicalKey).includes(canonicalKey), "the canonical key itself is always compared");
  }
  const table = Object.fromEntries(
    Object.entries(PROJECTION_SUBJECT_ALIASES).map(([k, v]) => [k, [...v].sort()]),
  );
  const derived = Object.fromEntries(
    Object.entries(expected).map(([k, v]) => [k, [...v].sort()]),
  );
  assert.deepEqual(table, derived, "PROJECTION_SUBJECT_ALIASES drifted from familySubjectKey/canonicalSubjectKey");
  // Ledger pairs extend the table at run time (a subject outside the brand list).
  assert.deepEqual(
    projectionKeysFor("some-future-subject", [{ projectionKey: "some_future_subject", canonicalKey: "some-future-subject" }]),
    ["some-future-subject", "some_future_subject"],
  );
});
