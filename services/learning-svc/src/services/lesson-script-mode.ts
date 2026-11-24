/**
 * AIVO_LESSON_SCRIPT_MODE — the honest source-of-content switch for the
 * Lesson Shell (ADR 0014 Decision 6).
 *
 * TARGET STATE (product-owner direction, C10): every lesson is generated for
 * the learner, so the target mode for every deployment is `llm_required` —
 * a generated lesson, or an honest typed "not available right now" state.
 * An authored template is never a substitute for a generated lesson.
 *
 *   llm_required   — every normal lesson plan is served an LLM-generated
 *                    script; generation failure returns an explicit typed
 *                    503 ("preparing") — an authored template is NEVER
 *                    silently substituted.
 *   llm_preferred  — LOCAL DEVELOPMENT AND TESTS ONLY. Generation is
 *                    attempted first; on failure the authored template
 *                    serves WITH contentSource=authored_fallback and a
 *                    mandatory fallbackReason. Because it substitutes
 *                    authored content, production/staging REFUSE TO BOOT
 *                    with it (assertLessonScriptModeBoot).
 *   authored_only  — authored templates only. NOT a steady state: it is what
 *                    a deployment serves while it is PENDING CERTIFICATION
 *                    (no sealed generated-lesson scorecard is mounted yet,
 *                    so an llm mode would refuse to boot). The boot log and
 *                    `lessonServingDecision().pendingCertification` say so.
 *
 * Incident kill switch: `AIVO_KILL_GENERATED_LESSONS` truthy, or back-compat
 * `AIVO_FEATURE_GENERATED_LESSONS` EXPLICITLY falsy ("0"/"false"/"no"/"off"/
 * ""). One env flip stops all generation without touching the mode. What the
 * learner then gets depends on what the deployment is CONFIGURED to serve:
 *
 *   configured llm mode   → serving state `paused`: a start that generation
 *                           would have written answers 503
 *                           `lesson_generation_paused`. No model call, no
 *                           session row, nothing charged or scored, and NO
 *                           authored substitute. Saved sessions stay
 *                           resumable on the version they were served.
 *   configured authored_only (or unset) → unchanged: the switch has nothing
 *                           to stop.
 *
 * (The flag can only force generation OFF; it never turns an llm mode on by
 * itself.)
 *
 * Two readings of the same env, for two different questions:
 *   - lessonScriptMode()      "may this process GENERATE?" — the generation
 *                             gate every generator call site reads. It is
 *                             `authored_only` whenever the kill switch is
 *                             engaged, so no code path reaches the model.
 *   - lessonServingDecision() "what does a learner GET?" — the three modes
 *                             plus `paused`, with the configured mode, the
 *                             switch that decided and the precedence applied.
 *
 * Unknown mode values fail closed: production/staging REFUSES TO BOOT
 * (assertLessonScriptModeBoot throws); dev logs a boot warning and runs
 * authored_only.
 */

import { killSwitchEnvVar, readBooleanFromSource } from "@aivo/feature-flags";

export const LESSON_SCRIPT_MODE_ENV = "AIVO_LESSON_SCRIPT_MODE";
export const GENERATED_LESSONS_FLAG_ENV = "AIVO_FEATURE_GENERATED_LESSONS";
export const GENERATED_LESSONS_KILL_ENV = killSwitchEnvVar("generatedLessons");
/** Optional label of the isolated candidate this process belongs to (receipts only; it selects nothing). */
export const LESSON_CANDIDATE_ID_ENV = "AIVO_LESSON_CANDIDATE_ID";

export const LESSON_SCRIPT_MODES = ["llm_required", "llm_preferred", "authored_only"] as const;
export type LessonScriptMode = (typeof LESSON_SCRIPT_MODES)[number];

/** The mode every deployment is headed for (product-owner direction). */
export const LESSON_SERVING_TARGET_MODE = "llm_required" as const satisfies LessonScriptMode;
/** The modes production/staging may be configured with. `llm_preferred` is not one. */
export const DEPLOYABLE_LESSON_SCRIPT_MODES = [
  "llm_required",
  "authored_only",
] as const satisfies readonly LessonScriptMode[];

/** What a learner gets from this process: one of the modes, or `paused`. */
export type LessonServingState = LessonScriptMode | "paused";

/** Typed 503 a paused deployment answers a fresh lesson with (distinct from the "preparing" 503). */
export const LESSON_GENERATION_PAUSED_CODE = "lesson_generation_paused";
export const LESSON_GENERATION_PAUSED_REASON = "generation_paused";

const FALSY = new Set(["0", "false", "no", "off", ""]);

export type EnvSource = Record<string, string | undefined>;

function defaultEnv(): EnvSource {
  return typeof process !== "undefined" && process?.env
    ? (process.env as EnvSource)
    : {};
}

export type ParsedLessonScriptMode =
  | { ok: true; mode: LessonScriptMode; source: "env" | "default" }
  | { ok: false; raw: string };

