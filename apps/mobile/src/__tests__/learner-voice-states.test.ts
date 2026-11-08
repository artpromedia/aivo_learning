import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// F07 regression locks (static source contract; the RN component harness is dep-gated).
const src = readFileSync(join(import.meta.dirname, "../screens/LearnerVoice.tsx"), "utf8");
const en = JSON.parse(readFileSync(join(import.meta.dirname, "../../../web/messages/en.json"), "utf8")).learningExperience.voice;

test("capability and read failures render an actionable state, never an empty text", () => {
  assert.doesNotMatch(src, /\? "" : ""/);
  for (const key of ["loadUnavailable", "loadDenied", "loadFailed"]) {
    assert.match(src, new RegExp(`t\\("voice\\.${key}"\\)`));
    assert.ok(en[key], `en voice.${key} must exist`);
  }
  assert.match(src, /failed\.kind === "unavailable" \? "unavailable" : failed\.kind === "forbidden" \? "denied" : "failed"/);
  assert.match(src, /label=\{t\("shared\.actions\.tryAgain"\)\} onPress=\{retryLoad\}/);
});

test("a saved card is replaced by the persisted copy so the next write uses the new version", () => {
  const save = src.slice(src.indexOf("const saveCard = async"), src.indexOf("const createGoal"));
  assert.match(save, /const fresh = await getSupportCard\(learnerId\);/);
  assert.match(save, /if \(fresh\.ok\) \{ setCard\(fresh\.data\);/);
  assert.match(save, /voice\.cardSavedRefreshFailed/);
  assert.match(save, /cardSavedRefreshFailed"\)\); setLoadTick/);
});

test("goal update and revoke failures are surfaced, not ignored", () => {
  // B14 typed outcomes: stale → goalStale (and the live goals reload), unavailable/offline →
  // serviceUnavailable, forbidden → notAllowed, anything else → goalUpdateFailed.
  assert.match(src, /setMessage\(describeFailure\(result, t\("voice\.goalUpdateFailed"\), t\("voice\.goalStale"\)\)\)/);
  assert.match(src, /if \(result\.error === "stale_version" \|\| result\.kind === "conflict"\) \{ const g = await getLearnerGoals\(learnerId\); if \(g\.ok\) setGoals\(g\.data\.goals\); \}/);
  assert.match(src, /else setMessage\(t\("voice\.revokeFailed"\)\)/);
});
