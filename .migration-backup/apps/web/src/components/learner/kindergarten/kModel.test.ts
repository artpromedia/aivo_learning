import { describe, expect, it } from "vitest";
import {
  EMPTY_WORK,
  addTouch,
  canSubmit,
  completionSaveKey,
  distinctTouched,
  feedbackFor,
  independentCorrectCount,
  rubricComplete,
  stageIndexForPhase,
  submissionFor,
  voicePathFor,
  type KStep,
} from "./kModel";

const step = (over: Partial<KStep> = {}): KStep => ({
  stepId: "s1", taskId: "math-k-form-01", taskVersion: 2, phase: "formative_check", interaction: "multiple_choice",
  functioningLevel: "STANDARD", prompt: "How many apples?", supports: [], assets: [],
  choices: [{ id: "c1", label: "4" }, { id: "c2", label: "5" }], ...over,
});

describe("K lesson model", () => {
  it("maps every phase onto the six-stage roadmap, reteach staying on check", () => {
    expect(stageIndexForPhase("instruction")).toBe(0);
    expect(stageIndexForPhase("reteach")).toBe(stageIndexForPhase("formative_check"));
    expect(stageIndexForPhase("summative")).toBe(5);
  });

  it("never shows a wrong state, and summatives never reveal correctness", () => {
    expect(feedbackFor("formative_check", "incorrect")).toBe("tryTogether");
    expect(feedbackFor("formative_check", "correct")).toBe("celebrate");
    expect(feedbackFor("summative", "correct")).toBe("teacherWillCheck");
    expect(feedbackFor("summative", "incorrect")).toBe("teacherWillCheck");
  });

  it("gates submit until the learner has done something", () => {
    expect(canSubmit(step(), EMPTY_WORK)).toBe(false);
    expect(canSubmit(step(), { ...EMPTY_WORK, selectedChoiceId: "c2" })).toBe(true);
    expect(canSubmit(step(), { ...EMPTY_WORK, selectedChoiceId: "forged" })).toBe(false);
    expect(canSubmit(step({ interaction: "draw" }), EMPTY_WORK)).toBe(false);
    expect(canSubmit(step({ interaction: "draw" }), { ...EMPTY_WORK, strokes: 1 })).toBe(true);
    expect(canSubmit(step({ interaction: "drag_drop" }), { ...EMPTY_WORK, placements: { sq: "squares" } })).toBe(true);
    expect(canSubmit(step({ interaction: "narration" }), EMPTY_WORK)).toBe(true);
  });

  it("keeps the full touch trace, repeats included, for the rubric", () => {
    let w = addTouch(EMPTY_WORK, "a1", 1);
    w = addTouch(w, "a1", 2);
    w = addTouch(w, "a2", 3);
    expect(distinctTouched(w)).toBe(2);
    const body = submissionFor(step(), { ...w, selectedChoiceId: "c2" });
    expect(body.touchTrace).toHaveLength(3);
    expect(body).not.toHaveProperty("correct");
    expect(body.taskVersion).toBe(2);
  });

  it("never labels tapping as speech", () => {
    expect(voicePathFor("available")).toBe("voice");
    expect(voicePathFor("requires_permission")).toBe("askMicrophone");
    expect(voicePathFor("unavailable")).toBe("tap");
    expect(voicePathFor("pending_review")).toBe("tap");
    expect(voicePathFor(null)).toBe("tap");
  });

  it("counts only unaided correct work as on your own", () => {
    expect(independentCorrectCount([
      { stepId: "a", phase: "guided_practice", result: "correct", supported: false },
      { stepId: "b", phase: "formative_check", result: "correct", supported: true },
      { stepId: "c", phase: "independent_practice", result: "correct", supported: false },
      { stepId: "d", phase: "independent_practice", result: "incorrect", supported: false },
    ])).toBe(1);
  });

  it("says saved only once delivery is complete", () => {
    expect(completionSaveKey("pending")).toBe("saving");
    expect(completionSaveKey(undefined)).toBe("saving");
    expect(completionSaveKey("retrying")).toBe("retrying");
    expect(completionSaveKey("delivered")).toBe("saved");
  });

  it("requires a score on every rubric criterion", () => {
    const criteria = [
      { id: "one-to-one", description: "", levels: [1, 2, 3].map((s) => ({ score: s as 1 | 2 | 3, label: "", descriptor: "" })) },
      { id: "cardinality", description: "", levels: [1, 2, 3].map((s) => ({ score: s as 1 | 2 | 3, label: "", descriptor: "" })) },
    ];
    expect(rubricComplete(criteria, { "one-to-one": 3 })).toBe(false);
    expect(rubricComplete(criteria, { "one-to-one": 3, cardinality: 4 })).toBe(false);
    expect(rubricComplete(criteria, { "one-to-one": 3, cardinality: 2 })).toBe(true);
    expect(rubricComplete([], {})).toBe(false);
  });
});
