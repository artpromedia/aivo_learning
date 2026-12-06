import type { Activity } from "@aivo/content-pack";
import { unavailableAtLevel, type LevelTransformResult } from "../types.js";

/**
 * LOW_VERBAL → NON_VERBAL: switch access, no expressive speech. A single
 * switch steps through at most two cells and a second activation selects.
 *
 *   - `voice` is unavailable (`requires_speech`), scored or free-form.
 *   - `drag_drop` is unavailable (`requires_dragging`) and `match` is
 *     unavailable (`requires_matching`). Before CC1 all three were recast
 *     as "Yes"/"No" with "Yes" correct whatever the content, so a learner
 *     who always tapped "Yes" scored 100% (audit CT4).
 *   - A scored `tap` or `multiple_choice` with more than two choices keeps
 *     its first correct choice and its first wrong choice, in the order the
 *     author wrote them, so the position of the correct answer comes from
 *     the content and not from this transform.
 *   - A choice item with no correct choice, or no wrong one, keeps every
 *     authored choice: there is no answer key to narrow honestly.
 *   - Adaptations: reduced motion on, at most two cells on screen.
 */
export function transformToNonVerbal(a: Activity): LevelTransformResult {
  if (a.type === "voice") return unavailableAtLevel(a, "NON_VERBAL", "requires_speech");
  if (a.type === "drag_drop") return unavailableAtLevel(a, "NON_VERBAL", "requires_dragging");
  if (a.type === "match") return unavailableAtLevel(a, "NON_VERBAL", "requires_matching");

  let choices = a.choices;
  if ((a.type === "tap" || a.type === "multiple_choice") && a.choices && a.choices.length > 2) {
    const correct = a.choices.find((c) => c.correct === true);
    const wrong = a.choices.find((c) => c.correct !== true);
    if (correct && wrong) choices = a.choices.filter((c) => c === correct || c === wrong);
  }

  return {
    ...a,
    ...(choices !== a.choices ? { choices } : {}),
    adaptations: {
      ...(a.adaptations ?? {}),
      maxOnScreenChoices: 2,
      forceSubtitles: true,
      reducedMotion: true,
      extraThinkingTimeMs: Math.max(a.adaptations?.extraThinkingTimeMs ?? 0, 8_000),
    },
    tags: dedupe([...(a.tags ?? []).filter((t) => t !== "level:low_verbal"), "level:non_verbal"]),
  };
}

function dedupe(xs: string[]): string[] {
  return Array.from(new Set(xs));
}
