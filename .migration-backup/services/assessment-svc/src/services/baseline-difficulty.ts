/**
 * Baseline item difficulty calibration.
 *
 * The curated fallback bank ships every item at a uniform `difficulty: 1`
 * (see `@aivo/item-bank` `itemToBaselineQuestion`), which gives the adaptive
 * selector nothing to discriminate on. This module derives a real per-item
 * difficulty (`b`, on the engine's logit scale) plus discrimination (`a`):
 *
 *   1. Authored IRT params win when present — forward-compatible with a
 *      calibrated bank. (Seed data carries none today, so this path is dormant
 *      until items are calibrated.)
 *   2. Otherwise a transparent GRADE-BAND-DISTANCE proxy: an item whose
 *      grade band (parsed from its skillId) sits N bands above the learner's
 *      grade is +N·slope logits harder; N below is easier. This is an honest
 *      ordinal proxy, not a fabricated calibration — it is clearly labelled as
 *      `delivery_level_source`-style provenance by callers.
 *
 * Pure: depends only on `gradeBandFromSkillId` from `@aivo/item-bank`.
 */
import { gradeBandFromSkillId } from "@aivo/item-bank";

export interface ItemDifficulty {
  difficulty: number; // IRT b, logit scale
  discrimination: number; // IRT a (>0)
  /**
   * IRT 3-PL guessing (c), when the bank authored one (GL-A5-3). Absent
   * for proxy/default difficulties — an uncalibrated item has no measured
   * guessing floor, and inventing one would be fabricated calibration.
   */
  guessing?: number;
  /** Where the difficulty came from — for provenance/telemetry. */
  source: "authored_irt" | "grade_band_proxy" | "default";
}

/** Logits of difficulty added per grade band of distance from the learner. */
export const GRADE_BAND_SLOPE = 0.6;
/**
 * Serving clamp on |difficulty|. Exported read-only for the bank inventory,
 * which reports the authored items this flattens (contract §5.5); changing
 * it moves snapshot hashes, so it is not a tuning knob.
 */
export const MAX_ABS_DIFFICULTY = 3;

/** PK/PRE_K → -1, K → 0, 1..12 → as-is. Tolerant of "Grade 3", "K", "3". */
export function gradeToOrdinal(band: string | null | undefined): number | null {
  if (band == null) return null;
  const b = String(band).trim().toUpperCase().replace(/^GRADE\s*/, "").replace(/\s+/g, "");
  if (b === "PK" || b === "PRE_K" || b === "PREK" || b === "PRE-K" || b === "PRESCHOOL") return -1;
  if (b === "K" || b === "KG" || b === "KINDERGARTEN") return 0;
  const n = Number.parseInt(b, 10);
  if (Number.isFinite(n) && n >= 1 && n <= 12) return n;
  return null;
}

function clamp(x: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, x));
}

export function difficultyForItem(opts: {
  skillId: string;
  learnerGradeBand?: string | null;
  /** Authored IRT, when a calibrated bank provides it. */
  authoredIrt?: { b?: number; a?: number; c?: number } | null;
}): ItemDifficulty {
  const irt = opts.authoredIrt;
  if (irt && typeof irt.b === "number" && Number.isFinite(irt.b)) {
    // GL-A5-3: carry the authored guessing parameter through. The bank has
    // always stored `c` (IrtParams.c) and the engine silently dropped it,
    // which overestimates θ for low-ability learners on guessable items.
    const c = typeof irt.c === "number" && Number.isFinite(irt.c) && irt.c > 0 ? irt.c : undefined;
    return {
      difficulty: clamp(irt.b, -MAX_ABS_DIFFICULTY, MAX_ABS_DIFFICULTY),
      discrimination: typeof irt.a === "number" && irt.a > 0 ? irt.a : 1,
      ...(c !== undefined ? { guessing: c } : {}),
      source: "authored_irt",
    };
  }
  const itemGrade = gradeToOrdinal(gradeBandFromSkillId(opts.skillId));
  if (itemGrade === null) {
    // No grade signal — treat as on-level rather than fabricate a value.
    return { difficulty: 0, discrimination: 1, source: "default" };
  }
  // When the learner's grade is unknown, anchor to K so the bank still spreads
  // (K items easy, upper-grade items hard) instead of collapsing to uniform.
  const ref = gradeToOrdinal(opts.learnerGradeBand) ?? 0;
  return {
    difficulty: clamp((itemGrade - ref) * GRADE_BAND_SLOPE, -MAX_ABS_DIFFICULTY, MAX_ABS_DIFFICULTY),
    discrimination: 1,
    source: "grade_band_proxy",
  };
}
