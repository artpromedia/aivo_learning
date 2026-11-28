/**
 * D-15 (docs/qa/acceptance-ledger.md): lesson generation picks the IEP plane
 * the same way tutor-svc and iep-svc do. With no per-tenant override it
 * follows AIVO_FEATURE_IEP_CANONICAL_CUTOVER, and the kill switch wins, in
 * every boolean spelling iep-svc accepts (true/1/yes/on). Exercised through
 * loadGovernedIepLinks with its default plane reader.
 */
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { loadGovernedIepLinks } from "../src/services/generation-learner-context";

const ENV_KEYS = ["AIVO_FEATURE_IEP_CANONICAL_CUTOVER", "AIVO_KILL_IEP_CANONICAL_CUTOVER"] as const;
const saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
afterEach(() => {
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

function fakeDb(rows: unknown[]) {
  return { select: () => ({ from: () => ({ where: () => ({ limit: async () => rows }) }) }) };
}

const ARGS = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  learnerId: "22222222-2222-4222-8222-222222222222",
  lookup: { status: "approved" } as any,
};

/** Which store the default plane reader sent the read to. */
async function planeUsed(rows: unknown[], env: Partial<Record<(typeof ENV_KEYS)[number], string>>): Promise<string> {
  for (const k of ENV_KEYS) delete process.env[k];
  Object.assign(process.env, env);
  let used = "none";
  await loadGovernedIepLinks(fakeDb(rows), ARGS, {
    readCanonical: async () => {
      used = "canonical";
      return { source: null, goals: [] } as any;
    },
    readLegacyDomains: async () => {
      used = "legacy";
      return [];
    },
  });
  return used;
}

test("D-15: no override follows the environment default in every spelling iep-svc accepts", async () => {
  for (const on of ["true", "1", "yes", "on", " TRUE "]) {
    assert.equal(await planeUsed([], { AIVO_FEATURE_IEP_CANONICAL_CUTOVER: on }), "canonical", on);
  }
  for (const off of ["false", "0", "no", "off"]) {
    assert.equal(await planeUsed([], { AIVO_FEATURE_IEP_CANONICAL_CUTOVER: off }), "legacy", off);
  }
  assert.equal(await planeUsed([], {}), "legacy", "unset defaults to legacy");
});

test("D-15: a tenant override beats the environment default", async () => {
  assert.equal(
    await planeUsed([{ featureOverrides: { iepCanonicalCutover: false } }], { AIVO_FEATURE_IEP_CANONICAL_CUTOVER: "yes" }),
    "legacy",
  );
});

test("D-15: the kill switch wins in any accepted spelling", async () => {
  for (const kill of ["true", "1", "yes", "on"]) {
    assert.equal(
      await planeUsed([{ featureOverrides: { iepCanonicalCutover: true } }], { AIVO_KILL_IEP_CANONICAL_CUTOVER: kill }),
      "legacy",
      kill,
    );
  }
});
