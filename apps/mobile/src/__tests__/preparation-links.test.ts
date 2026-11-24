import assert from "node:assert/strict";
import test from "node:test";
import { requestToken, validHeld } from "../preparation/requestLink.ts";
import { resolveDeepRoute } from "../routeParity.ts";
import { resolveNotificationRouting } from "../notificationDestination.ts";

const token = "A".repeat(42) + "_";
const path = "/assessment-request/" + token;
test("a request keeps its own token across native, Universal Link and unopened-app HTTPS fallback", () => {
  assert.equal(requestToken("https://app.aivolearning.com" + path), token);
  assert.equal(requestToken("aivo://assessment-request/" + token), token);
  assert.equal(requestToken(path), token);
  assert.equal(
    requestToken("/assessment-request/" + "B".repeat(43)),
    "B".repeat(43),
  );
});
test("incorrect host, path, scheme, incomplete token, and injected parameters have no private route", () => {
  for (const value of [
    "https://other.example" + path,
    "http://app.aivolearning.com" + path,
    "https://example.com@app.aivolearning.com" + path,
    "https://app.aivolearning.com:8080" + path,
    "other://assessment-request/" + token,
    path + "?actor=other",
    path + "#extra",
    path + "/childB",
    "//other.example" + path,
    "/accept-invite?token=" + token,
    "/assessment-request/used",
    "/assessment-request/%2Fexample",
  ])
    assert.equal(requestToken(value), null);
});
test("the secure pending link has a bounded lifetime", () => {
  assert.equal(validHeld({ token, at: 10000 }, 10020), true);
  assert.equal(validHeld({ token, at: 1000 }, 1000 + 20 * 60000), false);
  assert.equal(validHeld({ token, at: 15000 }, 1000), false);
  assert.equal(validHeld({ token: "unknown", at: 1000 }, 1000), false);
});
test("coordinator and learner links carry the addressed child and sponsor; a caregiver cannot use the coordinator route", () => {
  for (const role of ["parent", "teacher", "learner"]) {
    const target = resolveDeepRoute(
      role,
      ["discovery-preparation", "child-b"],
      { query: { source: "district" } },
    );
    assert.equal(target?.status, "match");
    assert.equal(target?.intent.screen, "discovery-preparation");
    assert.equal(target?.intent.params.learnerId, "child-b");
    assert.equal(target?.intent.query.source, "district");
  }
  assert.equal(
    resolveDeepRoute("caregiver", ["discovery-preparation", "child-b"])?.status,
    "wrong_role",
  );
});
test("a school staff inbox dispatches private links without including tokens in the persisted navigation intent", () => {
  const destination = {
    v: 1,
    kind: "assessment_request",
    path,
    learnerId: null,
    resourceId: null,
  } as const;
  for (const role of [
    "parent",
    "teacher",
    "caregiver",
    "therapist",
    "school_support",
  ]) {
    assert.deepEqual(resolveNotificationRouting(role, destination), {
      status: "assessment_request",
      path,
    });
  }
  assert.equal(
    resolveNotificationRouting("teacher", {
      ...destination,
      path: "/teacher/students",
    }).status,
    "malformed",
  );
});

import { matchesRequestedRound } from "../preparation/resolvedRound.ts";

test("the learner's own authenticated account alias can resolve to their canonical learner record", () => {
  const scope = {
    tenantId: "t1",
    source: "family",
    cycleId: "c1",
    learnerId: "learner-record-7",
    requestedLearnerId: "account-1",
  } as const;
  assert.equal(
    matchesRequestedRound(
      scope,
      "t1",
      "account-1",
      "family",
      "account-1",
      "learner",
    ),
    true,
  );
  assert.equal(
    matchesRequestedRound(
      scope,
      "t1",
      "learner-record-7",
      "family",
      "account-1",
      "learner",
    ),
    true,
  );
  assert.equal(
    matchesRequestedRound(
      scope,
      "t1",
      "account-1",
      "family",
      "account-1",
      "coordinator",
    ),
    false,
  );
  assert.equal(
    matchesRequestedRound(
      scope,
      "t1",
      "account-1",
      "family",
      "someone-else",
      "learner",
    ),
    false,
  );
  assert.equal(
    matchesRequestedRound(
      { ...scope, requestedLearnerId: undefined },
      "t1",
      "account-1",
      "family",
      "account-1",
      "learner",
    ),
    false,
  );
});
test("a resolved learner identifier cannot cross the requested tenant, sponsor or learner", () => {
  const scope = {
    tenantId: "district-1",
    source: "district",
    cycleId: "c1",
    learnerId: "learner-7",
  } as const;
  assert.equal(
    matchesRequestedRound(
      scope,
      "district-1",
      "learner-7",
      "district",
      "teacher-1",
      "coordinator",
    ),
    true,
  );
  assert.equal(
    matchesRequestedRound(
      scope,
      "district-2",
      "learner-7",
      "district",
      "teacher-1",
      "coordinator",
    ),
    false,
  );
  assert.equal(
    matchesRequestedRound(
      scope,
      "district-1",
      "learner-7",
      "family",
      "teacher-1",
      "coordinator",
    ),
    false,
  );
  assert.equal(
    matchesRequestedRound(
      scope,
      "district-1",
      "learner-8",
      "district",
      "teacher-1",
      "coordinator",
    ),
    false,
  );
});
