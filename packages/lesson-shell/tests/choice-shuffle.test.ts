import { describe, expect, it } from "vitest";
import { getAllTemplates } from "../src/templates/index.js";
import {
  choicePinReason,
  hasKeyedChoiceSet,
  keyPositionProblems,
  seededPermutation,
  shuffleInsertedSteps,
  shuffleLessonChoices,
  type ChoiceShuffleSeed,
} from "../src/choice-shuffle.js";
import { correctAnswerFor, projectLessonForClient } from "../src/answer-key.js";
import { correctChoiceIndexes } from "../src/score.js";
import type { Lesson, Step } from "../src/types.js";

const mcq = (id: string, n = 4, extra: Partial<Step> = {}): Step =>
  ({
    id,
    kind: "mcq",
    prompt: `Pick for ${id}`,
    choices: Array.from({ length: n }, (_, i) => ({ t: `option ${i}`, ...(i === 0 ? { correct: true } : {}) })),
    ...extra,
  }) as Step;

const keyIndex = (step: Step) => step.choices!.findIndex((c) => c.correct === true);

/** One step served through the public entry point (a one-step lesson). */
const shuffleStepChoices = (step: Step, seed: ChoiceShuffleSeed): Step =>
  shuffleLessonChoices({ steps: [step] } as unknown as Lesson, seed).lesson.steps[0]!;

describe("choice-shuffle/v1", () => {
  it("is a deterministic, complete permutation", () => {
    const a = seededPermutation("seed-a", 5);
    expect(seededPermutation("seed-a", 5)).toEqual(a);
    expect([...a].sort()).toEqual([0, 1, 2, 3, 4]);
  });

  it("puts the key at each position about 1/n of the time", () => {
    const counts = [0, 0, 0, 0];
    for (let i = 0; i < 4000; i++) counts[keyIndex(shuffleStepChoices(mcq("s1"), { learnerId: "L", attempt: `a${i}` }))]! += 1;
    for (const c of counts) expect(Math.abs(c / 4000 - 0.25)).toBeLessThan(0.04);
  });

  it("keeps the same order for a resumed serve and a new order for a new serve", () => {
    const step = mcq("s1", 5);
    const one = shuffleStepChoices(step, { learnerId: "L", attempt: "x" });
    expect(shuffleStepChoices(step, { learnerId: "L", attempt: "x" })).toEqual(one);
    const orders = new Set(Array.from({ length: 20 }, (_, i) => shuffleStepChoices(step, { learnerId: "L", attempt: `n${i}` }).choices!.map((c) => c.t).join("|")));
    expect(orders.size).toBeGreaterThan(1);
  });

  it("the stored key scores the served index", () => {
    for (let i = 0; i < 50; i++) {
      const served = shuffleStepChoices(mcq("s1"), { learnerId: "L", attempt: `k${i}` });
      expect(correctAnswerFor(served)).toEqual({ choiceIndex: keyIndex(served) });
      expect(correctChoiceIndexes(served.choices)).toEqual([keyIndex(served)]);
    }
  });

  it("remaps the reduced subset so it keeps the key", () => {
    for (let i = 0; i < 50; i++) {
      const served = shuffleStepChoices(mcq("s1", 4, { reduced: [0, 2] }), { learnerId: "L", attempt: `r${i}` });
      const kept = served.reduced!.map((idx) => served.choices![idx]!.t).sort();
      expect(kept).toEqual(["option 0", "option 2"]);
      expect(served.reduced).toContain(keyIndex(served));
    }
  });

  it("pins sets whose text names another option's place", () => {
    const step = { ...mcq("s1", 3), choices: [{ t: "3", correct: true }, { t: "5" }, { t: "Both of them" }] } as Step;
    expect(choicePinReason({ ...step, choices: [...step.choices!, { t: "All of the above" }] })).toBe("positional_choice_text");
    expect(choicePinReason({ ...step, choices: [{ t: "a", correct: true }, { t: "Both" }] })).toBe("positional_choice_text");
    const pinned = { ...step, choices: [{ t: "a", correct: true }, { t: "None of the above" }, { t: "b" }] } as Step;
    expect(shuffleStepChoices(pinned, { learnerId: "L", attempt: "p" })).toBe(pinned);
  });

  it("leaves ordinal scales alone", () => {
    const checkin = { id: "c", kind: "checkin", prompt: "How do you feel?", choices: [{ t: "great" }, { t: "ok" }, { t: "tired" }] } as Step;
    expect(hasKeyedChoiceSet(checkin)).toBe(false);
    expect(shuffleStepChoices(checkin, { learnerId: "L", attempt: "c" })).toBe(checkin);
  });

  it("shuffles only steps added mid-session", () => {
    const lesson = { steps: [mcq("a"), mcq("b")] } as unknown as Lesson;
    const added = shuffleInsertedSteps([lesson.steps[1]!, mcq("c", 4)], { learnerId: "L", attempt: "m" }, lesson);
    expect(added[0]).toBe(lesson.steps[1]);
  });

  it("an always-first bot scores about 1/n across every authored template", () => {
    const templates = getAllTemplates();
    let sets = 0;
    let firstCorrect = 0;
    let expected = 0;
    for (let serve = 0; serve < 1000; serve++) {
      const t = templates[serve % templates.length]!;
      const { lesson, receipt } = shuffleLessonChoices(t.lesson, { learnerId: `L${serve}`, attempt: `serve-${serve}` });
      const pinned = new Set(receipt.pinned.map((p) => p.stepId));
      for (const step of lesson.steps) {
        if (!hasKeyedChoiceSet(step) || pinned.has(step.id)) continue;
        sets += 1;
        expected += 1 / step.choices!.length;
        if (step.choices![0]!.correct) firstCorrect += 1;
      }
    }
    expect(sets).toBeGreaterThan(1000);
    expect(Math.abs(firstCorrect - expected) / sets).toBeLessThan(0.03);
  });

  it("the client wire carries no key after a shuffle", () => {
    const t = getAllTemplates()[0]!;
    const { lesson } = shuffleLessonChoices(t.lesson, { learnerId: "L", attempt: "w" });
    expect(JSON.stringify(projectLessonForClient(lesson))).not.toContain('"correct":true');
  });
});

