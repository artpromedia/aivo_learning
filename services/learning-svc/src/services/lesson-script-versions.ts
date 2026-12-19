/**
 * Version pins for the generated lesson-script pipeline (ADR 0014 Decision 6).
 *
 * These two constants are part of the generation CACHE KEY
 * (generated_lesson_scripts: prompt_version + model_policy_version columns)
 * and of the CERTIFICATION contract (a sealed lesson scorecard binds to the
 * exact promptVersion + model policy it evaluated). Bumping either value
 * naturally invalidates every cached cell AND invalidates the mounted
 * scorecard — llm modes then refuse to boot in production/staging until a
 * new eval run seals a matching scorecard.
 *
 * Kept in a leaf module (no imports) so the certification verifier, the
 * generator, and the CI script (scripts/ci/verify-lesson-scorecard.mjs,
 * which reads these values from THIS file's source text) can never drift.
 */

/**
 * Version of the lesson-shell generation prompt contract. ai-svc's prompt
 * registry (ai_svc/prompts/versions.py) has no dedicated lesson-shell
 * family yet — content generation flows through the generic
 * "content_generation" family — so the lesson-shell prompt contract is
 * versioned here at the caller until ai-svc grows a first-class family.
 */
// C9 bumped 1.1.0 → 2.0.0: the fixed multiple-choice sequence was replaced by
// the generated-activity/v1 templates (ai_svc/services/lesson_shell_activities.py
// renders one example per planned template). Scripts written under 1.1.0 key
// differently; they stay stored and are no longer selected.
// CR-E bumped 2.0.0 → 2.1.0: the learner profile block may now carry an IEP
// goal summary (generation-learner-context/3, iep-goal-summary/1: at most
// three de-identified goal statements as quoted data, with the rules that
// they change supports and scenarios only and are never quoted or revealed).
// The prompt a learner with relevant goals gets is a different prompt, so
// every cell re-keys. NOTE FOR CERTIFICATION: no scorecard was sealed against
// 2.0.0, and any scorecard must be sealed against THIS value; one sealed
// against an earlier prompt version does not certify this build.
// CR-E bumped 2.1.0 → 2.2.0: the curriculum grounding block may now carry
// reviewed source material (`curriculum_context.sourceMaterials`): under
// llm_required a concept request is generated from its concept bundle's
// reviewed distinctions, corrections and glossary instead of being served
// the bundle's authored lesson. Same note: seal a scorecard against THIS
// value.
// LS4/participation alignment bumped 2.2.0 → 2.3.0: `work-it-together@1`
// and the prompt hard rules now emit/require at least 3 choices (plus a
// `reduced` subset) on keyed choice steps for standard-access plans so
// generated scripts satisfy the LS4 participation gate's 3-option floor.
// Bumping invalidates stale 2-choice rows cached under 2.2.0.
// Objective-coverage alignment bumped 2.3.0 → 2.4.0 after the red-team
// reviewer rejected generated lessons for objective_teaching_quality
// (multi-part objectives practiced only in part, choice labels carrying the
// definition being applied, worked examples left unfinished). The LESSON_SHELL
// contract now requires the scored steps plus the check to cover every action
// the objective names, forbids answer-bearing labels, and requires the teach
// step's worked example to reach its finished answer. Same certification note:
// any scorecard must be sealed against THIS value.
// Label-cap alignment bumped 2.4.0 → 2.5.0 (2026-12-13): the
// sort-into-groups and build-the-model rules now state this parser's caps
// (labels at most 40 characters, model roles at most 80). Staging refused
// every draft for ccss-math.4.NF.B.3d that ai-svc passed because each sort
// item was a whole word problem (schema_invalid, items.N.label). Same
// certification note: any scorecard must be sealed against THIS value.
// DV1-3 bumped 2.5.0 → 2.6.0: prompts no longer receive the legacy
// functioning-level label; support context carries the access facts.
// (Written as 2.5.0 on the integration branch; renumbered when main's
// label-cap 2.5.0 was merged in.)
// B6.9 (2026-12-16) bumped 2.6.0 → 2.7.0: lesson_shell_activities.py added
// self-contained data-display text and the two-action fractional measurement
// line-plot rule (1/2, 1/4, 1/8 plotting + fraction addition/subtraction).
export const LESSON_PROMPT_VERSION = "lesson-shell/2.7.0";

/**
 * D7-B7: V2 lesson-shell prompt/contract version key so V2 cache cells never
 * collide with V1 rows while leaving V1 (`LESSON_PROMPT_VERSION`) untouched.
 */
export const LESSON_PROMPT_VERSION_V2 = "lesson-shell/3.0.0-v2";

/**
 * Every V2 lesson-shell prompt version ends with this suffix and no V1
 * version does, so a stored reserve row's experience version is read from
 * its prompt version: V1 and V2 rows are separate namespaces, and an
 * obsolete prompt version is judged only within its own namespace.
 */
export const LESSON_PROMPT_V2_SUFFIX = "-v2";

export function lessonPromptVersionFor(experienceVersion: "v1" | "v2"): string {
  return experienceVersion === "v2" ? LESSON_PROMPT_VERSION_V2 : LESSON_PROMPT_VERSION;
}

/**
 * Version of the model policy (which model class/settings may write lesson
 * scripts, and the quality/safety thresholds bound to it — see
 * docs/quality/model-thresholds.md). Sealed scorecards bind to this value.
 */
export const MODEL_POLICY_VERSION = "lesson-model-policy/1.0.0";

/**
 * Version of the Lesson/Step Zod contract the shell renders
 * (packages/lesson-shell lessonSchema; field reference:
 * docs/lesson-script-schema.md). A scorecard certifies outputs against
 * exactly this schema version.
 */
export const LESSON_SCHEMA_VERSION = "lesson-script/1";
