/**
 * Vetted SceneSpec seeds. Every entry is validated at module load — an
 * invalid seed fails loudly at import time, mirroring the content-pack
 * seed registry. These are the fallback scenes the Session-4 agent
 * boundary serves when an authored scene fails validation twice
 * (`design_handoff_learner_stage/sessions/claude-code-04-agent-wiring.md` §1).
 */
import { validateSceneSpec, type SceneSpec } from "../scene-spec.js";
import addWithin5Space01 from "./fixtures/add-within-5-space-01.json" with { type: "json" };
import addWithin5Space02 from "./fixtures/add-within-5-space-02.json" with { type: "json" };
import { ALL_TUTORS_SCENE_INPUTS } from "./all-tutors.js";
import { BAND_SCENE_INPUTS } from "./band.js";

function seed(candidate: unknown, name: string): SceneSpec {
  const result = validateSceneSpec(candidate);
  if (!result.ok || !result.scene) {
    throw new Error(`scene seed ${name} is invalid:\n${result.issues.join("\n")}`);
  }
  return result.scene;
}

/** The 31 migrated AllTutors topic scenes (design copy verbatim). */
export const ALL_TUTORS_SCENES: readonly SceneSpec[] = ALL_TUTORS_SCENE_INPUTS.map((input) =>
  seed(input, (input as { sceneId?: string }).sceneId ?? "all-tutors"),
);

/** The six flagship band-interface scenes (Curriculum design file). */
export const BAND_SCENES: readonly SceneSpec[] = BAND_SCENE_INPUTS.map((input) =>
  seed(input, (input as { sceneId?: string }).sceneId ?? "band"),
);

export const SEED_SCENES: readonly SceneSpec[] = [
  seed(addWithin5Space01, "add-within-5-space-01"),
  seed(addWithin5Space02, "add-within-5-space-02"),
  ...ALL_TUTORS_SCENES,
  ...BAND_SCENES,
];

export function getSeedScene(sceneId: string): SceneSpec | null {
  return SEED_SCENES.find((s) => s.sceneId === sceneId) ?? null;
}

/**
 * Deterministic fallback lookup for the agent boundary: exact
 * (skill, theme) match first, then same skill any theme, then same tutor.
 * Returns null when nothing vetted covers the request — the caller keeps
 * the session alive with authored lesson content instead.
 */
export function findFallbackScene(query: {
  skill: string;
  theme?: string;
  tutor?: string;
}): SceneSpec | null {
  const bySkillTheme = SEED_SCENES.find(
    (s) => s.skill === query.skill && (!query.theme || s.theme === query.theme),
  );
  if (bySkillTheme) return bySkillTheme;
  const bySkill = SEED_SCENES.find((s) => s.skill === query.skill);
  if (bySkill) return bySkill;
  if (query.tutor) {
    const byTutor = SEED_SCENES.find((s) => s.tutor === query.tutor);
    if (byTutor) return byTutor;
  }
  return null;
}
