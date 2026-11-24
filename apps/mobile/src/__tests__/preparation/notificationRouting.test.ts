import test from "node:test";
import assert from "node:assert/strict";
import { resolveNotificationRouting } from "../../notificationDestination.ts";
const child = "00000000-0000-4000-8000-000000000001";
test("teacher, parent and learner readiness taps retain the intended actor, learner and sponsor", () => {
  for (const [role, source] of [
    ["teacher", "district"],
    ["parent", "family"],
    ["learner", "district"],
  ]) {
    const path = "/discovery-preparation/" + child + "?source=" + source;
    const route = resolveNotificationRouting(role, {
      v: 1,
      kind: "learner",
      path,
      resourceId: null,
      learnerId: null,
    });
    assert.equal(route.status, "match");
    if (route.status === "match") {
      assert.equal(route.intent.screen, "discovery-preparation");
      assert.equal(route.intent.params.learnerId, child);
      assert.equal(route.intent.query.source, source);
    }
  }
});
test("a therapist's readiness notice opens the protected receipt and cannot open a parent's board", () => {
  const path = "/assessment-request/" + "Q".repeat(43);
  assert.equal(
    resolveNotificationRouting("therapist", {
      v: 1,
      kind: "assessment_request",
      path,
      learnerId: null,
      resourceId: null,
    }).status,
    "assessment_request",
  );
  const wrong = resolveNotificationRouting("therapist", {
    v: 1,
    kind: "learner",
    path: "/discovery-preparation/" + child + "?source=family",
    learnerId: null,
    resourceId: null,
  });
  assert.notEqual(wrong.status, "match");
});
