/**
 * C04 — the shared attempt/receipt contract helpers. Both runtimes hash
 * `canonicalAnswerInput` to validate a reused attempt key against the
 * committed attempt, and the shared hook keys its pending attempt on it, so
 * the canonical form must be stable across key order, undefined members and
 * nested structures, and must distinguish genuinely different attempts.
 */
import { describe, it, expect } from "vitest";
import { canonicalAnswerInput, stableStringify, verdictClientEventId, ATTEMPT_EVENT_SUFFIXES, ANSWER_KEY_REUSED, ANSWER_NOT_SAVED } from "../src/answer-receipt.js";

describe("stableStringify", () => {
  it("is independent of object key order at every depth and drops undefined members", () => {
    const a = stableStringify({ z: 1, a: { d: [1, { y: 2, x: 3 }], c: "s" }, u: undefined });
    const b = stableStringify({ a: { c: "s", d: [1, { x: 3, y: 2 }] }, z: 1 });
    expect(a).toBe(b);
    expect(a).toBe('{"a":{"c":"s","d":[1,{"x":3,"y":2}]},"z":1}');
  });

  it("keeps array order (order IS the answer for ordering steps) and primitives verbatim", () => {
    expect(stableStringify({ order: [2, 0, 1] })).not.toBe(stableStringify({ order: [0, 1, 2] }));
    expect(stableStringify([1, "a", null, true])).toBe('[1,"a",null,true]');
    expect(stableStringify(null)).toBe("null");
    expect(stableStringify("x")).toBe('"x"');
  });
});

describe("canonicalAnswerInput", () => {
  it("binds the attempt to (stepId, response) and nothing else", () => {
    const one = canonicalAnswerInput({ stepId: "n5", response: { choiceIndex: 1 } });
    expect(canonicalAnswerInput({ stepId: "n5", response: { choiceIndex: 1 } })).toBe(one);
    expect(canonicalAnswerInput({ stepId: "n6", response: { choiceIndex: 1 } })).not.toBe(one);
    expect(canonicalAnswerInput({ stepId: "n5", response: { choiceIndex: 2 } })).not.toBe(one);
    expect(canonicalAnswerInput({ stepId: "n5", response: undefined })).toBe(canonicalAnswerInput({ stepId: "n5", response: null }));
  });
});

describe("receipt keys", () => {
  it("names the verdict row and the sibling rows of an attempt key", () => {
    expect(verdictClientEventId("k1")).toBe("k1:verdict");
    expect(`k1${ATTEMPT_EVENT_SUFFIXES.scaffold}`).toBe("k1:scaffold");
    expect(`k1${ATTEMPT_EVENT_SUFFIXES.stage}`).toBe("k1:stage");
    expect(`k1${ATTEMPT_EVENT_SUFFIXES.adjust}`).toBe("k1:adjust");
    expect(ANSWER_KEY_REUSED).toBe("idempotency_key_reused");
    expect(ANSWER_NOT_SAVED).toBe("answer_not_saved");
  });
});
