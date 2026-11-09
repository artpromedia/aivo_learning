/**
 * BX07 — honest credit after the stuck ladder's show-me rung.
 *
 * Show-me models the SAME item's answer ("Watch me — it's “1/2”. Now you
 * tap it…"). The tap that follows is supported practice: the runtime adds
 * the item to `adaptive.exposedItemIds` and passes
 * `answerExposed: isItemExposed(state, step.id)` to `scoreAnswer`, which
 * credits it at the ¼ "shown" tier with `creditBasis: "shown"`. A plain
 * hint-assisted correct answer keeps today's ½ credit, and an attempt
 * scored without the flag is byte-identical to the original ladder (old
 * verdict snapshots are never re-derived).
 */
import { describe, expect, it } from "vitest";
import { adaptiveLedgerOf, isItemExposed } from "../src/adaptive-insertion.js";
import { nextStuckSupport, scoreAnswer } from "../src/score.js";
import type { LessonShellState, Step } from "../src/types.js";

const GRADED = { scoringMode: "graded" as const };

const mcq: Step = {
  id: "s1",
  stage: "practice",
  kind: "mcq",
  prompt: "Which is bigger: 1/3 or 1/2?",
  choices: [{ t: "1/3" }, { t: "1/2", correct: true }],
  hints: ["Halves are bigger pieces.", "Look at the bars."],
  anotherWay: "Half a cookie beats a third of the same cookie.",
  masteryDelta: 10,
};

/** Walk the stuck ladder from level 0 until it serves show-me. */
function climbToShowMe(step: Step): { hintLevel: number; showMeText: string } {
  let level = 0;
  for (let i = 0; i < 10; i++) {
    const s = nextStuckSupport(step, level);
    level = s.nextHintLevel;
    if (s.kind === "show_me") return { hintLevel: level, showMeText: s.text };
  }
  throw new Error("ladder never reached show-me");
}

/** The ledger write learning-svc's hint_requested handler makes on show-me. */
function exposeInLedger(state: LessonShellState, stepId: string): LessonShellState {
  const ledger = adaptiveLedgerOf(state);
  return { ...state, adaptive: { ...ledger, exposedItemIds: [...new Set([...ledger.exposedItemIds, stepId])] } };
}

describe("BX07 show-me credit", () => {
  it("show-me reveals this item's answer, then a correct tap is supported (¼, creditBasis shown), not independent", () => {
    const { hintLevel, showMeText } = climbToShowMe(mcq);
    expect(showMeText).toContain("1/2");
    const before = {} as LessonShellState;
    expect(isItemExposed(before, mcq.id)).toBe(false);
    const state = exposeInLedger(before, mcq.id);
    expect(isItemExposed(state, mcq.id)).toBe(true);

    const out = scoreAnswer({
      step: mcq,
      shell: GRADED,
      answer: { choiceIndex: 1 },
      priorAttempts: 0,
      hintsUsed: hintLevel,
      answerExposed: isItemExposed(state, mcq.id),
    });
    // The result literal is unchanged (snapshot/replay compatibility) …
    expect(out.result).toBe("correct");
    expect(out.advance).toBe(true);
    // … but the credit is the shown tier, never the ½ hint-assisted or full independent credit.
    expect(out.creditBasis).toBe("shown");
    expect(out.masteryDelta).toBe(3); // round(10 * 0.25)
    expect(out.masteryDelta).toBeLessThan(5);
  });

  it("hint-only then correct keeps today's ½ credit and carries no creditBasis", () => {
    const first = nextStuckSupport(mcq, 0);
    expect(first.kind).toBe("hint");
    const out = scoreAnswer({
      step: mcq,
      shell: GRADED,
      answer: { choiceIndex: 1 },
      priorAttempts: 0,
      hintsUsed: first.nextHintLevel,
      answerExposed: false,
    });
    expect(out.result).toBe("correct");
    expect(out.masteryDelta).toBe(5);
    expect("creditBasis" in out).toBe(false);
  });

  it("an attempt scored without the flag is identical to the original ladder (no re-derivation of old verdicts)", () => {
    const legacy = scoreAnswer({ step: mcq, shell: GRADED, answer: { choiceIndex: 1 }, priorAttempts: 0, hintsUsed: 4 });
    const explicitFalse = scoreAnswer({ step: mcq, shell: GRADED, answer: { choiceIndex: 1 }, priorAttempts: 0, hintsUsed: 4, answerExposed: false });
    expect(explicitFalse).toEqual(legacy);
    expect(legacy).toMatchObject({ result: "correct", masteryDelta: 5 });
  });

  it("noHintPenalty forgiveness never applies to an exposed item", () => {
    const check: Step = { ...mcq, id: "s2", stage: "show", isCheck: true, noHintPenalty: true, masteryDelta: 12 };
    const forgiven = scoreAnswer({ step: check, shell: GRADED, answer: { choiceIndex: 1 }, priorAttempts: 0, hintsUsed: 1 });
    expect(forgiven.masteryDelta).toBe(12);
    const shown = scoreAnswer({ step: check, shell: GRADED, answer: { choiceIndex: 1 }, priorAttempts: 0, hintsUsed: 1, answerExposed: true });
    expect(shown).toMatchObject({ result: "correct", creditBasis: "shown", masteryDelta: 3 });
  });

  it("exposure changes nothing for a wrong answer or an ungraded step", () => {
    const wrong = scoreAnswer({ step: mcq, shell: GRADED, answer: { choiceIndex: 0 }, priorAttempts: 0, hintsUsed: 4, answerExposed: true });
    expect(wrong).toEqual(scoreAnswer({ step: mcq, shell: GRADED, answer: { choiceIndex: 0 }, priorAttempts: 0, hintsUsed: 4 }));
    const teach: Step = { id: "t1", stage: "learn", kind: "teach", prompt: "Halves", hints: [] };
    const accepted = scoreAnswer({ step: teach, shell: GRADED, answer: { acknowledged: true }, priorAttempts: 0, hintsUsed: 0, answerExposed: true });
    expect(accepted.result).toBe("accepted");
    expect("creditBasis" in accepted).toBe(false);
  });
});
