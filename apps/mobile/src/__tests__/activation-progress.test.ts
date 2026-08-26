/**
 * Cursor + revalidation — node --experimental-strip-types --test.
 * The stored cursor is a hint; server truth wins, fail-closed.
 */
import { strict as assert } from "node:assert";
import test from "node:test";
import {
  cursorKeyFor,
  parseStoredCursor,
  revalidateCursor,
  type ActivationServerTruth,
} from "../features/activation-v2/state/activationProgress.ts";

const TRUTH_NONE: ActivationServerTruth = {
  consentVersion: null,
  learnerExists: false,
  snapshotAnsweredCount: 0,
  previewReady: false,
  planResolved: false,
  firstSessionDone: false,
};

test("keys are sanitized like onboardingProgress", () => {
  assert.equal(cursorKeyFor("user/1", "l:2"), "aivo.activation.user_1.l_2");
  assert.equal(cursorKeyFor("u", null), "aivo.activation.u.pre-learner");
});

test("malformed cursors parse to null (fail-safe restart)", () => {
  assert.equal(parseStoredCursor("{"), null);
  assert.equal(parseStoredCursor(JSON.stringify({ step: "nope", updatedAt: "x" })), null);
  assert.equal(parseStoredCursor(null), null);
});

test("no consent on server → authority, whatever the device claims", () => {
  const stored = parseStoredCursor(JSON.stringify({ step: "plan", updatedAt: "2026-08-26T00:00:00Z" }));
  assert.equal(revalidateCursor(stored, TRUTH_NONE).step, "authority");
});

test("cursor can never move FORWARD past server truth", () => {
  const stored = parseStoredCursor(JSON.stringify({ step: "home", updatedAt: "2026-08-26T00:00:00Z" }));
  const truth: ActivationServerTruth = { ...TRUTH_NONE, consentVersion: "privacy-3.2", learnerExists: true, snapshotAnsweredCount: 3 };
  const v = revalidateCursor(stored, truth);
  assert.equal(v.step, "snapshot");
  assert.equal(v.questionIndex, 3);
});

test("plan unresolved on server → plan, even if device says handoff (Free is explicit)", () => {
  const stored = parseStoredCursor(JSON.stringify({ step: "handoff", updatedAt: "2026-08-26T00:00:00Z" }));
  const truth: ActivationServerTruth = {
    consentVersion: "privacy-3.2",
    learnerExists: true,
    snapshotAnsweredCount: 6,
    previewReady: true,
    planResolved: false,
    firstSessionDone: false,
  };
  assert.equal(revalidateCursor(stored, truth).step, "plan");
});

test("all server-confirmed → handoff until first session, then home", () => {
  const truth: ActivationServerTruth = {
    consentVersion: "privacy-3.2",
    learnerExists: true,
    snapshotAnsweredCount: 6,
    previewReady: true,
    planResolved: true,
    firstSessionDone: false,
  };
  assert.equal(revalidateCursor(null, truth).step, "handoff");
  assert.equal(revalidateCursor(null, { ...truth, firstSessionDone: true }).step, "home");
});
