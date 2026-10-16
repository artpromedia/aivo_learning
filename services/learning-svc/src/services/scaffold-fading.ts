/**
 * Persisted scaffold fading (Phase 3, G3).
 *
 * Scaffolds existed only as static render flags derived from accommodations
 * — nothing ever WITHDREW support as a learner grew. This module owns the
 * per-skill scaffold ladder persisted on brain_states.scaffold_levels:
 *
 *   level 3  full supports: simple prompts served on core steps, another-way
 *            representation guaranteed, challenge steps softened
 *   level 2  simple prompts on core steps + challenge steps softened
 *   level 1  challenge steps softened only (the historical default)
 *   level 0  no extra supports — the learner works the script as authored
 *
 * Fade rule (down = independence): a QUALIFYING session on the skill
 * (>= PROGRESSION_POLICY.fadeMinItemsPerSession graded items, >= 80%
 * unaided-correct and NO solve-together) advances the streak; two such
 * sessions in a row carrying >= fadeMinItemsAcrossStreak independent items
 * step the level down one rung. Any solve-together ("support" outcome)
 * restores one rung immediately and resets the streak — support returns
 * fast, fades slow.
 *
 * R07 (red-team review Oct 2026): a session below the item floor is
 * INSUFFICIENT evidence — it neither advances nor resets the streak. Two
 * one-item all-correct sessions previously faded a rung; they no longer
 * count as evidence of independence at all. Thresholds live in ONE place
 * (@aivo/pedagogy PROGRESSION_POLICY) and are pending owner approval.
 *
 * IEP accommodations are a legal/clinical contract and are NEVER touched by
 * this ladder; only learning scaffolds fade.
 */
import { PROGRESSION_POLICY } from "@aivo/pedagogy";

export interface SkillScaffoldState {
  /** 0 (none) .. 3 (full supports). */
  level: number;
  /** Consecutive qualifying-independent sessions since the last change. */
  streak: number;
  /**
   * Independent graded items accumulated across the current streak (R07:
   * evidence VOLUME, not just session count). Absent on legacy rows = 0.
   */
  streakItems?: number;
  updatedAt: string;
}

export type ScaffoldLevels = Record<string, SkillScaffoldState>;

export const SCAFFOLD_MAX_LEVEL = 3;
/** Unaided-correct ratio a session needs to count toward fading. */
export const FADE_MIN_RATIO = PROGRESSION_POLICY.fadeMinCorrectRatio;
/** Qualifying sessions in a row required to fade one rung. */
export const FADE_STREAK = PROGRESSION_POLICY.fadeMinQualifyingSessions;
/** Graded items a session needs before it is evidence of independence at all. */
export const FADE_MIN_ITEMS_PER_SESSION = PROGRESSION_POLICY.fadeMinItemsPerSession;
/** Independent items the whole streak must carry before a rung fades. */
export const FADE_MIN_ITEMS_ACROSS_STREAK = PROGRESSION_POLICY.fadeMinItemsAcrossStreak;

/** Starting rung when a skill has no persisted state yet. */
export function initialScaffoldLevel(difficultyBand: string): number {
  return difficultyBand === "below_grade" ? 2 : 1;
}

export interface SessionSkillEvidence {
  skillCode: string;
  /** Graded steps on this skill this session. */
  attempted: number;
  /** Unaided-correct count. */
  correct: number;
  /** Solve-together ("support") outcomes on this skill this session. */
  supports: number;
  /**
   * C03: guided-practice outcomes on this skill (the explainer narrated the
   * item's key). Counted in neither `attempted` nor `correct` — scaffolded
   * work is evidence of support, never of independent mastery.
   */
  guided?: number;
}

/**
 * Fold one session's evidence into the persisted ladder. Pure — returns the
 * next ScaffoldLevels plus what changed (for the event log / parent
 * transparency).
 */
export function applyScaffoldEvidence(
  current: ScaffoldLevels,
  evidence: SessionSkillEvidence[],
  opts: { difficultyBand: string; now: Date },
): { next: ScaffoldLevels; changes: Array<{ skillCode: string; from: number; to: number }> } {
  const next: ScaffoldLevels = { ...current };
  const changes: Array<{ skillCode: string; from: number; to: number }> = [];
  const nowIso = opts.now.toISOString();

  for (const e of evidence) {
    if (e.attempted === 0) continue;
    const prev = next[e.skillCode] ?? {
      level: initialScaffoldLevel(opts.difficultyBand),
      streak: 0,
      streakItems: 0,
      updatedAt: nowIso,
    };

    let level = prev.level;
    let streak = prev.streak;
    let streakItems = prev.streakItems ?? 0;

    if (e.supports > 0) {
      // Support returns fast: one struggling session restores a rung,
      // whatever its item count — struggle is evidence immediately.
      level = Math.min(SCAFFOLD_MAX_LEVEL, level + 1);
      streak = 0;
      streakItems = 0;
    } else if (e.attempted < FADE_MIN_ITEMS_PER_SESSION) {
      // R07: too few independent items to be evidence either way. The
      // earned streak is neither advanced nor reset; the row is touched
      // only to record the timestamp.
    } else if (e.correct / e.attempted >= FADE_MIN_RATIO) {
      streak += 1;
      streakItems += e.attempted;
      if (streak >= FADE_STREAK && streakItems >= FADE_MIN_ITEMS_ACROSS_STREAK && level > 0) {
        level -= 1;
        streak = 0;
        streakItems = 0;
      }
    } else {
      // Mixed session: neither fades nor restores; streak resets.
      streak = 0;
      streakItems = 0;
    }

    if (level !== prev.level) changes.push({ skillCode: e.skillCode, from: prev.level, to: level });
    next[e.skillCode] = { level, streak, streakItems, updatedAt: nowIso };
  }

  return { next, changes };
}

/** Read a skill's current rung (or the band-derived initial rung). */
export function scaffoldLevelFor(
  levels: ScaffoldLevels | null | undefined,
  skillCode: string,
  difficultyBand: string,
): number {
  const state = levels?.[skillCode];
  if (state && Number.isFinite(state.level)) {
    return Math.max(0, Math.min(SCAFFOLD_MAX_LEVEL, state.level));
  }
  return initialScaffoldLevel(difficultyBand);
}
