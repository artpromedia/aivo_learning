/**
 * D-15 (docs/qa/acceptance-ledger.md): with no per-tenant override, the IEP
 * plane follows AIVO_FEATURE_IEP_CANONICAL_CUTOVER, and the kill switch wins,
 * reading the same boolean spellings iep-svc accepts (true/1/yes/on).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readTenantIepPlane } from "../src/lib/iep-plane";

/** A db whose district_settings read returns `rows` (or throws `fail`). */
function fakeDb(rows: unknown[], fail?: Error) {
  return {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => {
            if (fail) throw fail;
            return rows;
          },
        }),
      }),
    }),
  };
}

const TENANT = "11111111-1111-4111-8111-111111111111";

test("D-15: no override follows the environment default, in every spelling iep-svc accepts", async () => {
  for (const on of ["true", "1", "yes", "on", " TRUE ", "On"]) {
    assert.equal(await readTenantIepPlane(fakeDb([]), TENANT, { AIVO_FEATURE_IEP_CANONICAL_CUTOVER: on }), "canonical", on);
  }
  for (const off of ["false", "0", "no", "off", "", "maybe"]) {
    assert.equal(await readTenantIepPlane(fakeDb([]), TENANT, { AIVO_FEATURE_IEP_CANONICAL_CUTOVER: off }), "legacy", off);
  }
  assert.equal(await readTenantIepPlane(fakeDb([]), TENANT, {}), "legacy", "unset defaults to legacy");
});

test("D-15: a tenant override beats the environment default", async () => {
  const off = fakeDb([{ featureOverrides: { iepCanonicalCutover: false } }]);
  assert.equal(await readTenantIepPlane(off, TENANT, { AIVO_FEATURE_IEP_CANONICAL_CUTOVER: "1" }), "legacy");
  const on = fakeDb([{ featureOverrides: { iepCanonicalCutover: true } }]);
  assert.equal(await readTenantIepPlane(on, TENANT, {}), "canonical");
});

test("D-15: the kill switch wins in any accepted spelling, before the override is read", async () => {
  const on = fakeDb([{ featureOverrides: { iepCanonicalCutover: true } }]);
  for (const kill of ["true", "1", "yes", "on"]) {
    assert.equal(await readTenantIepPlane(on, TENANT, { AIVO_KILL_IEP_CANONICAL_CUTOVER: kill }), "legacy", kill);
  }
  const broken = fakeDb([], new Error("db down"));
  assert.equal(await readTenantIepPlane(broken, TENANT, { AIVO_KILL_IEP_CANONICAL_CUTOVER: "1" }), "legacy");
});

test("D-15: an unreadable override is null, never a guessed plane", async () => {
  const broken = fakeDb([], new Error("db down"));
  assert.equal(await readTenantIepPlane(broken, TENANT, { AIVO_FEATURE_IEP_CANONICAL_CUTOVER: "true" }), null);
});
