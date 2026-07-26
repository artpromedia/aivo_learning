import { readBooleanFromSource } from "./enterprise-flags.js";

/**
 * Role Home Framework rollout flags (design_handoff_home_experience).
 *
 * One flag per implementation wave, default OFF; the legacy home composition
 * renders whenever a wave's flag is off, so rollback is "disable the flag" —
 * no data migrations sit on the read path. Waves (doc 18):
 *
 *   w1  shared home components + state/freshness vocabulary
 *   w2  parent home recomposition (web 1a/1b, mobile 1g)
 *   w3  learner home (web real lesson state; mobile catalog strings)
 *   w4  teacher + therapist work queues
 *   w5  caregiver permission-first home
 *   w6  a11y/l10n/VRT gates + legacy cleanup
 *
 * Kept separate from ENTERPRISE_FLAG_ENV_VARS on purpose: these are staged
 * client-composition flags, not tenant-negotiated platform capabilities, and
 * they retire wholesale after W6's cleanup window.
 */
export const HOME_FRAMEWORK_FLAG_ENV_VARS = {
  w1: "AIVO_FEATURE_HOME_FRAMEWORK_W1",
  w2: "AIVO_FEATURE_HOME_FRAMEWORK_W2",
  w3: "AIVO_FEATURE_HOME_FRAMEWORK_W3",
  w4: "AIVO_FEATURE_HOME_FRAMEWORK_W4",
  w5: "AIVO_FEATURE_HOME_FRAMEWORK_W5",
  w6: "AIVO_FEATURE_HOME_FRAMEWORK_W6",
} as const;

export type HomeFrameworkWave = keyof typeof HOME_FRAMEWORK_FLAG_ENV_VARS;

export type HomeFrameworkFlags = Record<HomeFrameworkWave, boolean>;

export function resolveHomeFrameworkFlags(
  source: Record<string, string | undefined> = typeof process !== "undefined" && process?.env
    ? (process.env as Record<string, string | undefined>)
    : {},
): HomeFrameworkFlags {
  const waves = Object.keys(HOME_FRAMEWORK_FLAG_ENV_VARS) as HomeFrameworkWave[];
  return Object.fromEntries(
    waves.map((wave) => [
      wave,
      readBooleanFromSource(source, HOME_FRAMEWORK_FLAG_ENV_VARS[wave], false),
    ]),
  ) as HomeFrameworkFlags;
}

/** Convenience read for a single wave (server components / route handlers). */
export function homeFrameworkWaveEnabled(
  wave: HomeFrameworkWave,
  source?: Record<string, string | undefined>,
): boolean {
  return resolveHomeFrameworkFlags(source)[wave];
}
