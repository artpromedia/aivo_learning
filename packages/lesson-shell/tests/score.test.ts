import { describe, expect, it } from "vitest";
import { nextStuckSupport, scoreAnswer } from "../src/score.js";
import { stepSchema, type Step } from "../src/types.js";

const GRADED = { scoringMode: "graded" as const };
const GENTLE = { scoringMode: "gentle" as const };
const UNSCORED = { scoringMode: "unscored_reflective" as const };

const mcq: Step = {
  id: "s1", stage: "practice", kind: "mcq",
  prompt: "Which is bigger: 1/3 or 1/2?",
  choices: [{ t: "1/3" }, { t: "1/2", correct: true }],
  hints: ["Halves are bigger pieces.", "Look at the bars."],
  anotherWay: "Half a cookie beats a third of the same cookie.",
  masteryDelta: 10,
};

describe("scoring ladder", () => {
  it("full credit + star on first-try correct", () => {
    const out = scoreAnswer({ step: mcq, shell: GRADED, answer: { choiceIndex: 1 }, priorAttempts: 0, hintsUsed: 0 });
    expect(out).toMatchObject({ result: "correct", masteryDelta: 10, starsDelta: 1, advance: true });
  });

  it("half credit when a hint was used", () => {
    const out = scoreAnswer({ step: mcq, shell: GRADED, answer: { choiceIndex: 1 }, priorAttempts: 0, hintsUsed: 1 });
    expect(out.masteryDelta).toBe(5);
    expect(out.result).toBe("correct");
  });

  it("wrong #1 reveals hint 1 and blocks advance", () => {
    const out = scoreAnswer({ step: mcq, shell: GRADED, answer: { choiceIndex: 0 }, priorAttempts: 0, hintsUsed: 0 });
    expect(out).toMatchObject({ result: "incorrect", advance: false, revealHint: mcq.hints[0], masteryDelta: 0 });
    // Soft language only.
    expect(out.feedback.toLowerCase()).not.toMatch(/wrong|incorrect|fail/);
  });

  it("wrong #2 enters solve-together with quarter credit and advance", () => {
    const out = scoreAnswer({ step: mcq, shell: GRADED, answer: { choiceIndex: 0 }, priorAttempts: 1, hintsUsed: 1 });
    expect(out).toMatchObject({ result: "support", advance: true, revealAnotherWay: mcq.anotherWay });
    expect(out.masteryDelta).toBe(3); // round(10 * 0.25)
  });

  it("noHintPenalty check keeps full credit after exactly one hint", () => {
    const check: Step = { ...mcq, id: "s2", stage: "show", isCheck: true, noHintPenalty: true, masteryDelta: 12 };
    const out = scoreAnswer({ step: check, shell: GRADED, answer: { choiceIndex: 1 }, priorAttempts: 0, hintsUsed: 1 });
    expect(out.masteryDelta).toBe(12);
  });

  it("order steps require the exact sequence", () => {
    const order: Step = {
      id: "o1", stage: "practice", kind: "order", prompt: "Order the steps",
      items: [{ t: "stretch" }, { t: "wake up" }, { t: "meow" }],
      answer: [1, 0, 2], hints: ["What comes first?"], masteryDelta: 14,
    };
    expect(scoreAnswer({ step: order, shell: GRADED, answer: { order: [1, 0, 2] }, priorAttempts: 0, hintsUsed: 0 }).result).toBe("correct");
    expect(scoreAnswer({ step: order, shell: GRADED, answer: { order: [0, 1, 2] }, priorAttempts: 0, hintsUsed: 0 }).result).toBe("incorrect");
  });

  it("speak participation is unscored without a qualified rubric", () => {
    const speak: Step = { id: "sp1", stage: "show", kind: "speak", prompt: "Say it", micSeed: "1/3 is bigger because thirds are bigger pieces", hints: [], masteryDelta: 10 };
    expect(scoreAnswer({ step: speak, shell: GRADED, answer: { transcript: "thirds are bigger" }, priorAttempts: 0, hintsUsed: 0 })).toMatchObject({ result: "accepted", masteryDelta: 0 });
  });

  it("gentle tutors never mark a speak attempt wrong", () => {
    const speak: Step = { id: "sp2", stage: "guided", kind: "speak", prompt: "Say sun", micSeed: "sun", hints: [], masteryDelta: 12 };
    const out = scoreAnswer({ step: speak, shell: GENTLE, answer: { transcript: "zzz" }, priorAttempts: 0, hintsUsed: 0 });
    expect(out.result).toBe("accepted");
    expect(out.advance).toBe(true);
    expect(out.starsDelta).toBe(1);
  });

  it("check-ins and reflections are accepted unscored", () => {
    const checkin: Step = { id: "c1", stage: "ready", kind: "checkin", prompt: "How do you feel?", choices: [{ t: "Happy" }], hints: [] };
    const out = scoreAnswer({ step: checkin, shell: GRADED, answer: { choiceIndex: 0 }, priorAttempts: 0, hintsUsed: 0 });
    expect(out).toMatchObject({ result: "accepted", masteryDelta: 0, advance: true });
  });

  it("unscored-reflective tutors (Muse) accept every activity answer", () => {
    const out = scoreAnswer({ step: mcq, shell: UNSCORED, answer: { choiceIndex: 0 }, priorAttempts: 0, hintsUsed: 0 });
    expect(out.result).toBe("accepted");
    expect(out.advance).toBe(true);
  });

  it("exit tickets without a correct choice are confidence check-ins", () => {
    const exit: Step = { id: "e1", stage: "reflect", kind: "exit", prompt: "How does your voice feel?", choices: [{ t: "Proud" }, { t: "Tired" }], hints: [] };
    const out = scoreAnswer({ step: exit, shell: GRADED, answer: { choiceIndex: 1 }, priorAttempts: 0, hintsUsed: 0 });
    expect(out.result).toBe("accepted");
  });
});

