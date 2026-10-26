/**
 * FX09: the homework reply adapter keeps only what BX07 lets a child surface:
 * whether an answer request was withheld (outcome only, never codes) and the
 * server-derived help-ladder rung from the closed set.
 */
import { describe, it, expect } from "vitest";
import { adaptHomeworkReply } from "./index";

describe("adaptHomeworkReply", () => {
  it.each(["rewrite", "block"])("marks a %s outcome as a withheld answer", (outcome) => {
    const r = adaptHomeworkReply({ response: "Let's look at the first step.", answerWithholding: { outcome } });
    expect(r.answerWithheld).toBe(true);
  });

  it("a pass outcome, or no outcome, is not a withheld answer", () => {
    expect(adaptHomeworkReply({ response: "x", answerWithholding: { outcome: "pass" } }).answerWithheld).toBeUndefined();
    expect(adaptHomeworkReply({ response: "x" }).answerWithheld).toBeUndefined();
  });

  it("drops any validator detail and keeps no codes", () => {
    const r = adaptHomeworkReply({
      response: "x",
      answerWithholding: { outcome: "block", codes: ["final_answer"], version: "answer-withholding/1" } as never,
    });
    expect(JSON.stringify(r)).not.toContain("final_answer");
    expect(JSON.stringify(r)).not.toContain("answer-withholding");
  });

  it.each(["reread", "prompt", "scaffold", "review_chat"])("keeps the server rung %s", (rung) => {
    expect(adaptHomeworkReply({ response: "x", rung }).rung).toBe(rung);
  });

  it("drops a rung outside the closed set", () => {
    expect(adaptHomeworkReply({ response: "x", rung: "answer" }).rung).toBeUndefined();
    expect(adaptHomeworkReply({ response: "x", rung: null }).rung).toBeUndefined();
  });
});
