/**
 * Golden-learner answers for lesson-shell steps, shared by the API journey
 * specs. Mirrors the server's scoring rules (`@aivo/lesson-shell` score.ts):
 * scene-backed steps are answered through the scene's own deterministic
 * answer rule (the server gives `sceneResponse` priority for ANY step kind),
 * everything else through the per-kind logic.
 *
 * SOURCE OF TRUTH: `correctAnswerFor` in
 * packages/lesson-shell/src/answer-key.ts. Every other consumer imports it;
 * this file is the one deliberate copy, because `e2e/` sits outside the pnpm
 * workspace and cannot import workspace packages. When a step kind or scene
 * answer kind is added, the canonical version fails to COMPILE — this copy
 * will not, so update it here too.
 */

type SceneAnswer =
  | { kind: "none" }
  | { kind: "choice"; options: Array<number | string>; correct: number | string }
  | { kind: "count"; target: number }
  | { kind: "placement" }
  | { kind: "echo"; pattern: number[] }
  | { kind: "goal" }
  | { kind: "range"; target: number; tolerance: number }
  | { kind: "values"; expected: Record<string, number | string> };

export interface LessonScene {
  answer: SceneAnswer;
  sources?: Array<{ label: string; category: string }>;
  zones?: Array<{ label: string; accepts: string; capacity?: number }>;
}

export interface LessonStep {
  id: string;
  kind: string;
  stage?: string;
  choices?: Array<{ t?: string; correct?: boolean }>;
  answer?: number[];
  micSeed?: string;
  moves?: number;
  scene?: LessonScene;
}

/** Greedy correct placement for topic-dialect scenes: each non-distractor
 * source goes to the first matching zone with capacity left. */
function correctPlacements(scene: LessonScene): number[] {
  const sources = scene.sources ?? [];
  const zones = scene.zones ?? [];
  const load = new Array<number>(zones.length).fill(0);
  return sources.map((source) => {
    if (source.category === "x") return -1; // distractors stay home
    const zi = zones.findIndex(
      (zone, i) => (zone.accepts === "*" || zone.accepts === source.category) && load[i] < (zone.capacity ?? 1),
    );
    if (zi >= 0) load[zi] += 1;
    return zi;
  });
}

function sceneResponseFor(scene: LessonScene): Record<string, unknown> {
  const answer = scene.answer;
  switch (answer.kind) {
    case "choice":
      return { value: answer.correct };
    case "count":
      return { value: answer.target };
    case "echo":
      return { echoed: [...answer.pattern] };
    case "goal":
      return { reachedGoal: true };
    case "range":
      return { value: answer.target };
    case "values":
      return { values: { ...answer.expected } };
    case "placement":
      return { placements: correctPlacements(scene) };
    case "none":
    default:
      return {};
  }
}

/** The correct (or accepted) response for a step, as the shell client would submit it. */
export function correctResponseFor(step: LessonStep): Record<string, unknown> {
  if (step.scene) return { sceneResponse: sceneResponseFor(step.scene) };
  switch (step.kind) {
    case "order":
    case "pads":
      return { order: [...(step.answer ?? [])] };
    case "speak":
      return { transcript: step.micSeed ?? "here is my whole answer out loud" };
    case "move":
      return { count: step.moves ?? 1 };
    default: {
      if (step.choices?.length) {
        const correct = step.choices.findIndex((c) => c.correct);
        return { choiceIndex: correct >= 0 ? correct : 0 };
      }
      return { acknowledged: true };
    }
  }
}
