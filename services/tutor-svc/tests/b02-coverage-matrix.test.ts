/**
 * B02 (BR02): the coverage matrix is computed from the planner's own
 * resolver and never drops an unsupported cell.
 *
 * Pins:
 *   - every intended tutor × declared subject × K-12 band is a row;
 *   - a starter-only band is NOT reported as covered;
 *   - a declared band with no resolvable candidate reads `unresolvable`
 *     (the audit's silent gap, now a visible row);
 *   - subjects are checked separately — a multi-subject tutor gets one
 *     cell per subject per band, so one subject's packs cannot borrow
 *     another's counts;
 *   - a seeds-only run is labelled `includesCmsCatalog: false`.
 *
 * No database: this exercises the seeds-only path deterministically.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { listTutorDefinitions } from "../src/modes/registry.js";
import { COVERAGE_BANDS, computeTutorCoverageMatrix } from "../src/lib/coverageMatrix.js";

describe("B02: tutor coverage matrix", () => {
  it("includes every intended cell with honest statuses", async () => {
    const matrix = await computeTutorCoverageMatrix(null);
    assert.equal(matrix.includesCmsCatalog, false);

    const expectedCells = listTutorDefinitions().reduce(
      (sum, [, def]) => sum + def.subjects.length * COVERAGE_BANDS.length,
      0,
    );
    assert.equal(matrix.cells.length, expectedCells, "no cell is dropped");
    assert.equal(matrix.summary.total, expectedCells);

    // Nova math K resolves exactly (the reviewed seeded K pack exists).
    const novaK = matrix.cells.find(
      (c) => c.tutorKey === "nova" && c.subject === "math" && c.gradeBand === "K",
    );
    assert.equal(novaK?.resolution, "covered_exact", JSON.stringify(novaK));
    assert.ok(novaK!.candidateSources.some((s) => s.startsWith("default:")));

    // Honesty: the summary is a partition of the cells and the matrix never
    // relabels a fallback as exact. (An earlier pin required starter_only +
    // unresolvable > 0; the K12-4/K12-5 packs have since given every
    // declared band a reviewed default, so that pin would now assert a gap
    // that honestly no longer exists. Band-group fallback, however, is
    // still real and must stay visible as its own status.)
    assert.equal(
      matrix.summary.covered_exact + matrix.summary.covered_band_group + matrix.summary.starter_only + matrix.summary.unresolvable,
      matrix.summary.total,
      `summary must partition the cells: ${JSON.stringify(matrix.summary)}`,
    );
    assert.ok(matrix.summary.covered_band_group > 0, `band-group fallback is still a real status: ${JSON.stringify(matrix.summary)}`);
    for (const cell of matrix.cells) {
      if (cell.resolution === "covered_exact") {
        assert.ok(cell.candidateSources.some((s) => s.startsWith("default:") || s.startsWith("cms:")), `${cell.tutorKey}/${cell.subject}/${cell.gradeBand} exact without a reviewed default`);
      }
    }

    // A starter-only cell never claims coverage and names only the starter.
    const starterCell = matrix.cells.find((c) => c.resolution === "starter_only");
    if (starterCell) {
      assert.deepEqual(starterCell.candidateSources, ["starter"]);
    }

    // Subjects are separate cells: any multi-subject tutor contributes one
    // row per subject per band.
    const multi = listTutorDefinitions().find(([, def]) => def.subjects.length > 1);
    if (multi) {
      const [tutorKey, def] = multi;
      for (const subject of def.subjects) {
        const rows = matrix.cells.filter((c) => c.tutorKey === tutorKey && c.subject === subject);
        assert.equal(rows.length, COVERAGE_BANDS.length, `${tutorKey}/${subject}`);
      }
    }
  });
});
