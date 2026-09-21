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
 *     through their `lessonFactRefs` "steps[i]" audit ref);
 *   - whether the learner actually reached that narration: the server-owned
 *     playback ledger (`completed`, or `progressMs` past the scene's start).
 *     A skipped or never-started explainer leaves the step independent.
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
      if (explicit) return lesson.steps.some((s) => s.id === explicit) ? { stepId: explicit, fromMs } : null;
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
 * Classify one attempt. Returns null (independent) unless the step IS the
 * narrated step and the learner's playback ledger shows the narration was
 * reached. Pure; the runtime passes the result to `applyAnswer`.
 */
export function classifyPracticeEvidence(input: {
  step: Pick<Step, "id">;
  narrated: NarratedWorkedExample | null;
  playback: Pick<LessonExplainerDescriptor["playback"], "state" | "progressMs" | "completedAt"> | null | undefined;
}): PracticeClassification | null {
  const { step, narrated, playback } = input;
  if (!narrated || narrated.stepId !== step.id || !playback) return null;
  const reached =
    playback.state === "completed" ||
    playback.completedAt != null ||
    (playback.progressMs != null && playback.progressMs >= narrated.fromMs);
  return reached ? { mode: "guided", reason: "worked_example_narrated" } : null;
}

/**
 * The step the explainer WOULD narrate for a lesson — the same selection
 * rule `composeExplainerScript` applies (first keyed guided step, else the
 * first keyed mcq). Runtimes use it to decide whether an answer needs the
 * explainer ledger looked up at all: every other step is independent by
 * construction and costs no read.
 */
export function workedExampleCandidate(lesson: Pick<Lesson, "steps">): Step | null {
  const keyed = (s: Step) => (s.choices ?? []).some((c) => c.correct);
  return (
    lesson.steps.find((s) => s.kind === "guided" && keyed(s)) ??
    lesson.steps.find((s) => s.kind === "mcq" && keyed(s)) ??
    null
  );
}
