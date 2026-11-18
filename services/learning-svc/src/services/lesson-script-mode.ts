/**
 * AIVO_LESSON_SCRIPT_MODE — the honest source-of-content switch for the
 * Lesson Shell (ADR 0014 Decision 6).
 *
 *   llm_required   — every normal lesson plan is served an LLM-generated
 *                    script; generation failure returns an explicit typed
 *                    503 ("preparing") — an authored template is NEVER
 *                    silently substituted.
 *   llm_preferred  — generation is attempted first; on failure the authored
 *                    template serves WITH contentSource=authored_fallback
 *                    and a mandatory fallbackReason (persisted + evented).
 *   authored_only  — authored templates only (the default; today's shipped
 *                    behavior).
 *
 * Back-compat kill switch: AIVO_FEATURE_GENERATED_LESSONS. When that flag is
 * EXPLICITLY set to a falsy value ("0"/"false"/"no"/"off"/""), the effective
 * mode is forced to authored_only regardless of AIVO_LESSON_SCRIPT_MODE —
 * one env flip stops all generation without touching the mode. When the flag
 * is unset or truthy, the mode governs. (The flag can only force generation
 * OFF; it never turns an llm mode on by itself.)
 *
 * Unknown mode values fail closed: production/staging REFUSES TO BOOT
 * (assertLessonScriptModeBoot throws); dev logs a boot warning and runs
 * authored_only.
 */

import { killSwitchEnvVar, readBooleanFromSource } from "@aivo/feature-flags";

export const LESSON_SCRIPT_MODE_ENV = "AIVO_LESSON_SCRIPT_MODE";
export const GENERATED_LESSONS_FLAG_ENV = "AIVO_FEATURE_GENERATED_LESSONS";
export const GENERATED_LESSONS_KILL_ENV = killSwitchEnvVar("generatedLessons");

export const LESSON_SCRIPT_MODES = ["llm_required", "llm_preferred", "authored_only"] as const;
export type LessonScriptMode = (typeof LESSON_SCRIPT_MODES)[number];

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

/**
 * True when the standard incident kill switch `AIVO_KILL_GENERATED_LESSONS` is
 * truthy OR back-compat `AIVO_FEATURE_GENERATED_LESSONS` is EXPLICITLY set falsy.
 */
export function generatedLessonsKillSwitchEngaged(env: EnvSource = defaultEnv()): boolean {
  if (readBooleanFromSource(env, GENERATED_LESSONS_KILL_ENV, false)) {
    return true;
  }
  const raw = env[GENERATED_LESSONS_FLAG_ENV];
  if (raw === undefined || raw === null) return false;
  return FALSY.has(String(raw).trim().toLowerCase());
}

/**
 * The effective serving mode for this process: parsed mode with the
 * kill switch applied; unknown values resolve to authored_only
 * (the boot assertion has already failed loudly by then — this runtime
 * resolver only ever fails SAFE, never louder than the boot check).
 */
export function lessonScriptMode(env: EnvSource = defaultEnv()): LessonScriptMode {
  if (generatedLessonsKillSwitchEngaged(env)) return "authored_only";
  const parsed = parseLessonScriptMode(env);
  return parsed.ok ? parsed.mode : "authored_only";
}

export class LessonScriptModeBootError extends Error {}

function isProdLike(env: EnvSource): boolean {
  const values = new Set([env.NODE_ENV, env.ENV]);
  return values.has("production") || values.has("staging");
}

/**
 * Boot-time validation of the mode env var. An unknown value:
 *   - production/staging → throws LessonScriptModeBootError (boot FAILS —
 *     a typo'd mode must never silently run authored_only in prod);
 *   - dev → logs a boot warning and forces the env var to authored_only
 *     in-process.
 * Returns the effective mode (kill switch applied).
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
  if (generatedLessonsKillSwitchEngaged(env) && parsed.mode !== "authored_only") {
    log(
      `[lesson-script-mode] ${GENERATED_LESSONS_FLAG_ENV} kill switch is engaged — ` +
        `overriding ${LESSON_SCRIPT_MODE_ENV}=${parsed.mode} to authored_only`,
    );
    return "authored_only";
  }
  return lessonScriptMode(env);
}
