/**
 * Contract tests for the baseline-readiness notification classifier
 * (ADR 0014; design doc 11).
 *
 * These pin the "no notification claims a state the projection doesn't show"
 * rule: parent pings fire only on (a) canStart flipping true, (b) a
 * decision-requiring blocker family, or (c) a requirement-grade canonical
 * completion — never on partial saves, never on ordinary still-waiting
 * recomputes.
 *
 * Pure (no DB / no Postmark), so they always run under `node --test`.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BASELINE_READINESS_BLOCKER_CODES,
  BASELINE_READINESS_DECISION_CODES,
} from "@aivo/events";
import { resolveNotificationDestination } from "../src/lib/notification-destination.js";
import { readinessEventKind, readinessPath } from "../src/routes/baseline-readiness-notifications.ts";

test("readiness notification links resolve to the learner readiness destination", () => {
  const destination = resolveNotificationDestination({
    link: readinessPath("L1"),
    learnerId: "L1",
  });

  assert.equal(destination.kind, "learner");
  assert.equal(destination.path, "/parent/learners/L1/readiness");
  assert.equal(destination.learnerId, "L1");
});

test("readiness_changed with canStart=true → ready", () => {
  assert.equal(
    readinessEventKind("baseline.readiness_changed", { canStart: true, blockerCodes: [] }),
    "ready",
  );
});

test("readiness_changed still waiting (ordinary blockers) → skip (no nag)", () => {
  assert.equal(
    readinessEventKind("baseline.readiness_changed", {
      canStart: false,
      blockerCodes: ["teacher_assessment_not_canonically_completed"],
    }),
    "skip",
  );
});

test("decision-family blockers → needs_decision (the PRODUCER's exact codes)", () => {
  // These are the codes assessment-svc's readiness resolver actually emits
  // (BASELINE_READINESS_DECISION_CODES in @aivo/events). The previous list
  // here pinned a hand-written vocabulary the producer never used, so the
  // "needs your decision" notification never sent (BD-1 item 3).
  for (const code of BASELINE_READINESS_DECISION_CODES) {
    assert.equal(
      readinessEventKind("baseline.readiness_changed", { canStart: false, blockerCodes: [code] }),
      "needs_decision",
      `code ${code} should demand a parent decision`,
    );
  }
});

test("non-decision producer codes (waiting / consent / document) → skip (no nag)", () => {
  for (const code of [
    BASELINE_READINESS_BLOCKER_CODES.notInvited,
    BASELINE_READINESS_BLOCKER_CODES.invitePending,
    BASELINE_READINESS_BLOCKER_CODES.assessmentIncomplete,
    BASELINE_READINESS_BLOCKER_CODES.documentMissing,
    BASELINE_READINESS_BLOCKER_CODES.guardianConsent,
  ]) {
    assert.equal(
      readinessEventKind("baseline.readiness_changed", { canStart: false, blockerCodes: [code] }),
      "skip",
      `code ${code} is not a parent decision`,
    );
  }
});

test("the legacy hand-copied codes no longer classify (they were never emitted)", () => {
  for (const code of [
    "member_declined",
    "invitation_expired",
    "relationship_revoked",
    "relationship_suspended",
    "evidence_invalidated",
    "requirement:member_declined",
    "member_declined:teacher",
  ]) {
    assert.equal(
      readinessEventKind("baseline.readiness_changed", { canStart: false, blockerCodes: [code] }),
      "skip",
      `legacy code ${code} must not match (exact producer codes only)`,
    );
  }
});

test("canonical completion pings only at requirement grade", () => {
  assert.equal(
    readinessEventKind("assessment.canonical_completed", { requirementGrade: true }),
    "evidence_confirmed",
  );
  assert.equal(
    readinessEventKind("assessment.canonical_completed", { requirementGrade: false }),
    "skip",
  );
  assert.equal(readinessEventKind("assessment.canonical_completed", {}), "skip");
});

test("unrelated event types are skipped", () => {
  assert.equal(readinessEventKind("assessment.draft_saved", {}), "skip");
  assert.equal(readinessEventKind("baseline.requirements_changed", { canStart: true }), "skip");
});

test("malformed blockerCodes never throw and never notify", () => {
  assert.equal(
    readinessEventKind("baseline.readiness_changed", {
      canStart: false,
      blockerCodes: [42, null, { nope: true }],
    }),
    "skip",
  );
  assert.equal(
    readinessEventKind("baseline.readiness_changed", { canStart: false }),
    "skip",
  );
});
