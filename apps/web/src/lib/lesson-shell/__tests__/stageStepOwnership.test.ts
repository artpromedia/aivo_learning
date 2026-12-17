import { describe, expect, it } from "vitest";
import { stageDrawsStep } from "../stageStepOwnership";

describe("stageDrawsStep", () => {
  it("lets the eligible Stage draw a step with no shell-owned response surface", () => {
    expect(stageDrawsStep(true, {})).toBe(true);
    expect(stageDrawsStep(true, { subjectResponseKind: undefined, studioTask: null, activity: undefined })).toBe(true);
  });

  it("keeps a generated Studio task with the shell, so the shell draws its feedback and Next", () => {
    // Mobile E2E run 49981263730: the Stage hid the shell's Next for a Studio
    // step and its own submit never became Next after the shell answer.
    expect(stageDrawsStep(true, { studioTask: { action: "mark" } })).toBe(false);
  });

  it("keeps a generated activity and a subject response with the shell", () => {
    expect(stageDrawsStep(true, { activity: { responseBinding: {} } })).toBe(false);
    expect(stageDrawsStep(true, { subjectResponseKind: "number" })).toBe(false);
  });

  it("never lets an ineligible Stage draw a step", () => {
    expect(stageDrawsStep(false, {})).toBe(false);
    expect(stageDrawsStep(undefined, {})).toBe(false);
    expect(stageDrawsStep(null, { studioTask: { action: "mark" } })).toBe(false);
  });

  it("matches the earlier rule when no step is loaded", () => {
    // The docked Next stays hidden for an eligible Stage with no step, as before.
    expect(stageDrawsStep(true, null)).toBe(true);
    expect(stageDrawsStep(true, undefined)).toBe(true);
  });
});
