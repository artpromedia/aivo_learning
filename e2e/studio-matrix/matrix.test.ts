import test from "node:test";
import assert from "node:assert/strict";
import { cellKey, getAssignment, levels, matrixCells, type Assignment } from "./cells.ts";
import { nativeFlow } from "./native.ts";

test("rotating pairs cover all 70 cells, with a Spanish assignment for every tutor every run", () => {
  const full = matrixCells("full", 0);
  assert.equal(new Set(full.map(cellKey)).size, 70);
  const seen = new Set<string>();
  for (let rotation = 0; rotation < 3; rotation++) {
    const sample = matrixCells("sample", rotation);
    assert.equal(sample.length, 28);
    for (const tutor of new Set(full.map(c => c.tutor))) {
      const cells = sample.filter(c => c.tutor === tutor);
      assert.equal(new Set(cells.map(c => c.level)).size, 2);
      assert.deepEqual(cells.map(c => c.locale).sort(), ["en", "es"]);
    }
    for (const cell of sample) seen.add(cellKey(cell));
  }
  assert.deepEqual(seen, new Set(full.map(cellKey)));
  assert.deepEqual(new Set(full.map(c => c.level)), new Set(levels));
  assert.throws(() => matrixCells("sample", -1));
  assert.throws(() => getAssignment({}, "missing"));
});

const stage: Assignment = {
  learnerId: "synthetic-learner", pin: "1234", assignmentId: "fixture-assignment", taskId: "today-task",
  taskTitle: "Make a pattern", skillCode: "pattern", subject: "math", steps: {
    work: { toolId: "pattern-board", actions: [{ symbol: "red" }], check: { role: "button", name: "Check" } },
  },
};
const native = { learnerName: "Fixture", labels: { "studio-next-step-button": "Finish" },
  completionText: "Lesson complete", checkedFeedback: { work: "You made a repeating pattern." }, stepOrder: ["work"] };

test("native high-support cases operate the actual switch and require visible work feedback", () => {
  const cell = { tutor: "nova", level: "NON_VERBAL", locale: "en" } as const;
  const steps = nativeFlow(cell, stage, native);
  assert.equal(steps.filter(s => typeof s === "object" && (s.tapOn as { id?: string })?.id === "switch-scan-select").length, 3);
  assert.ok(JSON.stringify(steps).includes("You made a repeating pattern"));
  assert.ok(!JSON.stringify(steps).includes(stage.pin));
  assert.throws(() => nativeFlow(cell, stage, { ...native, checkedFeedback: {} }), /feedback/);
  assert.throws(() => nativeFlow(cell, stage, { ...native, stepOrder: ["work", "work"] }), /Incomplete/);
  assert.throws(() => nativeFlow(cell, { ...stage, steps: { work: { ...stage.steps.work, actions: [] } } }, native), /AAC/);
});
