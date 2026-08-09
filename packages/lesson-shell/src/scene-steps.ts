/**
 * SceneSpec → lesson Step adapter (Session 3): every migrated content-pack
 * scene is playable through the shell by converting it to the step kind
 * its primitive maps to (`SCENE_PRIMITIVE_TO_STEP_KIND`). The scene rides
 * along on the step so scene-aware renderers (Stage, rhythm pads, code
 * grid, ink canvas) get the full spec; correctness stays with the scene's
 * deterministic answer rule.
 */
import type { SceneSpec } from "@aivo/content-pack/scene-spec";
import { stepSchema, type LessonStage, type Step } from "./types.js";

/** Feelings check-in cards (design AllTutors `feelings` scene). */
const FEELINGS_CHOICES = [
  { t: "Sunny", e: "☀️" },
  { t: "Breezy", e: "🍃" },
  { t: "Stormy", e: "⛈️" },
  { t: "Foggy", e: "🌫️" },
];

export function sceneToStep(scene: SceneSpec, options?: { id?: string; stage?: LessonStage }): Step {
  const id = options?.id ?? `scene-${scene.sceneId}`;
  const stage = options?.stage ?? "practice";
  const base = {
    id,
    stage,
    prompt: scene.prompt,
    hints: scene.nudge ? [scene.nudge] : [],
    ...(scene.another ? { anotherWay: scene.another } : {}),
    feedbackRight: scene.win,
  };

  switch (scene.primitive) {
    case "manipulate":
      return stepSchema.parse({ ...base, kind: "manipulate", scene });
    case "order":
      return stepSchema.parse({ ...base, kind: "order", scene });
    case "pads":
      return stepSchema.parse({ ...base, kind: "pads", scene });
    case "code":
      // Code scenes ride the order contract (plan steps in sequence) and
      // render through the code-grid renderer keyed off `scene.primitive`.
      return stepSchema.parse({ ...base, kind: "order", scene });
    case "move": {
      const target = scene.answer.kind === "count" ? scene.answer.target : 1;
      return stepSchema.parse({ ...base, kind: "move", moves: Math.max(1, target), scene });
    }
    case "speak":
      return stepSchema.parse({
        ...base,
        kind: "speak",
        micSeed: scene.speech?.word ?? "",
        scene,
      });
    case "checkin":
      return stepSchema.parse({
        ...base,
        kind: "checkin",
        stage: options?.stage ?? "ready",
        // The scene's own card set wins (design weather cards); the generic
        // feelings chips remain the fallback for card-less scenes.
        choices: scene.cards?.length
          ? scene.cards.map((c) => ({ t: c.label, e: c.emoji }))
          : FEELINGS_CHOICES,
        scene,
      });
    case "ink":
      return stepSchema.parse({ ...base, kind: "ink", scene });
  }
}
