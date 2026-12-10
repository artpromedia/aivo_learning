import assert from "node:assert/strict";
import { test } from "node:test";
import type { Step, StudioTaskV1 } from "@aivo/lesson-shell";
import { representationSteps } from "../src/services/representation-step.js";

const task: StudioTaskV1 = {
  contract: "aivo.studio-task.v1", taskId: "mark.s1.a3fe09bc", version: 1,
  gradeLabel: "Grade 2", subject: "Reading", title: "Read the signs", goal: "Find the exit.",
  stimulus: ["Exit", "Tickets", "Bus"], action: "mark", prompt: "Mark the exit.",
  options: [{ id: "option:0", label: "Exit" }], feedbackCue: "Find the sign.", evidence: "review",
};
const presentation = { prompt: "Which sign shows the way out?", visual: null, narration: { text: "Find a way out." } };

for (const v2 of [false, true]) {
  for (const reducedChoices of [true, false, undefined]) {
    test(`representation keeps session choice settings with V2=${v2}, reducedChoices=${reducedChoices}`, () => {
      const original = {
        id: "s1", kind: "mcq", prompt: task.prompt, studioTask: task, reduced: [0, 2],
        choices: [{ t: "Exit", correct: true }, { t: "Tickets" }, { t: "Bus" }],
        hints: ["private"], masteryDelta: 1,
        scene: {
          skill: "Read the signs", answer: { kind: "choice", options: ["Exit", "Tickets", "Bus"], correct: 0, reduced: [0, 2] },
        },
      } as unknown as Step;
      const profile = reducedChoices === undefined ? undefined : { reducedChoices };
      const { serverStep, replacementStep: wire } = representationSteps(original, presentation, profile, v2);
      assert.equal(wire.prompt, presentation.prompt);
      assert.equal(wire.readAloud, presentation.narration.text);
      assert.equal(wire.studioTask?.contract, v2 ? "aivo.studio-task.v2" : "aivo.studio-task.v1");
      if (v2) assert.doesNotMatch(JSON.stringify(wire), /gradeLabel|Grade 2/);
      else assert.deepEqual(wire.studioTask, task);
      assert.deepEqual(wire.reduced, reducedChoices ? [0, 2] : undefined);
      assert.equal(wire.scene?.answer.kind, "choice");
      assert.deepEqual(wire.scene.answer.reduced, reducedChoices ? [0, 2] : undefined);
      assert.doesNotMatch(JSON.stringify(wire), /correct|private|masteryDelta/);
      assert.equal(serverStep.choices?.[0]?.correct, true);
      assert.deepEqual(serverStep.reduced, [0, 2]);
      assert.equal(serverStep.studioTask?.gradeLabel, "Grade 2");
      assert.equal(original.prompt, task.prompt);
    });
  }
}
