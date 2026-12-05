/**
 * SL1 (special-needs DV14): Speech Buddy and homework read the brain's
 * communication mode under the key brain-svc writes (`communication_needs`)
 * until `communication_mode` is written, and an empty mode is never read as
 * "verbal".
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readCommunicationMode, resolveSpeechBuddyCommunicationMode } from "../src/routes/speechBuddy.js";

const usable = (disability_signals: Record<string, unknown> | undefined) =>
  ({ state: "usable" as const, context: { disability_signals } }) as never;

test("reads communication_needs when communication_mode is absent", () => {
  assert.equal(resolveSpeechBuddyCommunicationMode(usable({ communication_needs: "aac" })), "aac");
  assert.equal(resolveSpeechBuddyCommunicationMode(usable({ communication_needs: "nonverbal" })), "nonverbal");
});

test("communication_mode wins when both are written", () => {
  assert.equal(resolveSpeechBuddyCommunicationMode(usable({ communication_mode: "verbal", communication_needs: "aac" })), "verbal");
});

test("an empty or unknown mode offers choices alongside speech, never speech only", () => {
  assert.equal(resolveSpeechBuddyCommunicationMode(usable({})), "mixed");
  assert.equal(resolveSpeechBuddyCommunicationMode(usable(undefined)), "mixed");
  assert.equal(resolveSpeechBuddyCommunicationMode(usable({ communication_mode: "telepathy" })), "mixed");
  assert.equal(resolveSpeechBuddyCommunicationMode({ state: "unavailable" } as never), "mixed");
});

test("readCommunicationMode normalizes case and whitespace", () => {
  assert.equal(readCommunicationMode({ communication_needs: "  AAC " }), "aac");
  assert.equal(readCommunicationMode(null), "");
});
