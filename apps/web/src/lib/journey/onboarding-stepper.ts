/**
 * Brain-stage stepper model.
 *
 * The onboarding Brain pages drew a six-step ladder with `done` hard-coded for
 * everything behind the current page. That is a completion claim no client is
 * entitled to make: a guardian who deep-links into /onboarding/brain-review
 * with an unfinished parent assessment saw a ✓ beside "Assessment".
 *
 * This module derives the two claimable steps from the canonical projection
 * and leaves the rest honest:
 *
 *   assessment → projection stage `parent_assessment`
 *   baseline   → projection stage `baseline`
 *   review / consent / build / ready → the local page position, because the
 *     projection models none of them; they are `active`, `visited` or `todo`,
 *     never `done`.
 *
 * A missing or failed projection degrades every claimable step to `visited` —
 * "you passed here, nobody confirmed it" — rather than to a ✓ or to a
 * misleading `todo`.
 *
 * PURE. Shared with apps/mobile through the `@/` alias.
 */
import type { AdaptiveOnboardingProjectionV1 } from "@/lib/api/onboarding-projection";
import type { StepState } from "@/components/onboarding/Stepper";

/** The six labels the Brain pages render, in order. */
export const BRAIN_STEPS = ["assessment", "baseline", "review", "consent", "build", "ready"] as const;
export type BrainStep = (typeof BRAIN_STEPS)[number];

/** Which projection stage, if any, can mark each step complete. */
const STAGE_FOR_STEP: Partial<Record<BrainStep, string>> = {
  assessment: "parent_assessment",
  baseline: "baseline",
};

export function brainStepStates(
  current: BrainStep,
  projection: AdaptiveOnboardingProjectionV1 | null,
): Record<BrainStep, StepState> {
  const currentIndex = BRAIN_STEPS.indexOf(current);
  const out = {} as Record<BrainStep, StepState>;
  for (const step of BRAIN_STEPS) {
    const index = BRAIN_STEPS.indexOf(step);
    if (index === currentIndex) {
      out[step] = "active";
      continue;
    }
    const stageId = STAGE_FOR_STEP[step];
    const stage = stageId && projection ? projection.stages.find((s) => s.id === stageId) : undefined;
    if (stage?.status === "complete") {
      out[step] = "done";
      continue;
    }
    out[step] = index < currentIndex ? "visited" : "todo";
  }
  return out;
}
