import { describe, expect, it } from "vitest";
import {
  HOMEWORK_COMPLETION_EVIDENCE_VERSION,
  HOMEWORK_HINT_LADDER,
  HOMEWORK_HINT_STEPS,
  HOMEWORK_ITEM_STATES,
  HOMEWORK_XP_CAP,
  HOMEWORK_XP_PER_VERIFIED_ITEM,
  applyHomeworkItemEvent,
  hasRecordedCheck,
  homeworkEffortXp,
  ladderForProblem,
  nextItemState,
  readHomeworkCompletionEvidence,
  summarizeItems,
  type HomeworkItemEvent,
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
    // C1: un-done returns to "tried" only when a check is on record. A done
    // tap alone is a self-report, so without one the row comes back "seen".
    expect(nextItemState("done", { type: "reopened" }, { hasCheck: true })).toBe("tried");
    expect(nextItemState("done", { type: "reopened" })).toBe("seen");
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
    // C1: only the row with a check on record is "tried". The done row and the
    // got_help row carry no check, so neither is counted as a try (this
    // assertion used to read tried: 3).
    expect(sum).toEqual({
      total: 8,
      done: 1,
      selfReportedDone: 1,
      tried: 1,
      gotHelp: 2,
      savedForLater: 1,
      notSeen: 4,
    });
  });
});

describe("homework journey: done is a self-report, not an attempt (C1)", () => {
  const at = "2026-11-23T00:00:00.000Z";
  const play = (events: HomeworkItemEvent["type"][], itemIndex = 0): HomeworkItemProgress =>
    events.reduce<HomeworkItemProgress | undefined>(
      (row, type) => applyHomeworkItemEvent(row, itemIndex, { type }, { at }),
      undefined,
    )!;

  it("five open → mark-done rows are five self-reports and zero tries", () => {
    const rows = [0, 1, 2, 3, 4].map((i) => play(["opened", "marked_done"], i));
    for (const r of rows) {
      expect(r.state).toBe("done");
      expect(r.checks).toBe(0);
      expect(hasRecordedCheck(r)).toBe(false);
    }
    const sum = summarizeItems(rows, 5);
    expect(sum.selfReportedDone).toBe(5);
    expect(sum.done).toBe(5);
    expect(sum.tried).toBe(0);
    expect(sum.gotHelp).toBe(0);
    expect(sum.notSeen).toBe(0);
  });

  it("un-doing a row that was never checked does not turn it into a try", () => {
    const row = play(["opened", "marked_done", "reopened"]);
    expect(row.state).toBe("seen");
    expect(summarizeItems([row], 1).tried).toBe(0);
  });

  it("a real check stays on record through help, done and reopen", () => {
    const checkedThenDone = play(["opened", "checked", "marked_done"]);
    expect(checkedThenDone).toMatchObject({ state: "done", checks: 1 });
    expect(summarizeItems([checkedThenDone], 1)).toMatchObject({ selfReportedDone: 1, tried: 1 });

    const reopened = play(["opened", "checked", "help_opened", "marked_done", "reopened"]);
    expect(reopened).toMatchObject({ state: "tried", checks: 1 });

    const twice = play(["opened", "checked", "checked"]);
    expect(twice.checks).toBe(2);
    // Two checks on one row are still one tried row.
    expect(summarizeItems([twice], 1).tried).toBe(1);
  });

  it("opened help without a check is help, not a try", () => {
    const helped = play(["opened", "help_opened"]);
    expect(helped).toMatchObject({ state: "got_help", checks: 0 });
    expect(summarizeItems([helped], 1)).toMatchObject({ tried: 0, gotHelp: 1 });
  });

  it("a row from a store that predates the check count is a try only while its state says so", () => {
    const legacy = (state: HomeworkItemState): HomeworkItemProgress => ({ itemIndex: 0, state, hintStep: 0, updatedAt: at });
    expect(hasRecordedCheck(legacy("tried"))).toBe(true);
    expect(hasRecordedCheck(legacy("done"))).toBe(false);
    expect(hasRecordedCheck(legacy("got_help"))).toBe(false);
    // The ladder height never lowers and the revision is left to its owner.
    const kept = applyHomeworkItemEvent({ ...legacy("got_help"), hintStep: 4, revision: 7 }, 0, { type: "help_opened" }, { hintStep: 2, at });
    expect(kept).toMatchObject({ hintStep: 4, revision: 7, state: "got_help" });
  });
});

