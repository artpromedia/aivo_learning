/**
 * Stage motion register — turns the three motion inputs (user preference,
 * band register, adaptation motion budget) into concrete render flags.
 *
 * Every animated Stage/Shell surface consults these flags instead of
 * checking `prefers-reduced-motion` or the band ad hoc, so the rules stay
 * in one place:
 *   - `prefers-reduced-motion` gates bob/burst/drift/EQ everywhere;
 *   - the 9–12 register quiets idle bob and caps celebration particles;
 *   - the brain-svc motion budget arrives as a render flag only — it never
 *     surfaces as a label, level, or diagnosis (GROUNDRULES).
 */
import { STAGE_MOTION } from "@aivo/brand";
import type { SceneBand } from "@aivo/content-pack/scene-spec";

/** Adaptation motion budget (render flag from brain-svc profiles). */
export type MotionBudget = "full" | "reduced" | "minimal";
export type MotionRegisterBand = "prek2" | "g35" | "g68" | "g912";

export interface MotionRegisterInput {
  /** `window.matchMedia("(prefers-reduced-motion: reduce)").matches` */
  prefersReducedMotion: boolean;
  band: SceneBand;
  /** Learner presentation register; when present it takes precedence over content band. */
  register?: MotionRegisterBand;
  /** From the tutor-adaptation profile; defaults to "full". */
  motionBudget?: MotionBudget;
}

export interface StageMotionFlags {
  /** Resting bob on manipulatives + coach idle float. */
  bobEnabled: boolean;
  /** Celebration particle burst (count 0 disables the overlay burst). */
  particleCap: number;
  /** Word-by-word read-aloud highlight cadence, ms (0 = highlight-only, no sweep). */
  readAloudWordMs: number;
  /** Theme crossfade duration, ms (0 = instant swap). */
  themeCrossfadeMs: number;
  /** Loading-screen mover drift animation. */
  loadingDriftEnabled: boolean;
  /** Snap-settle transition duration, ms (kept even when reduced — it is positional, not decorative). */
  snapSettleMs: number;
  /** Scene-dim feedback duration, ms. */
  sceneDimMs: number;
  /** Wrong-pick wiggle, ms (0 disables the shake, state still shown). */
  wrongWiggleMs: number;
}

export function resolveMotionFlags(input: MotionRegisterInput): StageMotionFlags {
  const budget: MotionBudget = input.motionBudget ?? "full";
  const reduced = input.prefersReducedMotion || budget === "minimal";
  const quiet = input.register ? input.register === "g912" : input.band === "9-12";

  const particleCap = reduced
    ? 0
    : quiet
      ? STAGE_MOTION.celebrationParticleCapBand912
      : budget === "reduced"
        ? STAGE_MOTION.celebrationParticleCapBand912
        : STAGE_MOTION.celebrationParticleCap;

  return {
    bobEnabled: !reduced && !quiet && budget === "full",
    particleCap,
    readAloudWordMs: STAGE_MOTION.readAloudWordMs,
    themeCrossfadeMs: reduced ? 0 : STAGE_MOTION.themeCrossfadeMs,
    loadingDriftEnabled: !reduced,
    snapSettleMs: reduced ? 0 : STAGE_MOTION.snapSettleMs,
    sceneDimMs: reduced ? 0 : STAGE_MOTION.sceneDimMs,
    wrongWiggleMs: reduced ? 0 : STAGE_MOTION.wrongWiggleMs,
  };
}
