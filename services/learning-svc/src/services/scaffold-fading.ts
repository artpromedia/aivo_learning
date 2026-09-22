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
 * Fade rule (down = independence): a session on the skill with >= 80%
 * unaided-correct and NO solve-together advances the streak; two such
 * sessions in a row step the level down one rung. Any solve-together
 * ("support" outcome) restores one rung immediately and resets the streak —
 * support returns fast, fades slow.
 *
 * IEP accommodations are a legal/clinical contract and are NEVER touched by
 * this ladder; only learning scaffolds fade.
 */

export interface SkillScaffoldState {
  /** 0 (none) .. 3 (full supports). */
  level: number;
  /** Consecutive qualifying-independent sessions since the last change. */
  streak: number;
  updatedAt: string;
}

export type ScaffoldLevels = Record<string, SkillScaffoldState>;

export const SCAFFOLD_MAX_LEVEL = 3;
/** Unaided-correct ratio a session needs to count toward fading. */
export const FADE_MIN_RATIO = 0.8;
/** Qualifying sessions in a row required to fade one rung. */
export const FADE_STREAK = 2;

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
      updatedAt: nowIso,
    };

    let level = prev.level;
    let streak = prev.streak;

    if (e.supports > 0) {
      // Support returns fast: one struggling session restores a rung.
      level = Math.min(SCAFFOLD_MAX_LEVEL, level + 1);
      streak = 0;
    } else if (e.correct / e.attempted >= FADE_MIN_RATIO) {
      streak += 1;
      if (streak >= FADE_STREAK && level > 0) {
        level -= 1;
        streak = 0;
      }
    } else {
      // Mixed session: neither fades nor restores; streak resets.
      streak = 0;
    }

    if (level !== prev.level) changes.push({ skillCode: e.skillCode, from: prev.level, to: level });
    next[e.skillCode] = { level, streak, updatedAt: nowIso };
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
