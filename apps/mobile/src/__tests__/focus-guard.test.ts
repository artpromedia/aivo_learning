/**
 * Lesson Focus Guard decision tests (Phase 13): every intercepted intent
 * kind is blocked while a session is protected; the accessibility/support
 * allowlist, the protected activity's own screens and the recovery surface
 * always pass; recovery ordering holds routed intents; and an idle session
 * intercepts nothing.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  evaluateFocusNavAttempt,
  FOCUS_ALWAYS_ALLOWED_SCREENS,
  sessionScreensFor,
  type FocusNavAttempt,
} from "../focus/focusGuard.ts";
import { FOCUS_SESSION_PROTECTED_STATES } from "../focus/contract.ts";

const protectedCtx = {
  sessionState: "active" as const,
  sessionType: "tutor_lesson" as const,
  recoveryPending: false,
};

test("idle/none states intercept nothing", () => {
  for (const kind of [
    "navigate",
    "back",
    "deep_link",
    "push_route",
    "external_link",
    "role_switch",
    "logout",
    "session_expiry",
    "relaunch_route",
  ] as const) {
    const decision = evaluateFocusNavAttempt(
      { kind, targetScreen: "home" },
      { sessionState: "idle", sessionType: null, recoveryPending: false },
    );
    assert.equal(decision.allow, true, `${kind} must pass when idle`);
  }
});

test("every protected state blocks leaving the activity", () => {
  for (const state of FOCUS_SESSION_PROTECTED_STATES) {
    const decision = evaluateFocusNavAttempt(
      { kind: "navigate", targetScreen: "home" },
      { sessionState: state, sessionType: "tutor_lesson", recoveryPending: false },
    );
    assert.equal(decision.allow, false, `${state} must block navigation to home`);
  }
});

test("each intercepted intent kind is blocked while protected", () => {
  const attempts: FocusNavAttempt[] = [
    { kind: "navigate", targetScreen: "home" },
    { kind: "navigate", targetScreen: "settings" },
    { kind: "navigate", targetScreen: "billing" },
    { kind: "back", targetScreen: "tutors" },
    { kind: "deep_link", targetScreen: "quizzes" },
    { kind: "push_route", targetScreen: "messages" },
    { kind: "external_link", targetScreen: null, url: "https://example.com" },
    { kind: "role_switch", targetScreen: null },
    { kind: "logout", targetScreen: null },
    { kind: "session_expiry", targetScreen: null },
    { kind: "relaunch_route", targetScreen: "homework" },
  ];
  for (const attempt of attempts) {
    const decision = evaluateFocusNavAttempt(attempt, protectedCtx);
    assert.equal(decision.allow, false, `${attempt.kind}→${attempt.targetScreen} must block`);
    if (!decision.allow) {
      assert.equal(decision.reason, "protected_session");
      assert.deepEqual(decision.attempt, attempt, "blocked event carries the attempted intent");
    }
  }
});

test("accessibility, regulation and recovery destinations are never blocked", () => {
  for (const screen of ["surfaces", "calm", "special-needs", "link-recovery"]) {
    assert.ok(FOCUS_ALWAYS_ALLOWED_SCREENS.has(screen), `${screen} in the allowlist`);
    const decision = evaluateFocusNavAttempt(
      { kind: "navigate", targetScreen: screen },
      protectedCtx,
    );
    assert.equal(decision.allow, true, `${screen} must always pass (accessibility invariant)`);
  }
});

test("the protected activity's own screens stay reachable (incl. verified completion)", () => {
  for (const screen of ["stage", "tutor", "complete"]) {
    const decision = evaluateFocusNavAttempt(
      { kind: "navigate", targetScreen: screen },
      protectedCtx,
    );
    assert.equal(decision.allow, true, `${screen} is the protected activity`);
  }
  // Homework sessions may hand off into the tutor stage.
  const handoff = evaluateFocusNavAttempt(
    { kind: "navigate", targetScreen: "stage" },
    { sessionState: "active", sessionType: "homework", recoveryPending: false },
  );
  assert.equal(handoff.allow, true);
  // …but a quiz session cannot wander into homework.
  const wander = evaluateFocusNavAttempt(
    { kind: "navigate", targetScreen: "homework-session" },
    { sessionState: "active", sessionType: "quiz", recoveryPending: false },
  );
  assert.equal(wander.allow, false);
});

test("attempts with no target fail closed while protected", () => {
  const decision = evaluateFocusNavAttempt({ kind: "navigate", targetScreen: null }, protectedCtx);
  assert.equal(decision.allow, false);
});

test("recovery ordering: routed intents wait for re-engage, plain nav does not", () => {
  const ctx = { sessionState: "idle" as const, sessionType: null, recoveryPending: true };
  for (const kind of ["deep_link", "push_route", "relaunch_route"] as const) {
    const decision = evaluateFocusNavAttempt({ kind, targetScreen: "home" }, ctx);
    assert.equal(decision.allow, false, `${kind} must wait for recovery`);
    if (!decision.allow) assert.equal(decision.reason, "recovery_pending");
  }
  const plain = evaluateFocusNavAttempt({ kind: "navigate", targetScreen: "home" }, ctx);
  assert.equal(plain.allow, true, "plain in-app navigation is not a routed intent");
});

test("session screens mapping covers every protected session type", () => {
  assert.ok(sessionScreensFor("tutor_lesson").has("stage"));
  assert.ok(sessionScreensFor("tutor_homework").has("stage"));
  assert.ok(sessionScreensFor("homework").has("homework-session"));
  assert.ok(sessionScreensFor("quiz").has("quizzes"));
  assert.ok(sessionScreensFor("baseline_assessment").has("onboarding"));
  assert.ok(sessionScreensFor("assessment").has("assessment"));
  assert.equal(sessionScreensFor(null).size, 0);
});
