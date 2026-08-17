import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTurnEndpoint, modelMatchesExpected } from "./live-client.js";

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
