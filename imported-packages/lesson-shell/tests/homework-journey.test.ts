import { describe, expect, it } from "vitest";
import {
  HOMEWORK_HINT_LADDER,
  HOMEWORK_HINT_STEPS,
  HOMEWORK_ITEM_STATES,
  ladderForProblem,
  nextItemState,
  summarizeItems,
  type HomeworkItemProgress,
  type HomeworkItemState,
} from "../src/homework-journey.js";

describe("homework journey contract (W3)", () => {
  it("the ladder has seven steps, review-with-tutor last, and NO answer-bearing kind exists", () => {
    expect(HOMEWORK_HINT_LADDER).toHaveLength(HOMEWORK_HINT_STEPS);
    expect(HOMEWORK_HINT_LADDER.at(-1)?.kind).toBe("review_chat");
    // The closed kind vocabulary is the guardrail: every rung is a reread,
    // an authored thinking prompt, the problem's OWN scaffolding, or a
    // review conversation. There is no "answer"/"solution" kind to render.
    for (const s of HOMEWORK_HINT_LADDER) {
      expect(["reread", "prompt", "scaffold", "review_chat"]).toContain(s.kind);
    }
    // Steps are 1..7 in order.
    expect(HOMEWORK_HINT_LADDER.map((s) => s.step)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("a problem without real scaffolding loses the scaffold rung instead of inventing one", () => {
    const withS = ladderForProblem(true);
    const withoutS = ladderForProblem(false);
    expect(withS.some((s) => s.kind === "scaffold")).toBe(true);
    expect(withoutS.some((s) => s.kind === "scaffold")).toBe(false);
    // Review-with-tutor survives in both.
    expect(withoutS.at(-1)?.kind).toBe("review_chat");
  });

  it("item states move forward on real events and never regress from help", () => {
    expect(nextItemState("not_seen", { type: "opened" })).toBe("seen");
    expect(nextItemState("seen", { type: "checked" })).toBe("tried");
    expect(nextItemState("tried", { type: "help_opened" })).toBe("got_help");
    // Checking again after help keeps got_help (no silent regression).
    expect(nextItemState("got_help", { type: "checked" })).toBe("got_help");
    // Done is a learner decision and reversible.
    expect(nextItemState("got_help", { type: "marked_done" })).toBe("done");
    expect(nextItemState("done", { type: "reopened" })).toBe("tried");
    // Parking and returning.
    expect(nextItemState("tried", { type: "saved_for_later" })).toBe("saved_for_later");
    expect(nextItemState("saved_for_later", { type: "opened" })).toBe("seen");
    // Opening an already-working item changes nothing.
    expect(nextItemState("tried", { type: "opened" })).toBe("tried");
    // Done survives a stray help event (the learner finished).
    expect(nextItemState("done", { type: "help_opened" })).toBe("done");
  });

  it("every state is reachable from not_seen through real events", () => {
    const reached = new Set<HomeworkItemState>(["not_seen"]);
    let s: HomeworkItemState = "not_seen";
    s = nextItemState(s, { type: "opened" });
    reached.add(s);
    s = nextItemState(s, { type: "checked" });
    reached.add(s);
    s = nextItemState(s, { type: "help_opened" });
    reached.add(s);
    reached.add(nextItemState(s, { type: "saved_for_later" }));
    s = nextItemState(s, { type: "marked_done" });
    reached.add(s);
    for (const state of HOMEWORK_ITEM_STATES) expect(reached).toContain(state);
  });

  it("the summary reports only real counts", () => {
    const row = (itemIndex: number, state: HomeworkItemState, hintStep = 0): HomeworkItemProgress => ({
      itemIndex,
      state,
      hintStep,
      updatedAt: "2026-08-25T00:00:00.000Z",
    });
    const sum = summarizeItems(
      [row(0, "done", 3), row(1, "tried"), row(2, "got_help", 1), row(3, "saved_for_later")],
      8,
    );
    expect(sum).toEqual({ total: 8, done: 1, tried: 3, gotHelp: 2, savedForLater: 1, notSeen: 4 });
  });
});
