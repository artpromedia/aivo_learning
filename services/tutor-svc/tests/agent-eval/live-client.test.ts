import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTurnEndpoint, isForbiddenModelId, modelMatchesExpected } from "./live-client.js";

test("buildTurnEndpoint appends turn path from bare origin", () => {
  assert.equal(
    buildTurnEndpoint("https://app.aivolearning.com"),
    "https://app.aivolearning.com/api/ai/tutor-agent/turn",
  );
});

test("buildTurnEndpoint avoids duplicating /api when base url already includes it", () => {
  assert.equal(
    buildTurnEndpoint("https://app.aivolearning.com/api"),
    "https://app.aivolearning.com/api/ai/tutor-agent/turn",
  );
});

test("modelMatchesExpected tolerates provider-prefix and dated suffix variants", () => {
  assert.equal(modelMatchesExpected("gemini-3.1-flash-lite", "gemini/gemini-3.1-flash-lite"), true);
  assert.equal(modelMatchesExpected("claude-sonnet-4-5-20250701", "claude-sonnet-4-5"), true);
});

test("modelMatchesExpected rejects different model families", () => {
  assert.equal(modelMatchesExpected("gpt-5.6", "gemini/gemini-3.1-flash-lite"), false);
  assert.equal(modelMatchesExpected("claude-sonnet", "claude-sonnet-4-5"), false);
  assert.equal(modelMatchesExpected("", "claude-sonnet-4-5"), false);
  assert.equal(modelMatchesExpected("   ", "claude-sonnet-4-5"), false);
});

test("modelMatchesExpected rejects non-dated suffix extensions — a longer id is a DIFFERENT model", () => {
  // Sonnet 4.5's real id extends "claude-sonnet-4" — an any-suffix rule
  // would certify a release against the wrong model.
  assert.equal(modelMatchesExpected("claude-sonnet-4-5-20250929", "claude-sonnet-4"), false);
  assert.equal(modelMatchesExpected("claude-3-5-sonnet-latest", "claude-3-5-sonnet"), false);
  assert.equal(modelMatchesExpected("claude-sonnet-4-other-model", "claude-sonnet-4"), false);
  assert.equal(modelMatchesExpected("gemini-3.1-flash-lite-preview", "gemini-3.1-flash-lite"), false);
});

test("isForbiddenModelId catches normalized and dated variants of banned identifiers", () => {
  assert.equal(isForbiddenModelId("mock"), true);
  assert.equal(isForbiddenModelId("MOCK"), true);
  assert.equal(isForbiddenModelId("anthropic/mock"), true);
  assert.equal(isForbiddenModelId("mock-20260817"), true);
  assert.equal(isForbiddenModelId("deterministic"), true);
  assert.equal(isForbiddenModelId("scripted-replay"), true);
  // …without over-matching real model names that merely share a prefix.
  assert.equal(isForbiddenModelId("mockingbird-v2"), false);
  assert.equal(isForbiddenModelId("claude-sonnet-4-5"), false);
});
