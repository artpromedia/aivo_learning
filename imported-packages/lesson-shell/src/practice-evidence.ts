/**
 * Practice-evidence classification (C03; remediation ledger A06 slice 2).
 *
 * The pre-lesson explainer (`@aivo/lesson-media` `composeExplainerScript`)
 * narrates the first keyed guided/mcq step as a worked example — "The
 * answer: …" — and the very same step is graded a few minutes later. An
 * answer taught explicitly before the activity cannot count as a fresh
 * INDEPENDENT assessment of that same keyed item.
 *
 * This module is the one place that decides, from durable server state
 * only, whether an attempt is guided practice:
 *
 *   - which step was narrated: the explainer script's `worked_example`
 *     scene says so (`narratedStepId`; older stored scripts are read
 *     through their `lessonFactRefs` "steps[i]" audit ref). The script is
 *     part of the prepare payload, so the moment a session was served a
 *     script narrating this step, the step's key was on the learner's
 *     device — the attempt is GUIDED whatever the client later reports;
 *   - how much the server can add about delivery: the server-owned playback
 *     ledger (`completed`, or `progressMs` past the scene's start) upgrades
 *     the reason from `worked_example_served` to `worked_example_narrated`.
 *     The ledger is written from client-posted events, so it may only ever
 *     strengthen the classification, never weaken it: no events, an early
 *     skip or a closed tab cannot turn the narrated item back into fresh
 *     independent evidence.
 *
 * A session that was never served an explainer (feature off, no assignment)
 * has no narrated step and every attempt stays independent.
 *
 * The classification follows the ITEM, not the step id (fix-3): when the
 * narrated step is a check that fails into the ADAPT/RETEACH branch, the
 * branch re-asks the very same keyed item as `<id>~recheck` (and rehearses
 * it as `<id>~reteach-guided`). Those derived steps carry the narrated key
 * too, so their passes are guided as well — the reteach ledger records the
 * recheck as passed WITH the worked-example scaffold, never "independently".
 *
 * The verdict itself does not change (the ladder credit is what it is); the
 * outcome is TAGGED `practice: "guided"` so the session summary counts it
 * under `independent.supported`, adult surfaces list `worked_example` among
 * the scaffolds, and the mastery observation is emitted as supported.
 */
import type { LessonExplainerDescriptor } from "@aivo/lesson-media";
import type { Lesson, PracticeGuidedReason, Step } from "./types.js";

/** Where the narrated step lives on the explainer timeline. */
export interface NarratedWorkedExample {
  stepId: string;
  /** Timeline offset (ms) at which the worked-example scene starts. */
  fromMs: number;
}

const FACT_REF = /^steps\[(\d+)\]$/;

/**
 * The step the explainer's worked example narrated, or null when the script
 * has none (code-trace worked examples narrate an order step's run line,
 * never a keyed choice, and carry no `narratedStepId`).
 */
export function narratedWorkedExample(
  explainer: Pick<LessonExplainerDescriptor, "script"> | null | undefined,
  lesson: Pick<Lesson, "steps">,
): NarratedWorkedExample | null {
  const scenes = explainer?.script?.scenes;
  if (!scenes?.length) return null;
  let fromMs = 0;
  for (const scene of scenes) {
    if (scene.kind === "worked_example") {
      const explicit = scene.narratedStepId;
      // The narrated step, or (after a reteach branch replaced the tail of
      // the lesson) one of the steps derived from it, is in the lesson.
      if (explicit) return lesson.steps.some((s) => isNarratedItem(s.id, explicit)) ? { stepId: explicit, fromMs } : null;
      // Older stored scripts: the audit ref names the step index.
      const ref = scene.lessonFactRefs.find((r) => FACT_REF.test(r));
      const index = ref ? Number(FACT_REF.exec(ref)![1]) : -1;
      const step = index >= 0 ? lesson.steps[index] : undefined;
      // Only a KEYED choice step was ever narrated as "The answer: …".
      if (!step || !(step.choices ?? []).some((c) => c.correct)) return null;
      return { stepId: step.id, fromMs };
    }
    fromMs += scene.durationMs;
  }
  return null;
}

export interface PracticeClassification {
  mode: "guided";
  reason: PracticeGuidedReason;
}

/**
 * Whether `stepId` is the narrated item: the narrated step itself, or a step
 * the ADAPT/RETEACH branch derived from it under a fresh id
 * (`<id>~recheck` — a verbatim copy of the failed check, same prompt, same
 * keyed choices — and `<id>~reteach-guided`, its guided rehearsal). The
 * branch's `~reteach-teach` step is ungraded and has no key, so tagging it
 * is harmless; the KEYED-step gate below is what the runtimes apply first.
 */
export function isNarratedItem(stepId: string, narratedStepId: string): boolean {
  return stepId === narratedStepId || stepId.startsWith(`${narratedStepId}~`);
}

/**
 * The cheap gate BOTH runtimes apply before reading the explainer for an
 * answer: only a KEYED choice step can be the narrated item or a step
 * derived from it (the composer narrates "The answer: …" for keyed
 * guided/mcq steps only; the reteach branch copies that step's choices).
 * Every other step is independent by construction and costs no read.
 * Unlike `workedExampleCandidate(lesson)`, this does not depend on the
 * lesson's current step list — after a reteach branch the first keyed
 * guided step is the inserted rehearsal, not the narrated item.
 */
export function mayBeNarratedItem(step: Pick<Step, "choices">): boolean {
  return (step.choices ?? []).some((c) => c.correct);
}

/**
 * Classify one attempt. Returns null (independent) unless the step IS the
 * item a served explainer script narrated (the narrated step or a reteach
 * step derived from it — see `isNarratedItem`); then it is guided, with the
 * reason `worked_example_narrated` when the server-owned playback ledger
 * shows the narration was reached and `worked_example_served` otherwise
 * (the key was served; the client's silence or an early skip is not proof
 * it was never heard). Pure; the runtime passes the result to `applyAnswer`.
 */
export function classifyPracticeEvidence(input: {
  step: Pick<Step, "id">;
  narrated: NarratedWorkedExample | null;
  playback: Pick<LessonExplainerDescriptor["playback"], "state" | "progressMs" | "completedAt"> | null | undefined;
}): PracticeClassification | null {
  const { step, narrated, playback } = input;
  if (!narrated || !isNarratedItem(step.id, narrated.stepId)) return null;
  const reached =
    !!playback &&
    (playback.state === "completed" ||
      playback.completedAt != null ||
      (playback.progressMs != null && playback.progressMs >= narrated.fromMs));
  return { mode: "guided", reason: reached ? "worked_example_narrated" : "worked_example_served" };
}

/**
 * The step the explainer WOULD narrate for an AUTHORED lesson — the same
 * selection rule `composeExplainerScript` applies (first keyed guided step,
 * else the first keyed mcq). A composer mirror for tests and tooling; the
 * runtimes gate on `mayBeNarratedItem` + the stored script's
 * `narratedStepId` instead, because after a reteach branch the lesson's
 * first keyed guided step is the inserted `~reteach-guided` rehearsal, not
 * the item that was narrated.
 */
export function workedExampleCandidate(lesson: Pick<Lesson, "steps">): Step | null {
  const keyed = (s: Step) => (s.choices ?? []).some((c) => c.correct);
  return (
    lesson.steps.find((s) => s.kind === "guided" && keyed(s)) ??
    lesson.steps.find((s) => s.kind === "mcq" && keyed(s)) ??
    null
  );
}
