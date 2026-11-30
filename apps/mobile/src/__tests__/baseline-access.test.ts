import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// Runtime behavior is covered by the React Native baseline-access-states suite.
const accessCheck = readFileSync(join(import.meta.dirname, "../components/BaselineAccessCheck.tsx"), "utf8");
const en = JSON.parse(readFileSync(join(import.meta.dirname, "../../../web/messages/en.json"), "utf8"));

test("baseline choice narration has a distinct, choice-specific accessible name", () => {
  assert.match(en.assessmentEcosystem.baseline.speakChoice, /\{label\}/);
});

test("the choice-only runner offers a tap alternative without a microphone request", () => {
  assert.doesNotMatch(accessCheck, /requestMicrophonePermission/);
  assert.match(en.mobile.pages.baseline.speechCaptureUnavailable, /Tap your choice|helper/);
});
