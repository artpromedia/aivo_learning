import { test } from "node:test";
import assert from "node:assert/strict";
import {
  lessonShellSemanticState,
  lessonShellSemanticId,
  lessonShellCounterAllowed,
  type LessonShellSemanticInput,
} from "../lib/lessonShellSemantics.ts";
// The canonical contract this module must mirror byte-for-byte. The mobile
// app consumes workspace packages by babel/metro alias (never bare npm deps),
// so — exactly like recovery-kind-parity — equivalence is enforced HERE, over
// the entire input space, instead of by a runtime import.
import {
  deriveLessonShellUiState,
  lessonStarted,
  stepCounterAllowed,
  LESSON_SHELL_UI_STATES,
  type LessonSessionSnapshot,
} from "../../../../packages/ui-state-contracts/src/lessonShell.ts";

const STATUSES = [
  "loading",
  "systemState",
  "resumeOffer",
  "inStep",
  "saving",
  "complete",
  "completeError",
  "error",
] as const;
const SYSTEM_STATES = [
  null,
  "baseline_required",
  "missing_brain",
  "empty_curriculum",
  "subscription_needed",
  "weekly_limit_reached",
  "tutor_unavailable",
  "learner_inactive",
  "content_variant_unavailable",
] as const;
const STEP_KINDS = [null, "welcome", "teach", "mcq", "speak", "move", "reflect", "exit", "intake", "order"] as const;
const PHASES = ["idle", "right", "wrong", "support", "accepted"] as const;
const ERROR_CODES = [null, "prepare", "answer", "save"] as const;
const BOOLS = [false, true] as const;

function* inputSpace(): Generator<LessonShellSemanticInput> {
  for (const status of STATUSES)
    for (const systemState of SYSTEM_STATES)
      for (const stepKind of STEP_KINDS)
        for (const phase of PHASES)
          for (const awaitingNext of BOOLS)
            for (const onBreak of BOOLS)
              for (const online of BOOLS)
                for (const errorCode of ERROR_CODES)
                  yield { status, systemState, stepKind, phase, awaitingNext, onBreak, online, errorCode };
}

test("PARITY: the mobile derivation is byte-identical to @aivo/ui-state-contracts over the whole input space", () => {
  let checked = 0;
  for (const input of inputSpace()) {
    const snapshot: LessonSessionSnapshot = {
      status: input.status,
      systemState: (input.systemState ?? null) as LessonSessionSnapshot["systemState"],
      stepKind: input.stepKind ?? null,
      phase: (input.phase ?? "idle") as LessonSessionSnapshot["phase"],
      awaitingNext: !!input.awaitingNext,
      onBreak: !!input.onBreak,
      online: input.online ?? true,
      errorCode: (input.errorCode ?? null) as LessonSessionSnapshot["errorCode"],
    };
    const mobile = lessonShellSemanticState(input);
    const canonical = deriveLessonShellUiState(snapshot);
    assert.equal(mobile, canonical, `state diverged for ${JSON.stringify(input)}`);
    assert.equal(
      lessonShellCounterAllowed(input),
      stepCounterAllowed(lessonStarted(snapshot), canonical),
      `counter rule diverged for ${JSON.stringify(input)}`,
    );
    checked++;
  }
  assert.ok(checked > 40_000, `input space unexpectedly small (${checked})`);
});

test("every emitted state is a member of the canonical union, and ids carry the lesson-root prefix", () => {
  const canonical = new Set<string>(LESSON_SHELL_UI_STATES);
  for (const input of inputSpace()) {
    const state = lessonShellSemanticState(input);
    assert.ok(canonical.has(state), `${state} is not a doc-02 state`);
    assert.equal(lessonShellSemanticId(input), `lesson-root-${state}`);
  }
});

test("the lifecycle spine: welcome → step → feedback → completing → completed", () => {
  const base: LessonShellSemanticInput = { status: "inStep", stepKind: "welcome", phase: "idle" };
  assert.equal(lessonShellSemanticState(base), "welcome");
  assert.equal(lessonShellSemanticState({ ...base, stepKind: "mcq" }), "step");
  assert.equal(lessonShellSemanticState({ ...base, stepKind: "mcq", awaitingNext: true }), "feedback");
  assert.equal(lessonShellSemanticState({ status: "saving" }), "completing");
  assert.equal(lessonShellSemanticState({ status: "complete" }), "completed");
});

test("interaction modes: speak → speech, move → movement, reflect/exit → reflection", () => {
  const step = (stepKind: string) => lessonShellSemanticState({ status: "inStep", stepKind, phase: "idle" });
  assert.equal(step("speak"), "speech");
  assert.equal(step("move"), "movement");
  assert.equal(step("reflect"), "reflection");
  assert.equal(step("exit"), "reflection");
  assert.equal(step("teach"), "step");
});

test("Invariant W1: no counter on welcome / gates / preparing; counter in the in-context states after start", () => {
  assert.equal(lessonShellCounterAllowed({ status: "inStep", stepKind: "welcome" }), false);
  assert.equal(lessonShellCounterAllowed({ status: "loading" }), false);
  assert.equal(lessonShellCounterAllowed({ status: "systemState", systemState: "baseline_required" }), false);
  assert.equal(lessonShellCounterAllowed({ status: "resumeOffer" }), false);
  assert.equal(lessonShellCounterAllowed({ status: "inStep", stepKind: "mcq" }), true);
  assert.equal(lessonShellCounterAllowed({ status: "inStep", stepKind: "mcq", awaitingNext: true }), true);
  assert.equal(lessonShellCounterAllowed({ status: "inStep", stepKind: "mcq", online: false }), true); // reconnecting keeps context
  assert.equal(lessonShellCounterAllowed({ status: "inStep", stepKind: "mcq", onBreak: true }), false); // hidden under the overlay
  assert.equal(lessonShellCounterAllowed({ status: "complete" }), false);
});

test("honest failure split: prepare gate vs recoverable posts vs offline vs transport loss", () => {
  assert.equal(lessonShellSemanticState({ status: "error", errorCode: "prepare" }), "service-unavailable");
  assert.equal(lessonShellSemanticState({ status: "error", errorCode: "answer" }), "error-recoverable");
  assert.equal(lessonShellSemanticState({ status: "error", errorCode: "prepare", online: false }), "offline");
  assert.equal(lessonShellSemanticState({ status: "loading", online: false }), "offline");
  assert.equal(lessonShellSemanticState({ status: "completeError" }), "error-recoverable");
  assert.equal(lessonShellSemanticState({ status: "inStep", stepKind: "mcq", errorCode: "answer" }), "error-recoverable");
  assert.equal(lessonShellSemanticState({ status: "inStep", stepKind: "mcq", online: false }), "reconnecting");
  // …and a round-trip restores the exact prior state (acceptance S1.3).
  assert.equal(lessonShellSemanticState({ status: "inStep", stepKind: "mcq", online: true }), "step");
});

test("exactly one root per snapshot — the id is a pure function of the machine state", () => {
  const a: LessonShellSemanticInput = { status: "inStep", stepKind: "mcq", phase: "idle" };
  assert.equal(lessonShellSemanticId(a), lessonShellSemanticId({ ...a }));
});
