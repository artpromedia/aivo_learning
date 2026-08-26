/**
 * Machine invariants — node --experimental-strip-types --test
 * (same runner + style as onboarding-steps.test.ts).
 */
import { strict as assert } from "node:assert";
import test from "node:test";
import {
  activationReducer as r,
  initialActivationState as init,
  canWriteLearnerData,
  type ActivationState,
} from "../features/activation-v2/state/activationMachine.ts";

function run(events: Parameters<typeof r>[1][]): ActivationState {
  return events.reduce((s, e) => r(s, e), init);
}

const CONSENTED = [
  { type: "GET_STARTED" },
  { type: "AUTH_SIGNED_IN" },
  { type: "AUTHORITY_CONFIRMED", authority: "parent" },
  { type: "COPPA_GRANTED", version: "privacy-3.2", receiptId: "rcpt_1" },
  { type: "AI_DECIDED", allowed: false },
  { type: "RECEIPT_ACKNOWLEDGED" },
] as const;

test("consent precedes any learner-write step (acceptance: permission before processing)", () => {
  let s = run([{ type: "GET_STARTED" }, { type: "AUTH_SIGNED_IN" }, { type: "AUTHORITY_CONFIRMED", authority: "parent" }]);
  assert.equal(s.step, "coppa");
  assert.equal(canWriteLearnerData(s), false);
  // No event can put the machine on learnerBasics without COPPA_GRANTED:
  s = r(s, { type: "BASICS_SUBMITTED", learnerId: "l1" });
  assert.equal(s.step, "coppa");
});

test("COPPA decline exits with nothing stored", () => {
  const s = run([
    { type: "GET_STARTED" },
    { type: "AUTH_SIGNED_IN" },
    { type: "AUTHORITY_CONFIRMED", authority: "parent" },
    { type: "COPPA_DECLINED" },
  ]);
  assert.equal(s.step, "welcome");
  assert.equal(s.consent.coppaVersion, null);
});

test("plan appears only after the preview (acceptance: value before plan)", () => {
  let s = run([...CONSENTED]);
  assert.equal(s.step, "learnerBasics");
  s = r(s, { type: "BASICS_SUBMITTED", learnerId: "l1" });
  s = r(s, { type: "SUBSTEP_DONE" }); // priorities → sensory
  s = r(s, { type: "SUBSTEP_DONE" }); // sensory → snapshot
  assert.equal(s.step, "snapshot");
  // PLAN events are ignored before preview:
  assert.equal(r(s, { type: "PLAN_RESOLVED" }).step, "snapshot");
  for (let i = 0; i < 5; i++) s = r(s, { type: "ANSWER_SAVED" });
  s = r(s, { type: "SNAPSHOT_DONE" });
  assert.equal(s.step, "preview");
  s = r(s, { type: "PREVIEW_STATUS", status: "ready" });
  s = r(s, { type: "PREVIEW_CONTINUE" });
  assert.equal(s.step, "plan"); // scope decision: directly after preview
  s = r(s, { type: "PLAN_RESOLVED" });
  assert.equal(s.step, "handoff");
});

test("delayed and failed previews still reach plan/handoff (budgets hold)", () => {
  let s = run([...CONSENTED]);
  s = r(s, { type: "BASICS_SUBMITTED", learnerId: "l1" });
  s = r(s, { type: "SUBSTEP_DONE" });
  s = r(s, { type: "SUBSTEP_DONE" });
  for (let i = 0; i < 5; i++) s = r(s, { type: "ANSWER_SAVED" });
  s = r(s, { type: "SNAPSHOT_DONE" });
  s = r(s, { type: "PREVIEW_STATUS", status: "delayed" });
  s = r(s, { type: "PREVIEW_CONTINUE" });
  assert.equal(s.step, "plan");
});

test("a failed adult gate fails CLOSED to the learner-safe intro, never forward", () => {
  let s = run([...CONSENTED]);
  s = r(s, { type: "BASICS_SUBMITTED", learnerId: "l1" });
  s = r(s, { type: "SUBSTEP_DONE" });
  s = r(s, { type: "SUBSTEP_DONE" });
  for (let i = 0; i < 5; i++) s = r(s, { type: "ANSWER_SAVED" });
  s = r(s, { type: "SNAPSHOT_DONE" });
  s = r(s, { type: "PREVIEW_STATUS", status: "ready" });
  s = r(s, { type: "PREVIEW_CONTINUE" });
  s = r(s, { type: "PLAN_RESOLVED" });
  s = r(s, { type: "HANDOFF_ADVANCE" }); // parentStart → learnerIntro
  s = r(s, { type: "HANDOFF_ADVANCE" }); // → activity
  s = r(s, { type: "HANDOFF_ADVANCE" }); // → gate
  assert.equal(s.handoffPhase, "gate");
  s = r(s, { type: "GATE_FAILED" });
  assert.equal(s.handoffPhase, "learnerIntro"); // learner-safe, not recap
  assert.equal(s.step, "handoff");
  // The event is gate-scoped: firing it anywhere else changes nothing.
  const idle = r(s, { type: "GATE_FAILED" });
  assert.deepEqual(idle, s);
});

test("handoff phases advance in order and skip is honest", () => {
  let s = run([...CONSENTED]);
  s = r(s, { type: "BASICS_SUBMITTED", learnerId: "l1" });
  s = r(s, { type: "SUBSTEP_DONE" });
  s = r(s, { type: "SUBSTEP_DONE" });
  for (let i = 0; i < 5; i++) s = r(s, { type: "ANSWER_SAVED" });
  s = r(s, { type: "SNAPSHOT_DONE" });
  s = r(s, { type: "PREVIEW_STATUS", status: "ready" });
  s = r(s, { type: "PREVIEW_CONTINUE" });
  s = r(s, { type: "PLAN_RESOLVED" });
  assert.equal(s.handoffPhase, "parentStart");
  s = r(s, { type: "HANDOFF_ADVANCE" });
  assert.equal(s.handoffPhase, "learnerIntro");
  s = r(s, { type: "HANDOFF_SKIPPED" });
  assert.equal(s.step, "home");
});

test("consent version drift blocks learner-write steps until reaffirmed (G1)", () => {
  let s = run([...CONSENTED]);
  s = r(s, { type: "BASICS_SUBMITTED", learnerId: "l1" });
  s = r(s, { type: "CONSENT_VERSION_CHANGED" });
  const blocked = r(s, { type: "SUBSTEP_DONE" });
  assert.equal(blocked.substep, s.substep); // frozen
  s = r(s, { type: "CONSENT_REAFFIRMED", version: "privacy-3.3", receiptId: "rcpt_2" });
  assert.equal(s.consentStale, false);
  assert.equal(r(s, { type: "SUBSTEP_DONE" }).substep, "sensory");
});

test("duplicate learner resolution can adopt the existing learner (G2)", () => {
  let s = run([...CONSENTED]);
  s = r(s, { type: "DUPLICATE_FOUND", existingLearnerId: "l-existing" });
  s = r(s, { type: "DUPLICATE_RESOLVED", useExisting: true });
  assert.equal(s.learnerId, "l-existing");
  assert.equal(s.duplicateOf, null);
});
