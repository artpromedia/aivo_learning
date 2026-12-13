/**
 * CC-4 step 6: the scorable-lesson coverage matrix
 * (scripts/scorable-lesson-coverage.ts) is computed from the real serving
 * modules and agrees with the serve's own selector.
 *
 *   - 14 tutors x 13 grades, every cell classified;
 *   - every authored cell names a template that is scorable (a graded step,
 *     graph evidence, not studio practice);
 *   - every hosted-only cell is one where the authored band pick
 *     (`selectLesson`, the function /prepare calls) serves nothing, so only
 *     generation can serve it;
 *   - SUB-01 still holds for Sage (Reading & Writing): grades 6 to 12 have no
 *     authored scorable lesson and are covered only by the hosted window;
 *   - the committed CSV under docs/e2e-closure matches the computation.
 *
 * Pure: no DB, no app boot.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getTemplateById, getTutorShell, selectLesson } from "@aivo/lesson-shell";
import type { TutorKey } from "@aivo/billing-entitlements";
import {
  CSV_PATH,
  GRADES,
  afterHostedWindow,
  computeScorableLessonCoverage,
  isScorableTemplate,
  readProductionServingConfig,
  renderCsv,
} from "../scripts/scorable-lesson-coverage.js";

const config = readProductionServingConfig();
const cells = computeScorableLessonCoverage({ studioPracticeLessons: config.studioPracticeLessons });

test("the matrix reads the production serving configuration it describes", () => {
  assert.equal(config.productionLessonMode, "llm_test_bridge", "production generates only through the test bridge");
  assert.equal(config.hostedWindowUntil, "2026-12-27");
  assert.equal(config.studioPracticeLessons, true);
  assert.equal(config.scoredLessons, false, "scored-lesson/v1 is off in the production base");
});

test("every tutor and grade K to 12 is classified", () => {
  assert.equal(cells.length, 14 * GRADES.length);
  for (const c of cells) assert.ok(c.state, `${c.tutor}/${c.grade}`);
});

test("every authored cell names a scorable template", () => {
  for (const c of cells.filter((x) => x.state === "authored_aligned" || x.state === "authored_unaligned")) {
    assert.ok(c.templateId, `${c.tutor}/${c.grade} names its template`);
    const t = getTemplateById(c.templateId!);
    assert.ok(t, `${c.templateId} resolves`);
    assert.ok(isScorableTemplate(t!), `${c.templateId} has a graded step and writes graph evidence`);
  }
});

test("a hosted-only cell is one the authored band pick cannot serve", () => {
  const hosted = cells.filter((c) => c.state === "generated_hosted");
  assert.ok(hosted.length > 0);
  for (const c of hosted) {
    const shell = getTutorShell(c.tutor)!;
    const picked = selectLesson({
      tutorSlug: c.tutor as TutorKey,
      adaptation: {
        subject: shell.subject,
        difficultyBand: "on_grade",
        masteryBySkill: {},
      } as never,
      mode: "lesson",
      gradeContext: { targetGrade: c.grade, deliveryLevel: c.grade },
    });
    assert.equal(picked, null, `${c.tutor}/${c.grade}: no authored lesson in the grade range`);
    assert.equal(c.bridgeInventory, "generated_eligible", `${c.tutor}/${c.grade}: generation would serve it`);
    assert.notEqual(afterHostedWindow(c), "generated_hosted");
  }
});

test("SUB-01: Sage grades 6 to 12 have no authored scorable lesson; only the hosted window covers them", () => {
  for (const grade of ["6", "7", "8", "9", "10", "11", "12"]) {
    const c = cells.find((x) => x.tutor === "sage" && x.grade === grade)!;
    assert.equal(c.state, "generated_hosted", `sage/${grade}`);
    assert.equal(afterHostedWindow(c), "none", `sage/${grade} after the window`);
  }
});

test("the committed CSV matches the computation", () => {
  assert.equal(readFileSync(CSV_PATH, "utf8"), renderCsv(cells), "run `pnpm exec tsx scripts/scorable-lesson-coverage.ts --write`");
});
