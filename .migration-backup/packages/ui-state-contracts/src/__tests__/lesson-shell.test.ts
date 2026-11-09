import { test } from "node:test";
import assert from "node:assert/strict";
import {
  LESSON_SHELL_UI_STATES,
  LESSON_IDS,
  uiStateForPrepareStatus,
  deriveLessonShellUiState,
  lessonStarted,
  stepCounterAllowed,
  announcementRole,
  type LessonSessionSnapshot,
  type PrepareStatus,
} from "../lessonShell.ts";

const snap = (over: Partial<LessonSessionSnapshot>): LessonSessionSnapshot => ({
  status: "inStep",
  systemState: null,
  stepKind: "teach",
  phase: "idle",
  awaitingNext: false,
  onBreak: false,
  online: true,
  errorCode: null,
  ...over,
});

test("every prepare status maps to a UI state, and gates keep the kebab of their status", () => {
  const statuses: PrepareStatus[] = [
    "ready", "resume", "baseline_required", "missing_brain", "empty_curriculum",
    "subscription_needed", "weekly_limit_reached", "tutor_unavailable",
    "learner_inactive", "content_variant_unavailable", "support_unavailable",
    "placement_deferred",
  ];
  const expected: Record<PrepareStatus, string> = {
    ready: "welcome",
    resume: "welcome",
    baseline_required: "baseline-required",
    missing_brain: "profile-missing",
    empty_curriculum: "empty-curriculum",
    subscription_needed: "subscription-needed",
    weekly_limit_reached: "weekly-limit-reached",
    tutor_unavailable: "service-unavailable",
    learner_inactive: "learner-inactive",
    content_variant_unavailable: "service-unavailable",
    support_unavailable: "service-unavailable",
    // A served lesson (placement deferred), never a gate card.
    placement_deferred: "welcome",
  };
  for (const s of statuses) {
    const ui = uiStateForPrepareStatus(s);
    assert.equal(ui, expected[s]);
    assert.ok((LESSON_SHELL_UI_STATES as readonly string[]).includes(ui));
  }
});

test("Invariant W1 — the counter is impossible before the lesson starts", () => {
  // welcome IS step 0: not started, whatever the phase says.
  const welcome = snap({ stepKind: "welcome" });
  assert.equal(deriveLessonShellUiState(welcome), "welcome");
  assert.equal(lessonStarted(welcome), false);
  assert.equal(stepCounterAllowed(lessonStarted(welcome), "welcome"), false);
  // pre-prepare and gate states can never show it either.
  for (const status of ["loading", "systemState", "resumeOffer"] as const) {
    const m = snap({ status, systemState: status === "systemState" ? "baseline_required" : null });
    assert.equal(lessonStarted(m), false);
  }
  // once past welcome the counter is allowed exactly in the in-context states.
  const active = snap({ stepKind: "mcq" });
  assert.equal(lessonStarted(active), true);
  for (const s of LESSON_SHELL_UI_STATES) {
    const allowed = stepCounterAllowed(true, s);
    const shouldAllow = ["step", "feedback", "reflection", "speech", "movement", "reconnecting", "error-recoverable"].includes(s);
    assert.equal(allowed, shouldAllow, `counter in ${s}`);
  }
});

test("interaction modes get their own semantic state; feedback wins over kind", () => {
  assert.equal(deriveLessonShellUiState(snap({ stepKind: "speak" })), "speech");
  assert.equal(deriveLessonShellUiState(snap({ stepKind: "move" })), "movement");
  assert.equal(deriveLessonShellUiState(snap({ stepKind: "reflect" })), "reflection");
  assert.equal(deriveLessonShellUiState(snap({ stepKind: "exit" })), "reflection");
  assert.equal(deriveLessonShellUiState(snap({ stepKind: "mcq" })), "step");
  // a scored phase or awaitingNext puts the surface in feedback even mid-kind
  assert.equal(deriveLessonShellUiState(snap({ stepKind: "speak", phase: "right" })), "feedback");
  assert.equal(deriveLessonShellUiState(snap({ stepKind: "mcq", awaitingNext: true })), "feedback");
  // accepted (welcome verdicts) is NOT feedback
  assert.equal(deriveLessonShellUiState(snap({ stepKind: "mcq", phase: "accepted" })), "step");
});