/** Parse AIVO_LESSON_SCRIPT_MODE without applying the kill switch. */
export function parseLessonScriptMode(env: EnvSource = defaultEnv()): ParsedLessonScriptMode {
  const raw = env[LESSON_SCRIPT_MODE_ENV];
  if (raw === undefined || raw === null || raw.trim() === "") {
    return { ok: true, mode: "authored_only", source: "default" };
  }
  const normalized = raw.trim().toLowerCase();
  if ((LESSON_SCRIPT_MODES as readonly string[]).includes(normalized)) {
    return { ok: true, mode: normalized as LessonScriptMode, source: "env" };
  }
  return { ok: false, raw };
}

export type GeneratedLessonsKillSwitchSource =
  | typeof GENERATED_LESSONS_KILL_ENV
  | typeof GENERATED_LESSONS_FLAG_ENV;

/**
 * Which switch is holding generation off, or null. The standard incident
 * switch outranks the back-compat flag when both are set.
 */
export function generatedLessonsKillSwitchSource(
  env: EnvSource = defaultEnv(),
): GeneratedLessonsKillSwitchSource | null {
  if (readBooleanFromSource(env, GENERATED_LESSONS_KILL_ENV, false)) {
    return GENERATED_LESSONS_KILL_ENV;
  }
  const raw = env[GENERATED_LESSONS_FLAG_ENV];
  if (raw === undefined || raw === null) return null;
  return FALSY.has(String(raw).trim().toLowerCase()) ? GENERATED_LESSONS_FLAG_ENV : null;
}

/**
 * True when the standard incident kill switch `AIVO_KILL_GENERATED_LESSONS` is
 * truthy OR back-compat `AIVO_FEATURE_GENERATED_LESSONS` is EXPLICITLY set falsy.
 */
export function generatedLessonsKillSwitchEngaged(env: EnvSource = defaultEnv()): boolean {
  return generatedLessonsKillSwitchSource(env) !== null;
}

/**
 * The GENERATION GATE for this process: the parsed mode with the kill switch
 * applied. `authored_only` here means "this process generates nothing" — it
 * does NOT by itself mean "serve authored templates": under a configured llm
 * mode the kill switch PAUSES lesson serving (see lessonServingDecision).
 * Unknown values resolve to authored_only (the boot assertion has already
 * failed loudly by then — this runtime resolver only ever fails SAFE, never
 * louder than the boot check).
 */
export function lessonScriptMode(env: EnvSource = defaultEnv()): LessonScriptMode {
  if (generatedLessonsKillSwitchEngaged(env)) return "authored_only";
  const parsed = parseLessonScriptMode(env);
  return parsed.ok ? parsed.mode : "authored_only";
}

/**
 * The order the serving state is resolved in. The first rule that applies
 * decides; recorded on every serving receipt so an audit can see why a
 * learner got what they got.
 */
export const LESSON_SERVING_PRECEDENCE = [
  `kill_switch:${GENERATED_LESSONS_KILL_ENV}`,
  `kill_switch:${GENERATED_LESSONS_FLAG_ENV}=false`,
  `configured_mode:${LESSON_SCRIPT_MODE_ENV}`,
  "default_mode:authored_only",
] as const;

export interface LessonServingDecision {
  /** What a learner gets from this process right now. */
  state: LessonServingState;
  /** What the deployment is configured to serve (kill switch NOT applied). */
  configuredMode: LessonScriptMode;
  /** Where the configured mode came from; "invalid" = unknown value, failed safe to authored_only. */
  configuredSource: "env" | "default" | "invalid";
  /** The generation gate (lessonScriptMode): authored_only whenever nothing may be generated. */
  generationMode: LessonScriptMode;
  /** The switch holding generation off, or null. Recorded even when it changes nothing. */
  killSwitch: GeneratedLessonsKillSwitchSource | null;
  /** Which precedence rule decided the state. */
  decidedBy: "kill_switch" | "configured_mode" | "default_mode" | "invalid_mode";
  /** The mode this deployment is headed for. */
  targetMode: typeof LESSON_SERVING_TARGET_MODE;
  /**
   * True while authored templates are being served only because the
   * deployment is not yet certified for generated lessons. Never a steady
   * state.
   */
  pendingCertification: boolean;
}

/**
 * What a learner gets from this process, and why. A configured llm mode with
 * the kill switch engaged is `paused` — never authored serving.
 */
export function lessonServingDecision(env: EnvSource = defaultEnv()): LessonServingDecision {
  const parsed = parseLessonScriptMode(env);
  const configuredMode: LessonScriptMode = parsed.ok ? parsed.mode : "authored_only";
  const configuredSource = parsed.ok ? parsed.source : "invalid";
  const killSwitch = generatedLessonsKillSwitchSource(env);
  const paused = killSwitch !== null && configuredMode !== "authored_only";
  const state: LessonServingState = paused ? "paused" : configuredMode;
  return {
    state,
    configuredMode,
    configuredSource,
    generationMode: lessonScriptMode(env),
    killSwitch,
    decidedBy: paused
      ? "kill_switch"
      : configuredSource === "env"
        ? "configured_mode"
        : configuredSource === "default"
          ? "default_mode"
          : "invalid_mode",
    targetMode: LESSON_SERVING_TARGET_MODE,
    pendingCertification: state === "authored_only",
  };
}

