import { describe, expect, it } from "vitest";
import {
  SCRATCH_PAD_RECOURSE_OPTIONS,
  buildActivityRequest,
  resolveScratchPadPolicyForWorkMode,
} from "../index.js";

describe("LJ WS7 scratch-pad workMode policy resolution (INK-05)", () => {
  it("resolves scored policy for show_work and answer_by_ink when recognition is enabled", () => {
    expect(resolveScratchPadPolicyForWorkMode("show_work", "assistive", true)).toBe("scored");
    expect(resolveScratchPadPolicyForWorkMode("answer_by_ink", "assistive", true)).toBe("scored");
  });

  it("falls back to human_review for turn-in work modes when recognition is disabled", () => {
    expect(resolveScratchPadPolicyForWorkMode("show_work", "none", false)).toBe("human_review");
    expect(resolveScratchPadPolicyForWorkMode("answer_by_ink", "none", false)).toBe("human_review");
  });

  it("never escalates scratch or none work modes to scored", () => {
    expect(resolveScratchPadPolicyForWorkMode("scratch", "assistive", true)).toBe("assistive");
    expect(resolveScratchPadPolicyForWorkMode("scratch", "scored", true)).toBe("assistive");
    expect(resolveScratchPadPolicyForWorkMode("none", "assistive", true)).toBe("none");
  });

  it("keeps the mode default when a resolved step has no valid workMode", () => {
    expect(resolveScratchPadPolicyForWorkMode(null, "scored", true)).toBe("scored");
  });

  it("keeps stated_answer out of client recourse menus", () => {
    expect(SCRATCH_PAD_RECOURSE_OPTIONS).not.toContain("stated_answer");
  });

  it("wires workMode into buildActivityRequest so math turn-in steps produce recognitionPolicy='scored'", () => {
    const req = buildActivityRequest({
      tutorKey: "nova",
      subjectId: "math",
      learnerId: "learner_1",
      lessonId: "lesson_1",
      mode: "math_scratch",
      workMode: "show_work",
      prompt: "Solve 3x + 2 = 11 and show each step.",
      expectedEvidence: ["worked_steps", "final_answer"],
    });
    expect(req.workMode).toBe("show_work");
    expect(req.recognitionPolicy).toBe("scored");

    const scratchReq = buildActivityRequest({
      tutorKey: "nova",
      subjectId: "math",
      learnerId: "learner_1",
      lessonId: "lesson_1",
      mode: "math_scratch",
      workMode: "scratch",
      prompt: "Jot down your ideas.",
      expectedEvidence: ["rough_notes"],
    });
    expect(scratchReq.recognitionPolicy).toBe("assistive");
  });
});
