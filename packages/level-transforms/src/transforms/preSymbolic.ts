import type { Activity } from "@aivo/content-pack";
import { unavailableAtLevel, type LevelTransformResult } from "../types.js";

/** Activity types that ask for no right or wrong answer. */
const NO_ANSWER_TYPES: ReadonlySet<Activity["type"]> = new Set(["narration", "video", "audio", "draw"]);

/**
 * NON_VERBAL → PRE_SYMBOLIC: participation with observational scoring. At
 * this level we do not assume the learner can reliably choose between two
 * referents, and a substitute that teaches the same skill (an object or
 * photo choice, cause and effect, a facilitated routine) has to be
 * authored. This transform therefore serves only what is already fit:
 *
 *   - an activity that asks for no answer (narration, video, audio, draw)
 *     is presented as authored;
 *   - a `tap` or `multiple_choice` with exactly one labelled choice (a
 *     single target, cause and effect) keeps that choice and its label,
 *     with the correct flag removed;
 *   - everything else is unavailable (`needs_authored_variant`).
 *
 * Before CC1 every activity became a single "▶" button with no content,
 * whatever it taught.
 *
 * Served activities carry `score:observational`: the response is evidence
 * of engagement, never of accuracy, so no choice is marked correct.
 */
export function transformToPreSymbolic(a: Activity): LevelTransformResult {
  const singleTarget =
    (a.type === "tap" || a.type === "multiple_choice") &&
    a.choices?.length === 1 &&
    a.choices[0]!.label.trim().length > 0;
  if (!NO_ANSWER_TYPES.has(a.type) && !singleTarget) {
    return unavailableAtLevel(a, "PRE_SYMBOLIC", "needs_authored_variant");
  }

  return {
    ...a,
    ...(singleTarget ? { choices: a.choices!.map(({ correct: _correct, ...rest }) => rest) } : {}),
    expectedAnswer: undefined,
    adaptations: {
      ...(a.adaptations ?? {}),
      maxOnScreenChoices: 1,
      forceSubtitles: false,
      reducedMotion: true,
      extraThinkingTimeMs: Math.max(a.adaptations?.extraThinkingTimeMs ?? 0, 12_000),
    },
    tags: dedupe([
      ...(a.tags ?? []).filter((t) => t !== "level:non_verbal"),
      "level:pre_symbolic",
      "score:observational",
    ]),
  };
}

function dedupe(xs: string[]): string[] {
  return Array.from(new Set(xs));
}