describe("I'm-stuck ladder", () => {
  it("walks hint → hint → another way → show me → encouragement", () => {
    const first = nextStuckSupport(mcq, 0);
    expect(first).toMatchObject({ kind: "hint", text: mcq.hints[0], nextHintLevel: 1 });
    const second = nextStuckSupport(mcq, 1);
    expect(second).toMatchObject({ kind: "hint", text: mcq.hints[1], nextHintLevel: 2 });
    const third = nextStuckSupport(mcq, 2);
    expect(third).toMatchObject({ kind: "another_way", text: mcq.anotherWay });
    const fourth = nextStuckSupport(mcq, 3);
    expect(fourth.kind).toBe("show_me");
    expect(fourth.text).toContain("Watch me");
    const correct = mcq.choices!.find((c) => c.correct)!.t;
    expect(fourth.text).toContain(correct);
    expect(fourth.nextHintLevel).toBe(4);
    const fifth = nextStuckSupport(mcq, 4);
    expect(fifth.kind).toBe("encourage");
  });

  it("steps with nothing honest to show skip show-me and encourage instead", () => {
    const speak: Step = { id: "sp9", stage: "guided", kind: "speak", prompt: "Say it", micSeed: "sun", hints: ["Stretch the sound."] };
    const parsed = stepSchema.parse(speak);
    expect(nextStuckSupport(parsed, 1).kind).toBe("encourage");
  });

  it("move steps count completions, never mark wrong", () => {
    const move: Step = stepSchema.parse({
      id: "mv1", stage: "guided", kind: "move",
      prompt: "Do 3 frog jumps — tap after each one.", moves: 3, hints: [],
    });
    const done = scoreAnswer({ step: move, shell: GENTLE, answer: { count: 3 }, priorAttempts: 0, hintsUsed: 0 });
    // Movement lands as accepted — never a correctness verdict (design §3:
    // no wrong states). C7: the tap count is self-reported participation,
    // so it earns no mastery and no star (it used to earn half-weight
    // mastery and a star).
    expect(done.result).toBe("accepted");
    expect(done.advance).toBe(true);
    expect(done.masteryDelta).toBe(0);
    expect(done.starsDelta).toBe(0);
  });
});

