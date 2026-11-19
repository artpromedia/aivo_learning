import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { readBacklog, reconcileBacklog } from "../grade-learner-coverage.mjs";

const artifact = new URL("../../../docs/curriculum/k12-7/grade-learner-coverage.generated.json", import.meta.url);

test("reconciles CSV identity additions, removals and grade/subject changes", () => {
  const csv = '\uFEFFobjective_id,anchor_grade,subject_code,notes\r\nold,Pre-K,art,"comma, and ""quotes"""\r\nmove,1,math,none';
  const baseline = readBacklog(csv);
  assert.equal(baseline[0].grade, "PreK");
  assert.deepEqual(reconcileBacklog(baseline, [{ id: "move", grade: "2", subject: "math" }, { id: "new", grade: "K", subject: "math" }]), {
    baselineObjectives: 2, addedIds: ["new"], missingIds: ["old"], changedIds: ["move"],
  });
  assert.throws(() => reconcileBacklog(baseline, [...baseline, baseline[0]]), /duplicate key/);
});

test("generated platform, course and objective denominators remain separate", () => {
  const { platformRows, objectives, adultObjectivesCountedSeparately, backlogReconciliation } =
    JSON.parse(readFileSync(artifact, "utf8"));
  assert.equal(platformRows.length, 672);
  assert.equal(new Set(platformRows.map((row) => row.id)).size, 672);
  assert.equal(new Set(platformRows.map((row) => row.grade)).size, 14);
  assert.equal(new Set(platformRows.map((row) => row.subject)).size, 16);
  assert.equal(new Set(objectives.map((row) => row.id)).size, objectives.length);
  assert.equal(adultObjectivesCountedSeparately, 24);
  assert.equal(backlogReconciliation.baselineObjectives, 4428);
  assert.ok(platformRows.some((row) => row.courses.includes("Calculus") && row.courses.includes("AP Statistics")));
  assert.ok(objectives.some((row) => row.cellIds.length > 1 && row.gradesSequenced.length > 0));
  assert.ok(platformRows.every((row) => row.status !== "passed" || row.evidenceLink));
  assert.ok(objectives.every((row) => row.status !== "passed" || Object.values(row.journeyEvidenceByPlatform).some(Boolean)));
  assert.ok(objectives.some((row) => row.status === "held"));
  assert.ok(platformRows.every((row) => row.subject !== "physical-education" || row.tutor === "vigor"));
});

test("studio pairs retain exact template, objective and grade links without multiplying coverage rows", () => {
  const { studios, objectives, platformRows } = JSON.parse(readFileSync(artifact, "utf8"));
  const checklist = JSON.parse(readFileSync(new URL("../../../docs/teaching-studios/studio-kind-checklist.json", import.meta.url)));
  const objectiveById = new Map(objectives.map((row) => [row.id, row]));
  const gradeByCell = new Map(platformRows.map((row) => [row.cellId, row.grade]));
  assert.deepEqual(studios.map(({ id }) => id), checklist.rows.map(({ tutor, model_kind }) => `${tutor}:${model_kind}`).sort());
  assert.equal(new Set(studios.map(({ kind }) => kind)).size, 167);
  let linked = 0;
  for (const studio of studios) {
    assert.equal(studio.status, "untested");
    assert.ok(Object.values(studio.journeyEvidenceByPlatform).every((link) => link === null));
    for (const source of studio.sources) {
      if (source.role === "practice") assert.equal(source.contentId, `${studio.tutor}.studio-practice.${studio.kind}.v${source.version}`);
      if (!source.skillId) assert.deepEqual(source.matches, []);
      for (const match of source.matches) {
        linked++;
        const objective = objectiveById.get(match.objectiveId);
        assert.equal(objective.tutor, studio.tutor);
        assert.equal(objective.subject, match.subject);
        assert.deepEqual(match.cellIds, objective.cellIds.filter((cellId) => source.eligibleGrades.includes(gradeByCell.get(cellId))));
      }
    }
  }
  assert.ok(linked > 0);
  const colorLab = studios.find(({ id }) => id === "muse:color_lab").sources.find(({ role }) => role === "practice");
  assert.deepEqual(colorLab.eligibleGrades, ["K"]);
  assert.ok(colorLab.matches.some(({ objectiveId, cellIds }) =>
    objectiveId === "u.art.aivo.color.k.mix-two-primaries" && cellIds.includes("art:K")));
});
