import { describe, expect, it } from "vitest";
import { learnerProjectors, projectLessonForClient } from "../src/answer-key.js";
import { learnerStudioTask, type StudioTaskV1 } from "../src/generated-activity-contract.js";
import type { Lesson, Step } from "../src/types.js";

const task: StudioTaskV1 = {
  contract: "aivo.studio-task.v1", taskId: "mark.s1.a3fe09bc", version: 1,
  gradeLabel: "Grade 2", subject: "Reading", title: "Read the signs",
  goal: "Find the exit.", stimulus: ["Exit", "Tickets"], action: "mark",
  prompt: "Mark the exit.", options: [{ id: "option:0", label: "Exit" }],
  feedbackCue: "Find the sign.", evidence: "review",
  transfer: { taskId: "mark.s2.11be09ab", prompt: "Mark the ticket office." },
};
const step = { id: "s1", kind: "mcq", prompt: task.prompt, studioTask: task,
  choices: [{ t: "Exit", correct: true, misconception: "test" }], feedbackRight: "private",
  hints: ["private"], masteryDelta: 1 } as unknown as Step;
const saved = { steps: [step] } as Lesson;

describe("learner studio wire projection", () => {
  it("keeps legacy cache contents and identity unchanged on rollback", () => {
    const original = JSON.stringify(saved);
    const projected = learnerProjectors(true).lesson(saved);
    expect(projected.steps[0]!.studioTask).toMatchObject({
      contract: "aivo.studio-task.v2", taskId: task.taskId, version: task.version, transfer: task.transfer,
    });
    expect(JSON.stringify(saved)).toBe(original);
    expect(learnerProjectors(false).lesson(saved)).toEqual(projectLessonForClient(saved));
  });
  it("omits placement and key material in initial, resumed and replacement work", () => {
    const v2 = learnerProjectors(true);
    for (const wire of [v2.lesson(saved).steps[0]!, v2.step(step), ...v2.steps([step])]) {
      expect(wire.studioTask?.contract).toBe("aivo.studio-task.v2");
      expect(learnerStudioTask(wire.studioTask!)).toEqual(wire.studioTask);
      expect(JSON.stringify(wire)).not.toMatch(/gradeLabel|Grade 2|correct|misconception|private|masteryDelta/);
      expect(wire.hintCount).toBe(1);
    }
  });
  it("rejects unrecognized task fields on either wire revision", () => {
    expect(() => learnerStudioTask({ ...task, answer: "key" } as StudioTaskV1)).toThrow();
    const v2 = learnerStudioTask(task);
    expect(learnerStudioTask(v2)).toEqual(v2);
    const leakingGrade = { ...v2, gradeLabel: "Grade 3" };
    expect(() => learnerStudioTask(leakingGrade)).toThrow();
    const leakingKey = { ...v2, options: [{ id: "a", label: "Exit", correct: true }] };
    expect(() => learnerStudioTask(leakingKey)).toThrow();
  });
});
