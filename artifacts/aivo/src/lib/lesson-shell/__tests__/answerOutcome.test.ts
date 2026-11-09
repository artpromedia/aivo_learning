/**
 * The answer seam's three outcomes stay distinguishable (C03 / F4): a
 * verdict, `null` (sent, none landed) and the not-sent sentinel. A renderer
 * that only checks `!verdict` would show the offline copy for a refused
 * send; `isAnswerNotSent` is the narrow that keeps that from happening.
 */
import { describe, expect, it } from "vitest";
import { answerNotSent, isAnswerNotSent } from "../answerOutcome";

describe("answerNotSent / isAnswerNotSent", () => {
  it("builds a truthy, reason-carrying sentinel that is never mistaken for 'no verdict landed'", () => {
    const busy = answerNotSent("busy");
    expect(busy).toEqual({ notSent: true, reason: "busy" });
    expect(Boolean(busy)).toBe(true);
    expect(isAnswerNotSent(busy)).toBe(true);
    expect(isAnswerNotSent(answerNotSent("awaiting_next"))).toBe(true);
    expect(isAnswerNotSent(answerNotSent("no_session"))).toBe(true);
  });

  it("does not match a verdict, null, undefined or a look-alike without a reason", () => {
    expect(isAnswerNotSent(null)).toBe(false);
    expect(isAnswerNotSent(undefined)).toBe(false);
    expect(isAnswerNotSent({ result: "correct", feedback: "yes", reveal: null })).toBe(false);
    expect(isAnswerNotSent({ notSent: true })).toBe(false);
    expect(isAnswerNotSent({ notSent: false, reason: "busy" })).toBe(false);
    expect(isAnswerNotSent("busy")).toBe(false);
  });
});
