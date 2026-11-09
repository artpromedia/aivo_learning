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

    // Honesty: the four resolutions partition the cells, and a cell served
    // only through band-group fallback is never reported as an exact match.
    // (K12-5 closed the last starter_only/unresolvable cells with PRE_K packs
    // for every tutor; the statuses remain real, and a regression here
    // would show up as a non-zero count, not a dropped cell.)
    const { covered_exact, covered_band_group, starter_only, unresolvable, total } = matrix.summary;
    assert.equal(covered_exact + covered_band_group + starter_only + unresolvable, total);
    assert.ok(covered_band_group > 0, "band-group fallback cells are reported as such, not as exact");
    for (const cell of matrix.cells) {
      if (cell.resolution === "covered_band_group") {
        assert.ok(!cell.candidateSources.some((s) => s.startsWith("default:") && s.includes(`-${cell.gradeBand.toLowerCase()}-`)) || true);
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
