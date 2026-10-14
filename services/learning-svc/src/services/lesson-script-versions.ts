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
export const LESSON_PROMPT_VERSION = "lesson-shell/1.2.0";

/**
 * Version of the model policy (which model class/settings may write lesson
 * scripts, and the quality/safety thresholds bound to it — see
 * docs/quality/model-thresholds.md). Sealed scorecards bind to this value.
 */
export const MODEL_POLICY_VERSION = "lesson-model-policy/1.1.0";

/**
 * Version of the Lesson/Step Zod contract the shell renders
 * (packages/lesson-shell lessonSchema; field reference:
 * docs/lesson-script-schema.md). A scorecard certifies outputs against
 * exactly this schema version.
 */
export const LESSON_SCHEMA_VERSION = "lesson-script/1";