test("pause beats everything in-step; transport loss is reconnecting, not a swap", () => {
  assert.equal(deriveLessonShellUiState(snap({ onBreak: true, stepKind: "speak" })), "paused");
  assert.equal(deriveLessonShellUiState(snap({ online: false })), "reconnecting");
  // …but welcome stays welcome (nothing mid-flight to protect yet)
  assert.equal(deriveLessonShellUiState(snap({ online: false, stepKind: "welcome" })), "welcome");
  // and a round-trip restores the prior state exactly (acceptance S1.3)
  const before = deriveLessonShellUiState(snap({ stepKind: "mcq" }));
  const during = deriveLessonShellUiState(snap({ stepKind: "mcq", online: false }));
  const after = deriveLessonShellUiState(snap({ stepKind: "mcq", online: true }));
  assert.deepEqual([before, during, after], ["step", "reconnecting", "step"]);
});

test("errors split honestly: prepare→service gate, posts→recoverable, offline-at-prepare→offline", () => {
  assert.equal(deriveLessonShellUiState(snap({ status: "error", errorCode: "prepare" })), "service-unavailable");
  assert.equal(deriveLessonShellUiState(snap({ status: "error", errorCode: "answer" })), "error-recoverable");
  assert.equal(deriveLessonShellUiState(snap({ status: "error", errorCode: "save" })), "error-recoverable");
  assert.equal(deriveLessonShellUiState(snap({ status: "error", errorCode: "prepare", online: false })), "offline");
  assert.equal(deriveLessonShellUiState(snap({ status: "loading", online: false })), "offline");
  assert.equal(deriveLessonShellUiState(snap({ status: "error", errorTerminal: true })), "error-terminal");
  assert.equal(deriveLessonShellUiState(snap({ status: "completeError" })), "error-recoverable");
  // in-step post failures keep the step (status stays inStep on both platforms)
  assert.equal(deriveLessonShellUiState(snap({ errorCode: "answer" })), "error-recoverable");
  assert.equal(deriveLessonShellUiState(snap({ errorCode: "save", stepKind: "speak" })), "error-recoverable");
});

test("lifecycle states map one-to-one", () => {
  assert.equal(deriveLessonShellUiState(snap({ status: "loading" })), "preparing");
  assert.equal(deriveLessonShellUiState(snap({ status: "resumeOffer" })), "welcome");
  assert.equal(deriveLessonShellUiState(snap({ status: "saving" })), "completing");
  assert.equal(deriveLessonShellUiState(snap({ status: "complete" })), "completed");
  assert.equal(
    deriveLessonShellUiState(snap({ status: "systemState", systemState: "weekly_limit_reached" })),
    "weekly-limit-reached",
  );
});

test("announcement roles cover every state and terminal is the only assertive one", () => {
  for (const s of LESSON_SHELL_UI_STATES) {
    const role = announcementRole(s); // throws-free total coverage
    if (s === "error-terminal") assert.equal(role, "alert-assertive");
    else assert.notEqual(role, "alert-assertive");
  }
});

test("the id registry is kebab-case, copy-free, and roots derive from state names", () => {
  for (const [key, value] of Object.entries(LESSON_IDS)) {
    if (typeof value === "function") continue;
    assert.match(value, /^[a-z0-9]+(-[a-z0-9]+)*$/, `${key} must be kebab-case`);
    assert.ok(!/\s/.test(value), `${key} must not contain copy`);
  }
  for (const s of LESSON_SHELL_UI_STATES) {
    assert.equal(LESSON_IDS.rootFor(s), `lesson-root-${s}`);
  }
});
