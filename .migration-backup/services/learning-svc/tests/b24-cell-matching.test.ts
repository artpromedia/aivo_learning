/**
 * B24: coverage-cell matching for every learner.
 *
 * Before this, `servingCellFor` required an approved revision whose
 * `curriculumFramework` was literally us-ccss — a learner with no approved
 * revision, or on any other framework, could never match a coverage cell
 * (09-coverage-reality.md gap 6). Pinned here:
 *   - a learner WITH an approved us-ccss revision matches exactly as before;
 *   - a learner with NO revision on a US tenant falls to the tenant default
 *     framework and matches the nova math 3-5 cell;
 *   - a named-but-unknown framework resolves to the `unsupported` pool
 *     default (typed state) and NEVER inherits the tenant default or another
 *     curriculum's qualification;
 *   - `matrixCurriculumOf` is the one mapping table and covers every
 *     curriculum the committed matrix names.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { COVERAGE_MATRIX } from "@aivo/serving-coverage";
import {
  DEFAULT_TENANT_JURISDICTION,
  effectiveCurriculumFramework,
  matrixCurriculumOf,
  servingCellFor,
} from "../src/services/adaptive-teaching-prepare.js";

const NOVA_35 = {
  subject: "Mathematics",
  targetGrade: "4",
  servedLocale: "en-US",
};

test("approved us-ccss revision matches the nova 3-5 cell (unchanged behaviour)", () => {
  const cell = servingCellFor({ ...NOVA_35, curriculumFramework: "us-ccss" });
  assert.equal(cell.matched, true);
  assert.equal(cell.cellRef, "aivo-tutor/math/3-5/en/US/us-ccss");
  assert.equal(cell.cellState, "evaluated-limited");
  for (const alias of ["ccss", "common_core", "US-CCSS"]) {
    assert.equal(
      servingCellFor({ ...NOVA_35, curriculumFramework: alias }).cellRef,
      "aivo-tutor/math/3-5/en/US/us-ccss",
      `alias ${alias} must map through the same table`,
    );
  }
});

test("learner with NO approved revision on a US tenant matches the nova 3-5 cell", () => {
  const noRevision = servingCellFor({ ...NOVA_35, curriculumFramework: null });
  assert.equal(noRevision.matched, true, "no revision must fall to the tenant default framework");
  assert.equal(noRevision.cellRef, "aivo-tutor/math/3-5/en/US/us-ccss");
  assert.equal(noRevision.cellState, "evaluated-limited");

  const explicitTenant = servingCellFor({
    ...NOVA_35,
    curriculumFramework: undefined,
    tenantJurisdiction: "US",
  });
  assert.equal(explicitTenant.cellRef, "aivo-tutor/math/3-5/en/US/us-ccss");

  // The decision is still read verbatim — an enrolled-grade match on an
  // unsupported cell stays unsupported (math K-2 has no serving evidence).
  const k2 = servingCellFor({ ...NOVA_35, targetGrade: "1", curriculumFramework: null });
  assert.equal(k2.matched, true);
  assert.equal(k2.cellState, "unsupported");
  assert.equal(k2.cellRef, "aivo-tutor/math/K-2/en/US/us-ccss");
});

test("non-US tenant or unknown framework resolves to the typed `unsupported` state", () => {
  // A named framework the table cannot map: no cell, pool default, no crash.
  const unknownFramework = servingCellFor({ ...NOVA_35, curriculumFramework: "uk-national" });
  assert.equal(unknownFramework.matched, false);
  assert.equal(unknownFramework.cellState, "unsupported");
  assert.match(unknownFramework.reason, /unknown curriculum|no coverage cell/);

  // A non-US tenant with no revision: no default framework exists yet.
  const nonUs = servingCellFor({
    ...NOVA_35,
    curriculumFramework: null,
    tenantJurisdiction: "DE",
  });
  assert.equal(nonUs.matched, false);
  assert.equal(nonUs.cellState, "unsupported");

  // A named framework never inherits the tenant default silently.
  assert.equal(
    effectiveCurriculumFramework({ curriculumFramework: "ngss", tenantJurisdiction: "US" }),
    "ngss",
  );
  assert.deepEqual(matrixCurriculumOf("ngss"), { jurisdiction: null, curriculum: null });
});

test("matrixCurriculumOf covers every curriculum the committed matrix names", () => {
  const named = new Set(
    Object.values(COVERAGE_MATRIX.pools).flatMap((pool) =>
      pool.cells.map((cell) => `${cell.jurisdiction}:${cell.curriculum}`),
    ),
  );
  for (const key of named) {
    const [jurisdiction, curriculum] = key.split(":");
    const mapped = matrixCurriculumOf(curriculum);
    assert.deepEqual(
      mapped,
      { jurisdiction, curriculum },
      `matrix curriculum ${curriculum} must map through matrixCurriculumOf`,
    );
  }
  assert.equal(DEFAULT_TENANT_JURISDICTION, "US");
});
