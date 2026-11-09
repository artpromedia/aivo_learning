import { test } from "node:test";
import assert from "node:assert/strict";
import { bffRouteDecision } from "../../../apps/web/src/lib/services/bff-allowlist.js";

test("BFF exposes only exact quiz-submission read and review shapes", () => {
  const path = ["api", "family", "teacher", "quizzes", "quiz-id", "submissions", "submission-id"];
  assert.equal(bffRouteDecision("family", "GET", path).allowed, true);
  assert.equal(bffRouteDecision("family", "POST", [...path, "review"]).allowed, true);
  assert.equal(bffRouteDecision("family", "POST", path).allowed, false);
  assert.equal(bffRouteDecision("family", "DELETE", path).allowed, false);
  assert.equal(bffRouteDecision("family", "PATCH", [...path, "review"]).allowed, false);
  assert.equal(bffRouteDecision("family", "POST", [...path, "delete"]).allowed, false);
  assert.equal(bffRouteDecision("family", "POST", [...path, "review", "extra"]).allowed, false);
  assert.equal(bffRouteDecision("family", "POST", [...path, "..", "review"]).allowed, false);
  assert.equal(bffRouteDecision("family", "POST", [...path.slice(0, -1), "__governance", "review"]).allowed, false);
});
