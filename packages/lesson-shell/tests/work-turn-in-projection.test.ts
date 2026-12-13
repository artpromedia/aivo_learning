import { describe, expect, it } from "vitest";
import { learnerProjectors, projectStepForClient } from "../src/answer-key.js";
import { WORK_TURN_IN_CONTRACT } from "../src/work-mode.js";
import type { Lesson, Step } from "../src/types.js";

const step = (workMode: Step["workMode"]): Step =>
  ({ id: `step-${workMode}`, kind: "guided", stage: "practice", prompt: "Solve.", hints: [], workMode }) as Step;

describe("show-work turn-in projection", () => {
  it("offers turn-in only when enabled for a show_work step", () => {
    const showWork = step("show_work");
    expect(projectStepForClient(showWork)).not.toHaveProperty("turnIn");
    expect(projectStepForClient(showWork, { showWorkTurnIn: false })).not.toHaveProperty("turnIn");
    expect(projectStepForClient(showWork, { showWorkTurnIn: true }).turnIn).toEqual({
      offered: true,
      contract: WORK_TURN_IN_CONTRACT,
    });
    expect(projectStepForClient(step("scratch"), { showWorkTurnIn: true })).not.toHaveProperty("turnIn");
    expect(projectStepForClient(step("none"), { showWorkTurnIn: true })).not.toHaveProperty("turnIn");
    expect(projectStepForClient(step("answer_by_ink"), { showWorkTurnIn: true })).not.toHaveProperty("turnIn");
  });

  it("passes the option through learnerProjectors", () => {
    const lesson = { steps: [step("show_work")] } as Lesson;
    expect(learnerProjectors(false).lesson(lesson, { showWorkTurnIn: true }).steps[0]?.turnIn).toEqual({
      offered: true,
      contract: WORK_TURN_IN_CONTRACT,
    });
  });
});
