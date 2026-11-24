import test from "node:test";
import assert from "node:assert/strict";
import { preparationInboxTarget } from "../dist/notice.js";
const row = (kind, path, id = null) => ({ v: 1, kind, path, learnerId: id });
test("accepted notice routes retain actor, source and private receipt identity", () => {
  const teacher = row(
    "learner",
    "/discovery-preparation/child?source=district",
    "child",
  );
  const mine = row(
    "learner",
    "/discovery-preparation/child-user?source=family",
  );
  assert.equal(preparationInboxTarget(teacher).path, teacher.path);
  assert.equal(preparationInboxTarget(mine, "child-user").path, mine.path);
  const receipt = row(
    "assessment_request",
    "/assessment-request/" + "X".repeat(43),
  );
  assert.equal(preparationInboxTarget(receipt).path, receipt.path);
  assert.equal(preparationInboxTarget(receipt, "child-user"), null);
});
test("child mismatch, cross-role destination, foreign path, duplicate scope and empty path cannot open", () => {
  const warm = "/discovery-preparation/child?source=district";
  for (const x of [
    row("learner", warm, "sibling"),
    row("billing", warm),
    row("learner", warm + "&source=family"),
    row("learner", "https://example.test" + warm),
    row("learner", null),
  ])
    assert.equal(preparationInboxTarget(x), null);
  assert.equal(
    preparationInboxTarget(row("learner", warm), "other-child"),
    null,
  );
});