/**
 * Whether GENERATION writes the lesson this start asks for under an llm mode.
 * It mirrors the content-source decision in routes/lesson-shell.ts: a normal
 * lesson-mode start is generated; homework mode and a reviewed concept
 * bundle's own source-pinned lesson are not generated in any mode, so a
 * pause does not change them. A paused deployment refuses exactly the starts
 * this returns true for.
 */
export function generationOwnsLessonStart(start: {
  mode: "lesson" | "homework";
  reviewedConceptLesson: boolean;
}): boolean {
  return start.mode === "lesson" && !start.reviewedConceptLesson;
}

/** The one-line statement of the serving state for the boot log. */
export function describeLessonServing(decision: LessonServingDecision): string {
  switch (decision.state) {
    case "paused":
      return (
        `lesson serving: PAUSED — configured ${decision.configuredMode}, kill switch ${decision.killSwitch} engaged. ` +
        `Fresh lessons answer 503 ${LESSON_GENERATION_PAUSED_CODE}: no model call, no session, no authored substitute; ` +
        "saved sessions stay resumable on the version they were served."
      );
    case "llm_required":
      return "lesson serving: llm_required — a generated lesson, or a typed 503 (never an authored substitute).";
    case "llm_preferred":
      return (
        "lesson serving: llm_preferred — DEVELOPMENT/TEST ONLY (authored fallback on generation failure); " +
        `not deployable to production/staging. Target: ${decision.targetMode}.`
      );
    case "authored_only":
    default:
      return (
        `lesson serving: authored_only — PENDING CERTIFICATION, target ${decision.targetMode}. ` +
        "Authored templates are served only until a sealed generated-lesson scorecard is mounted for this image " +
        `and the pin moves to ${decision.targetMode}; this is not a steady state` +
        (decision.killSwitch ? ` (kill switch ${decision.killSwitch} is also engaged).` : ".")
      );
  }
}

export class LessonScriptModeBootError extends Error {}

function isProdLike(env: EnvSource): boolean {
  const values = new Set([env.NODE_ENV, env.ENV]);
  return values.has("production") || values.has("staging");
}

/**
 * Boot-time validation of the mode env var.
 *   - unknown value: production/staging → throws LessonScriptModeBootError
 *     (boot FAILS — a typo'd mode must never silently run authored_only in
 *     prod); dev → logs a boot warning and forces the env var to
 *     authored_only in-process.
 *   - llm_preferred: production/staging → throws LessonScriptModeBootError.
 *     The authored fallback is not a deployable learner mode, with or without
 *     the kill switch; dev and tests may still use it.
 * Returns the GENERATION GATE mode (kill switch applied): `authored_only`
 * when nothing may be generated. Under a configured llm mode that is a
 * PAUSE, not authored serving — the log line says which.
 */
export function assertLessonScriptModeBoot(
  env: EnvSource = defaultEnv(),
  log: (msg: string) => void = (msg) => console.warn(msg),
): LessonScriptMode {
  const parsed = parseLessonScriptMode(env);
  if (!parsed.ok) {
    const detail =
      `${LESSON_SCRIPT_MODE_ENV}=${JSON.stringify(parsed.raw)} is not a valid lesson script mode ` +
      `(expected one of: ${LESSON_SCRIPT_MODES.join(" | ")})`;
    if (isProdLike(env)) {
      throw new LessonScriptModeBootError(
        `learning-svc refusing to boot: ${detail}. Fix the env value — a misconfigured mode ` +
          "must fail loudly in production/staging, never silently serve authored_only.",
      );
    }
    log(`[lesson-script-mode] ${detail} — forcing authored_only for this dev process`);
    env[LESSON_SCRIPT_MODE_ENV] = "authored_only";
    return "authored_only";
  }
  if (parsed.mode === "llm_preferred" && isProdLike(env)) {
    throw new LessonScriptModeBootError(
      `learning-svc refusing to boot: ${LESSON_SCRIPT_MODE_ENV}=llm_preferred is not a deployable learner mode ` +
        "in production/staging — it substitutes an authored template when generation fails. " +
        `Deployable values: ${DEPLOYABLE_LESSON_SCRIPT_MODES.join(" | ")}. Use ${LESSON_SERVING_TARGET_MODE} ` +
        "(a generated lesson or an honest typed unavailable state), or keep authored_only while the " +
        "deployment is pending certification.",
    );
  }
  const killSwitch = generatedLessonsKillSwitchSource(env);
  if (killSwitch !== null && parsed.mode !== "authored_only") {
    log(
      `[lesson-script-mode] ${killSwitch} kill switch is engaged over ${LESSON_SCRIPT_MODE_ENV}=${parsed.mode} — ` +
        `lesson serving is PAUSED (503 ${LESSON_GENERATION_PAUSED_CODE}); no generation and no authored substitute`,
    );
    return "authored_only";
  }
  return lessonScriptMode(env);
}
