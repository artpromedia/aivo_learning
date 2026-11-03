/**
 * Vetted SceneSpec seeds. Every entry is validated at module load — an
 * invalid seed fails loudly at import time, mirroring the content-pack
 * seed registry. These are the fallback scenes the Session-4 agent
 * boundary serves when an authored scene fails validation twice
 * (`design_handoff_learner_stage/sessions/claude-code-04-agent-wiring.md` §1).
 */
import { validateSceneSpec, type SceneSpec } from "../scene-spec.js";
import { ADD_WITHIN_5_SPACE_01, ADD_WITHIN_5_SPACE_02 } from "./fixtures.js";
import { ALL_TUTORS_SCENE_INPUTS } from "./all-tutors.js";
import { BAND_SCENE_INPUTS } from "./band.js";
import { PHASE5_WORKBENCH_B_SCENE_INPUTS } from "./phase5-workbenches-b.js";
import { P4_SCENE_INPUTS } from "./p4-science.js";
import { P5_SCIENCE_SCENE_INPUTS } from "./science912.js";
import { LITERACY_SCENE_INPUTS } from "./literacy.js";
import { P7_SCENE_INPUTS } from "./p7.js";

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

/** Phase 5 W2 workbench scenes (Cadence §5.9, Lingua §5.11, Muse §5.14). */
export const PHASE5_WORKBENCH_B_SCENES: readonly SceneSpec[] = PHASE5_WORKBENCH_B_SCENE_INPUTS.map(
  (input) => seed(input, (input as { sceneId?: string }).sceneId ?? "phase5-workbenches-b"),
);

/** P4 Spark science and Forge engineering exemplars. */
export const P4_SCIENCE_SCENES: readonly SceneSpec[] = P4_SCENE_INPUTS.map((input) =>
  seed(input, (input as { sceneId?: string }).sceneId ?? "p4-science"),
);

/** P5 Spark science exemplars for grades 9-12. */
export const P5_SCIENCE_SCENES: readonly SceneSpec[] = P5_SCIENCE_SCENE_INPUTS.map(
  (input) => seed(input, (input as { sceneId?: string }).sceneId ?? "p5-science"),
);

export const LITERACY_SCENES: readonly SceneSpec[] = LITERACY_SCENE_INPUTS.map((input) =>
  seed(input, (input as { sceneId?: string }).sceneId ?? "literacy"),
);

export const P7_SCENES: readonly SceneSpec[] = P7_SCENE_INPUTS.map((input) => seed(input, input.sceneId));

export const SEED_SCENES: readonly SceneSpec[] = [
  seed(ADD_WITHIN_5_SPACE_01, "add-within-5-space-01"),
  seed(ADD_WITHIN_5_SPACE_02, "add-within-5-space-02"),
  ...ALL_TUTORS_SCENES,
  ...BAND_SCENES,
  ...PHASE5_WORKBENCH_B_SCENES,
  ...P4_SCIENCE_SCENES,
  ...P5_SCIENCE_SCENES,
  ...LITERACY_SCENES,
  ...P7_SCENES,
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