describe("homework completion evidence contract (C1)", () => {
  it("effort XP keeps the existing award: ten per verified item, capped at fifty", () => {
    expect(HOMEWORK_XP_PER_VERIFIED_ITEM).toBe(10);
    expect(HOMEWORK_XP_CAP).toBe(50);
    expect([0, 1, 2, 5, 6, 40].map(homeworkEffortXp)).toEqual([0, 10, 20, 50, 50, 50]);
    expect(homeworkEffortXp(-3)).toBe(0);
    expect(homeworkEffortXp(Number.NaN)).toBe(0);
    expect(homeworkEffortXp(2.9)).toBe(20);
  });

  const fiveDoneTaps = {
    version: HOMEWORK_COMPLETION_EVIDENCE_VERSION,
    basis: "server_events",
    totalItems: 5,
    selfReportedDone: 5,
    selfReportedAttempted: 0,
    verifiedAttempts: 0,
    verifiedAttemptEvents: 0,
    revisions: 0,
    revisionEvents: 0,
    supportedDemonstrations: 0,
    independentDemonstrations: 0,
    itemsWithHelp: 0,
    draftOnlyItems: 0,
    answerRequests: 0,
    xpEarned: 0,
  };

  it("reads the service's evidence object unchanged", () => {
    expect(readHomeworkCompletionEvidence(fiveDoneTaps)).toEqual(fiveDoneTaps);
  });

  it("keeps unknown verified counts as null for a session completed before C1", () => {
    const legacy = readHomeworkCompletionEvidence({
      version: HOMEWORK_COMPLETION_EVIDENCE_VERSION,
      basis: "legacy_self_report",
      totalItems: 5,
      selfReportedDone: 5,
      selfReportedAttempted: 5,
      verifiedAttempts: null,
      xpEarned: 50,
    });
    expect(legacy).toMatchObject({
      basis: "legacy_self_report",
      selfReportedDone: 5,
      verifiedAttempts: null,
      supportedDemonstrations: null,
      independentDemonstrations: null,
      xpEarned: 50,
    });
  });

  it("returns null for a response without evidence or with an unrecognised one", () => {
    expect(readHomeworkCompletionEvidence(undefined)).toBeNull();
    expect(readHomeworkCompletionEvidence({ xpEarned: 50 })).toBeNull();
    expect(readHomeworkCompletionEvidence({ ...fiveDoneTaps, basis: "client_counts" })).toBeNull();
    expect(readHomeworkCompletionEvidence({ ...fiveDoneTaps, version: "something/1" })).toBeNull();
    expect(readHomeworkCompletionEvidence({ ...fiveDoneTaps, xpEarned: "50" })).toBeNull();
    // A malformed count is dropped to null, never guessed.
    expect(readHomeworkCompletionEvidence({ ...fiveDoneTaps, verifiedAttempts: -1 })?.verifiedAttempts).toBeNull();
  });

  it("reads the count of revealed solutions when the service sends it, and adds nothing to an older object (CR-F)", () => {
    expect(readHomeworkCompletionEvidence({ ...fiveDoneTaps, solutionsRevealed: 2 })?.solutionsRevealed).toBe(2);
    expect(readHomeworkCompletionEvidence({ ...fiveDoneTaps, solutionsRevealed: 0 })?.solutionsRevealed).toBe(0);
    expect(readHomeworkCompletionEvidence({ ...fiveDoneTaps, solutionsRevealed: -3 })?.solutionsRevealed).toBeNull();
    // An evidence object from before the field existed reads back exactly as it was written.
    expect("solutionsRevealed" in (readHomeworkCompletionEvidence(fiveDoneTaps) ?? {})).toBe(false);
  });
});
