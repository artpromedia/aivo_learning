/**
 * lesson-shell-semantics.test.ts — the canonical lesson-shell state contract
 * (state-contract response WS1): every machine snapshot emits EXACTLY ONE
 * semantic root, the roots are distinct across states, and the welcome ↔
 * active ↔ feedback precedence mirrors TutorStage's render dispatch. This is
 * the contract .maestro/flows/learner-lesson-*.yaml assert by id — never by
 * translated copy ("Step 1 of.*" was web-only copy the mobile shell never
 * renders; run 33433327407).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  lessonShellSemanticId,
  lessonShellSemanticState,
  type LessonShellSemanticInput,
} from "../lib/lessonShellSemantics.ts";

/** Representative snapshot per canonical machine state. */
const MACHINE_STATES: Array<[string, LessonShellSemanticInput, string]> = [
  ["preparing", { status: "loading" }, "lesson-shell-preparing"],
  ["welcome", { status: "inStep", stepKind: "welcome", phase: "idle" }, "lesson-shell-welcome"],
  ["active_step", { status: "inStep", stepKind: "mcq", phase: "idle" }, "lesson-shell-active"],
  ["feedback (scored verdict)", { status: "inStep", stepKind: "mcq", phase: "right", awaitingNext: true }, "lesson-shell-feedback"],
  ["feedback (wrong, retry showing)", { status: "inStep", stepKind: "guided", phase: "wrong" }, "lesson-shell-feedback"],
  ["paused (break overlay)", { status: "inStep", stepKind: "mcq", phase: "idle", onBreak: true }, "lesson-shell-paused"],
  ["resume offer", { status: "resumeOffer" }, "lesson-shell-resume"],
  ["completing (durable write in flight)", { status: "saving" }, "lesson-shell-completing"],
  ["completed (server-confirmed)", { status: "complete" }, "lesson-shell-completed"],
  ["baseline_required", { status: "systemState", systemState: "baseline_required" }, "lesson-shell-baseline-required"],
  ["missing_brain", { status: "systemState", systemState: "missing_brain" }, "lesson-shell-missing-brain"],
  ["weekly limit gate", { status: "systemState", systemState: "weekly_limit_reached" }, "lesson-shell-weekly-limit-reached"],
  ["recoverable_error (prepare)", { status: "error", errorCode: "prepare" }, "lesson-shell-error-prepare"],
  ["recoverable_error (answer)", { status: "error", errorCode: "answer" }, "lesson-shell-error-answer"],
  ["terminal completion error", { status: "completeError" }, "lesson-shell-error-complete"],
];

test("each machine state emits exactly one semantic root, with the contracted id", () => {
  for (const [name, input, expected] of MACHINE_STATES) {
    const id = lessonShellSemanticId(input);
    assert.equal(id, expected, `${name}: expected ${expected}, got ${id}`);
    // Exactly ONE root: the derivation is a total function returning a single
    // id — assert the shape so a refactor to an id LIST fails here.
    assert.equal(typeof id, "string");
    assert.match(id, /^lesson-shell-[a-z0-9-]+$/, `${name}: id must be a stable hyphenated identifier`);
  }
});

test("distinct machine states never collide on one root (except deliberate aliases)", () => {
  const ids = MACHINE_STATES.filter(([n]) => !n.startsWith("feedback (wrong")).map(([, input]) => lessonShellSemanticId(input));
  assert.equal(new Set(ids).size, ids.length, `collision among: ${ids.join(", ")}`);
});

test("welcome ≠ active: the welcome card is NOT the active-step state (run 33433327407's exact confusion)", () => {
  const welcome = lessonShellSemanticState({ status: "inStep", stepKind: "welcome", phase: "idle" });
  const active = lessonShellSemanticState({ status: "inStep", stepKind: "teach", phase: "idle" });
  assert.equal(welcome, "welcome");
  assert.equal(active, "active");
  assert.notEqual(welcome, active);
});

test("precedence mirrors the render dispatch: break > welcome > feedback > active", () => {
  assert.equal(lessonShellSemanticState({ status: "inStep", stepKind: "mcq", phase: "right", onBreak: true }), "paused");
  assert.equal(lessonShellSemanticState({ status: "inStep", stepKind: "welcome", phase: "right" }), "welcome");
  assert.equal(lessonShellSemanticState({ status: "inStep", stepKind: "mcq", phase: "support" }), "feedback");
  assert.equal(lessonShellSemanticState({ status: "inStep", stepKind: "mcq", phase: "accepted" }), "active");
});

test("server gate states hyphenate deterministically and stay inside the id alphabet", () => {
  for (const gate of ["baseline_required", "missing_brain", "empty_curriculum", "subscription_needed", "weekly_limit_reached", "tutor_unavailable"]) {
    const id = lessonShellSemanticId({ status: "systemState", systemState: gate });
    assert.match(id, /^lesson-shell-[a-z0-9-]+$/);
    assert.ok(!id.includes("_"), `${id} leaked an underscore`);
  }
  // An absent gate value still yields exactly one honest root.
  assert.equal(lessonShellSemanticId({ status: "systemState", systemState: null }), "lesson-shell-unavailable");
});

test("error codes fold into error-<code>; a missing code defaults to prepare", () => {
  assert.equal(lessonShellSemanticId({ status: "error", errorCode: "save" }), "lesson-shell-error-save");
  assert.equal(lessonShellSemanticId({ status: "error", errorCode: null }), "lesson-shell-error-prepare");
});
