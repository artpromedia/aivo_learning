/**
 * LJ WS6 subject matrix: for each of the 16 subjects and each band group
 * (K-2, 3-5, 6-8, 9-12) a synthetic learner opens the subject and reaches a
 * SCORED lesson or the honest "not ready yet" state. An unscored practice
 * lesson, a lesson with no scoring marker, an error dead end and a retry loop
 * all fail the cell.
 *
 * Coverage is data (learner-journeys/subject-matrix.ts):
 *   AIVO_LJ_MATRIX_MODE=sample (default) runs 16 cells, one band per subject,
 *   rotated by AIVO_LJ_MATRIX_ROTATION; four rotations cover the matrix.
 *   AIVO_LJ_MATRIX_MODE=full runs all 64 cells (nightly).
 *
 * GATED. Collected always; executed only when AIVO_LJ_ACCEPTANCE=1. Scored
 * lessons above grade 5 and the scoring marker are other lanes' work
 * (Antigravity: LJ-D7 authored floor and contract; Devin: scoring on Studio
 * assignments; Codex: data-lesson-scoring and the not-ready marker), so most
 * cells are EXPECTED to fail until they land.
 *
 * Fixtures: AIVO_LJ_SUBJECT_MATRIX_JSON or AIVO_LJ_SUBJECT_MATRIX_FILE, keyed
 * by `<subject>/<band>` (SubjectMatrixFixture). Synthetic staging learners
 * only; keep the PINs outside version control.
 *
 * Run: AIVO_LJ_ACCEPTANCE=1 AIVO_LJ_MATRIX_MODE=sample AIVO_LJ_MATRIX_ROTATION=0 \
 *   npx playwright test --config playwright.learner-journeys.config.ts --grep @lj-subjects
 */
import { expect, test } from "@playwright/test";
import { classifyLanding, landingProblem } from "../../learner-journeys/servable";
import { entryPath, getSubjectFixture, readSubjectMatrixFixtures, subjectCellKey, subjectMatrixCells } from "../../learner-journeys/subject-matrix";
import { signInLearner } from "../../learner-journeys/today";

const ENABLED = process.env.AIVO_LJ_ACCEPTANCE === "1";
const cells = subjectMatrixCells(process.env.AIVO_LJ_MATRIX_MODE ?? "sample", Number(process.env.AIVO_LJ_MATRIX_ROTATION ?? 0));

test.describe("Every subject at every band reaches a scored lesson or not-ready @lj-subjects", () => {
  test.skip(!ENABLED, "LJ acceptance is gated: set AIVO_LJ_ACCEPTANCE=1 against synthetic staging learners");

  test.beforeEach(({ baseURL }) => {
    const url = new URL(baseURL ?? "about:blank");
    const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
    if (!local && url.origin !== "https://staging.aivolearning.com") {
      throw new Error("Set E2E_BASE_URL to the synthetic AIVO staging deployment or loopback.");
    }
  });

  for (const cell of cells) {
    test(`${subjectCellKey(cell)} (${cell.tutor})`, async ({ page }, info) => {
      const fixture = getSubjectFixture(readSubjectMatrixFixtures(), cell);
      await signInLearner(page, fixture.learnerId, fixture.pin);
      const path = entryPath(cell, fixture);
      if (path) {
        await page.goto(path);
      } else if (fixture.entry && "todayTaskId" in fixture.entry) {
        const tile = page.getByTestId(`today-start-${fixture.entry.todayTaskId}`);
        await expect(tile, "the subject's Today task").toBeVisible({ timeout: 30_000 });
        await tile.click();
      }
      const outcome = await classifyLanding(page);
      await info.attach("landing", {
        body: JSON.stringify({ cell: subjectCellKey(cell), grade: fixture.grade, outcome, path: new URL(page.url()).pathname }),
        contentType: "application/json",
      });
      expect(landingProblem(outcome, true), `${subjectCellKey(cell)} landed on ${outcome}`).toBeNull();
    });
  }
});
