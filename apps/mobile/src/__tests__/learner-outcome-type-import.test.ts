import { test } from "node:test";
import assert from "node:assert/strict";
import type { LearnerOutcomeInput } from "@/lib/lesson-shell/learnerOutcome";

test("the shared learner outcome supports a type-only import in the mobile node runner", () => {
  const input: LearnerOutcomeInput = { register: "g38", sync: "offline" };
  assert.equal(input.sync, "offline");
});
