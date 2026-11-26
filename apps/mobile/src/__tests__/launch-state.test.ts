import assert from "node:assert/strict";
import test from "node:test";
import { LAUNCH_RETRY_MS, SLOW_LAUNCH_MS, launchFrame } from "../launch/launchState.ts";

const pending = { ready: false, failed: false, offline: false, elapsedMs: 0 };

test("local destination is ready immediately, even while connectivity is unavailable", () => {
  assert.equal(launchFrame({ ...pending, ready: true, offline: true }), "ready");
  assert.equal(launchFrame({ ...pending, ready: true, elapsedMs: LAUNCH_RETRY_MS + 1 }), "ready");
});
test("no mandatory minimum hold and exactly one slow-state interval", () => {
  assert.equal(launchFrame({ ...pending, elapsedMs: SLOW_LAUNCH_MS - 1 }), "waiting");
  assert.equal(launchFrame({ ...pending, elapsedMs: SLOW_LAUNCH_MS }), "slow");
  assert.equal(launchFrame({ ...pending, elapsedMs: LAUNCH_RETRY_MS - 1 }), "slow");
  assert.equal(launchFrame({ ...pending, elapsedMs: LAUNCH_RETRY_MS }), "failed");
});
test("known restore failure and offline states are actionable without spending the slow threshold", () => {
  assert.equal(launchFrame({ ...pending, failed: true }), "failed");
  assert.equal(launchFrame({ ...pending, offline: true }), "offline");
});
test("resetting a retry attempt restores waiting and never forces a destination before authority resolves", () => {
  assert.deepEqual([
    launchFrame({ ...pending, elapsedMs: LAUNCH_RETRY_MS }),
    launchFrame({ ...pending }),
    launchFrame({ ...pending, elapsedMs: 1, ready: true }),
  ], ["failed", "waiting", "ready"]);
});