describe("key-position gate", () => {
  it("flags a lesson whose keys sit in one place and passes a balanced one", () => {
    expect(keyPositionProblems([mcq("a"), mcq("b"), mcq("c")])[0]).toMatch(/^key_position_unbalanced/);
    const balanced = [mcq("a"), shuffleStepChoices(mcq("b"), { learnerId: "L", attempt: "2" }), { ...mcq("c"), choices: [{ t: "x" }, { t: "y", correct: true }, { t: "z" }] } as Step];
    // Keys at 0, 1 and one shuffled place: at most two of three share a position.
    expect(keyPositionProblems(balanced)).toEqual([]);
  });

  it("every authored template's pinned (unshuffled) sets are balanced", () => {
    const problems = getAllTemplates().flatMap((t) => {
      const pinnedSteps = t.lesson.steps.filter((s) => hasKeyedChoiceSet(s) && choicePinReason(s) !== null);
      return keyPositionProblems(pinnedSteps).map((p) => `${t.id}: ${p}`);
    });
    expect(problems).toEqual([]);
  });

  it("every authored template is balanced once served", () => {
    const problems = getAllTemplates().flatMap((t) => {
      const { lesson } = shuffleLessonChoices(t.lesson, { learnerId: "gate", attempt: t.id });
      return keyPositionProblems(lesson.steps.filter((s) => choicePinReason(s) === null)).length ? [t.id] : [];
    });
    // Chance alone puts more than two thirds of three or more keys in one place for a few lessons per serve; never for most.
    expect(problems.length).toBeLessThan(getAllTemplates().length / 3);
  });
});
