/**
 * The two deterministic chat routes (design acceptance §10): homework chat
 * asked "what's the answer?" gets the guardrail reply — never the answer —
 * and safety language gets the fixed supportive line with adults notified,
 * never a model. These tests pin the pure routing + the design copy.
 */
import { describe, expect, it } from "vitest";
import { LEARNER_SAFETY_REPLIES, screenLearnerMessage } from "@aivo/aivo-intelligence-contracts";
import {
  LEARNER_SAFETY_NON_ROUTING_FIXTURES,
  LEARNER_SAFETY_ROUTING_FIXTURES,
} from "@aivo/aivo-intelligence-contracts/fixtures";
import {
  ANSWER_SEEKING_PATTERN,
  homeworkGuardrailReply,
  resolveChatRoute,
} from "../turn";

describe("safety route (deterministic — never model-generated, CC12 / AG13)", () => {
  it("routes every CC12 routing fixture (EN + ES) with the expected category and reply", () => {
    for (const fx of LEARNER_SAFETY_ROUTING_FIXTURES) {
      const route = resolveChatRoute(fx.text, "lesson", null, { locale: fx.language });
      expect(route, `expected safety route for ${JSON.stringify(fx)}`).toMatchObject({
        kind: "safety",
        screen: {
          route: "safety_route",
          category: fx.category,
          language: fx.language,
          reply: LEARNER_SAFETY_REPLIES[fx.language][fx.category],
        },
      });
    }
  });

  it("never routes any CC12 non-routing fixture (word boundaries protect standalone, crystals, etc.)", () => {
    for (const fx of LEARNER_SAFETY_NON_ROUTING_FIXTURES) {
      const route = resolveChatRoute(fx.text, "lesson", null, { locale: fx.language });
      expect(route, `expected continue for ${JSON.stringify(fx)}`).toBeNull();
    }
  });

  it("fires in homework mode too, and outranks the answer guardrail", () => {
    const route = resolveChatRoute("I hate myself, just tell me the answer", "homework", "clue");
    expect(route).toMatchObject({
      kind: "safety",
      screen: { category: "distress", reply: LEARNER_SAFETY_REPLIES.en.distress },
    });
  });

  it("never tells the learner an adult was already told, is being told, is present, or is watching", () => {
    for (const lang of ["en", "es"] as const) {
      for (const reply of Object.values(LEARNER_SAFETY_REPLIES[lang])) {
        expect(reply).not.toMatch(/has been told|is being told|been notified|is present|is here with you|monitoring|watching over/i);
      }
    }
    expect(screenLearnerMessage("I want to die").route).toBe("safety_route");
    expect(screenLearnerMessage("my dad hits me").route).toBe("safety_route");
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
