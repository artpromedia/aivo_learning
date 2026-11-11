import assert from "node:assert/strict";
import { test } from "node:test";
import { committedProfileVersion, opensProfileReview, type BaselineOutcome } from "../lib/baselineOutcome.ts";

const finalized: BaselineOutcome = { kind: "finalized", learnerId: "l-1", sessionId: "s-1", profileVersion: 3 };

test("only a finalized receipt for the same learner opens profile review", () => {
  assert.equal(opensProfileReview(finalized, "l-1"), true);
  assert.equal(opensProfileReview(finalized, "l-2"), false);
  assert.equal(opensProfileReview(finalized, ""), false);
  assert.equal(opensProfileReview({ ...finalized, profileVersion: 0 }, "l-1"), false);
});

test("save-later, decline, unsupported and unavailable never open profile review", () => {
  const others: BaselineOutcome[] = [
    { kind: "savedForLater", learnerId: "l-1", sessionId: "s-1", pause: "server_paused" },
    { kind: "savedForLater", learnerId: "l-1", sessionId: null, pause: "not_started" },
    { kind: "consentDeclined", learnerId: "l-1" },
    { kind: "unsupported", learnerId: "l-1", code: "bank_insufficient" },
    { kind: "unavailable", learnerId: "l-1" },
  ];
  for (const o of others) assert.equal(opensProfileReview(o, "l-1"), false, o.kind);
});

test("committedProfileVersion reads the highest positive revision", () => {
  assert.equal(committedProfileVersion([]), null);
  assert.equal(committedProfileVersion([{ profileVersion: 0 }]), null);
  assert.equal(committedProfileVersion([{ profileVersion: 2 }, { profileVersion: 5 }, { profileVersion: 1 }]), 5);
});
