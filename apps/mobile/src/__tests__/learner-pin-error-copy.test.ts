import { test } from "node:test";
import assert from "node:assert/strict";
import { learnerPinErrorCopy } from "../lib/learnerPinErrorCopy.ts";

test("RT-10: every refused learner PIN maps to a catalog key, never the English auth message", () => {
  assert.deepEqual(learnerPinErrorCopy({ status: 401 }), { key: "pinWrong" });
  assert.deepEqual(learnerPinErrorCopy({ status: 404 }), { key: "pinMissing" });
  assert.deepEqual(learnerPinErrorCopy({ status: 429 }), { key: "pinLocked" });
  assert.deepEqual(learnerPinErrorCopy({ status: 429, retryAfterSeconds: 125 }), { key: "pinLockedUntil", values: { minutes: 3 } });
  assert.deepEqual(learnerPinErrorCopy({ status: 0 }), { key: "pinOffline" });
  assert.deepEqual(learnerPinErrorCopy({ status: 500 }), { key: "pinRetry" });
});
