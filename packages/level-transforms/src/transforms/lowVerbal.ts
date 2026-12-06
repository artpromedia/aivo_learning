import type { Activity } from "@aivo/content-pack";
import { unavailableAtLevel, type LevelTransformResult } from "../types.js";

/**
 * SUPPORTED → LOW_VERBAL: the same task with subtitles and extra thinking
 * time.
 *
 *   - A scored `voice` item is unavailable at this level (`requires_speech`).
 *     Before CC1 it became a `tap` whose first accepted answer was the only
 *     correct choice and whose second accepted answer was marked wrong; an
 *     item with one accepted answer became a single always-correct button.
 *     A free-form (unscored) voice turn is kept: nothing is scored, and the
 *     learner may answer by any means the surface accepts.
 *   - Choice labels are kept as authored. Before CC1 labels over 18
 *     characters were cut to 17 plus an ellipsis, which could make two
 *     distractors identical or unreadable.
 *   - `maxOnScreenChoices` is lowered to 2 as a presentation hint; the
 *     choices themselves are not removed here.
 */
export function transformToLowVerbal(a: Activity): LevelTransformResult {
  if (a.type === "voice" && a.freeForm !== true) {
    return unavailableAtLevel(a, "LOW_VERBAL", "requires_speech");
  }

  return {
    ...a,
    adaptations: {
      ...(a.adaptations ?? {}),
      maxOnScreenChoices: Math.min(a.adaptations?.maxOnScreenChoices ?? 2, 2),
      forceSubtitles: true,
      extraThinkingTimeMs: Math.max(a.adaptations?.extraThinkingTimeMs ?? 0, 6_000),
    },
    tags: dedupe([...(a.tags ?? []).filter((t) => t !== "level:supported"), "level:low_verbal"]),
  };
}

function dedupe(xs: string[]): string[] {
  return Array.from(new Set(xs));
}
