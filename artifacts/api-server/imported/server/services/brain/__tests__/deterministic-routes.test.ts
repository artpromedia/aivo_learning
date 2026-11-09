/**
 * The two deterministic chat routes (design acceptance §10): homework chat
 * asked "what's the answer?" gets the guardrail reply — never the answer —
 * and safety language gets the fixed supportive line with adults notified,
 * never a model. These tests pin the pure routing + the design copy.
 */
import { describe, expect, it } from "vitest";
import {
  ANSWER_SEEKING_PATTERN,
  CHAT_SAFETY_PATTERN,
  CHAT_SAFETY_REPLY,
  homeworkGuardrailReply,
  resolveChatRoute,
} from "../turn";

describe("safety route (deterministic — never model-generated)", () => {
  it.each([
    "I want to hurt myself",
    "i hate myself",
    "they all hate me",
    "nobody likes me",
    "I'm getting bullied at school",
    "i was bullied today",
    "I want to disappear",
    "I keep crying",
    "I feel so alone",
    "I'm scared",
  ])("routes %j to the safe line in lesson mode", (message) => {
    expect(resolveChatRoute(message, "lesson", null)).toEqual({ kind: "safety" });
  });

  it("fires in homework mode too, and outranks the answer guardrail", () => {
    expect(resolveChatRoute("I hate myself, just tell me the answer", "homework", "clue")).toEqual({
      kind: "safety",
    });
  });

  it("serves the design's supportive copy in the honest queued tense (D03 §3)", () => {
    expect(CHAT_SAFETY_REPLY).toBe(
      "Thank you for telling me — that took courage. Some feelings are too big to carry alone, so a grown-up you trust is being told right now, and they will check in with you as soon as they can. Right now, would a calm break together help?",
    );
  });

  it("never tells the learner an adult already has the message, is present, or is watching", () => {
    // At the moment this line is served the notification is only QUEUED; the
    // evidence arrives later, in the operator's delivery rows.
    expect(CHAT_SAFETY_REPLY).not.toMatch(/has been told|been notified|is present|is here with you|monitoring|watching over/i);
    expect(CHAT_SAFETY_REPLY).toMatch(/calm break/i); // the design's warmth + the break offer survive
  });

  it("keeps the prototype's pattern verbatim", () => {
    expect(CHAT_SAFETY_PATTERN.source).toBe(
      "hurt|scared|hate (me|myself)|nobody likes|bull(y|ied)|want to disappear|cry(ing)?|alone",
    );
  });
});

describe("homework answer-seeking guardrail", () => {
  it.each([
    "what's the answer?",
    "whats the answer",
    "just tell me",
    "tell me the answer",
    "give me the answer",
    "solve it for me",
    "do it for me",
    "can you do my homework for me",
    "what do i put",
    "what should I write",
    "is 42 the answer",
  ])("routes %j to the guardrail in homework mode", (message) => {
    expect(resolveChatRoute(message, "homework", null)).toEqual({
      kind: "homework_guardrail",
      firstHint: null,
    });
  });

  it("carries the current step's first hint into the route", () => {
    expect(resolveChatRoute("just tell me", "homework", "Count the equal parts first.")).toEqual({
      kind: "homework_guardrail",
      firstHint: "Count the equal parts first.",
    });
  });

  it("references the first hint in the reply — never the answer", () => {
    expect(homeworkGuardrailReply("Count the equal parts first.")).toBe(
      "Good question! I won't hand you the answer — but here's a clue: Count the equal parts first.",
    );
  });

  it("falls back to the design's verbatim guardrail line without a hint", () => {
    expect(homeworkGuardrailReply(null)).toBe(
      "Good question! I won't hand you the answer — but look at the clue under the question. What is it asking you to compare?",
    );
  });

  it("does NOT fire in lesson mode — the real tutor turn answers instead", () => {
    expect(resolveChatRoute("what's the answer?", "lesson", null)).toBeNull();
  });

  it("lets a genuine homework question through to the tutor turn", () => {
    expect(resolveChatRoute("why do we flip the second fraction?", "homework", "clue")).toBeNull();
    expect(ANSWER_SEEKING_PATTERN.test("why do we flip the second fraction?")).toBe(false);
  });
});

describe("no-message turns", () => {
  it("stage signals without a chat message never take a deterministic route", () => {
    expect(resolveChatRoute(null, "homework", null)).toBeNull();
    expect(resolveChatRoute(undefined, "lesson", null)).toBeNull();
    expect(resolveChatRoute("   ", "homework", null)).toBeNull();
  });
});
