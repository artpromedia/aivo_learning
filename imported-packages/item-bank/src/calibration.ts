/**
 * Item-difficulty calibration from real learner responses (Phase 1, G3).
 *
 * The authored banks carry grade-distance-proxy difficulties — nobody has
 * ever checked them against how children actually answer. This module is
 * the pure math that fixes that: an Elo-style item update over accumulated
 * baseline responses, where each response carries the learner's ability
 * estimate at serve time (`thetaBefore`, reconstructed exactly via
 * `@aivo/adaptive-baseline` `replayThetaTrajectory`).
 *
 * Update rule (mirror image of the learner's own θ update):
 *
 *     p = sigmoid(thetaBefore − b)          predicted P(correct)
 *     b ← b − K_ITEM · (correct − p)        overperformance ⇒ item is easier
 *
 * Guardrails:
 *   - an item moves only when it has ≥ minResponses observations
 *     (small-n noise must not thrash the bank);
 *   - per-run drift is clamped to ±maxShift so one calibration pass can
 *     never teleport an item across the scale;
 *   - the function is pure and deterministic — run it, review the report,
 *     then persist. Persisting is the caller's explicit second step;
 *   - statistics are NEVER pooled across languages (K-T4): every response
 *     and item has a content language (absent = "en", the language every
 *     response recorded before K-T4 was measured in), and a response only
 *     ever moves the item of its own language. A translated item is a
 *     separate item with its own statistics, even when it shares an id.
 */

/** The language a response or item is in when it does not say (every pre-K-T4 baseline was English). */
export const CALIBRATION_SOURCE_LANGUAGE = "en";

export interface CalibrationResponse {
  itemId: string;
  correct: boolean;
  /** Learner θ at the moment the item was served. */
  thetaBefore: number;
  /** The language the item was SERVED in. Absent = "en". */
  language?: string;
}

export interface CalibratableItem {
  id: string;
  difficulty: number;
  /** The item's content language. Absent = "en". */
  language?: string;
}

export interface CalibrationUpdate {
  itemId: string;
  /** The language this statistic belongs to: only responses in it were used. */
  language: string;
  oldDifficulty: number;
  newDifficulty: number;
  /** Observations consumed. */
  n: number;
  /** Mean (observed − predicted) correctness: positive ⇒ item plays easier than authored. */
  meanResidual: number;
}

export interface CalibrationOptions {
  /** Per-response item learning rate. */
  kItem?: number;
  /** Minimum observations before an item is allowed to move. */
  minResponses?: number;
  /** Hard clamp on |newDifficulty − oldDifficulty| per calibration run. */
  maxShift?: number;
}

const DEFAULTS: Required<CalibrationOptions> = {
  kItem: 0.05,
  minResponses: 20,
  maxShift: 0.75,
};

function languageOf(language: string | undefined): string {
  return language ?? CALIBRATION_SOURCE_LANGUAGE;
}

function statisticKey(language: string | undefined, id: string): string {
  return `${languageOf(language)}\u0000${id}`;
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

/**
 * Run one calibration pass. Returns updates ONLY for items that moved
 * (n ≥ minResponses and |shift| > 0); everything else is untouched.
 */
export function calibrateDifficulties(
  responses: readonly CalibrationResponse[],
  items: readonly CalibratableItem[],
  options: CalibrationOptions = {},
): CalibrationUpdate[] {
  const opts = { ...DEFAULTS, ...options };
  // Keyed by (language, id): a Spanish response can never reach the English
  // item's statistic, nor the reverse, even when the two share an id.
  const byKey = new Map(items.map((it) => [statisticKey(it.language, it.id), it]));

  const work = new Map<string, { b: number; n: number; residualSum: number }>();
  for (const r of responses) {
    const key = statisticKey(r.language, r.itemId);
    const item = byKey.get(key);
    if (!item || !Number.isFinite(r.thetaBefore)) continue;
    const w = work.get(key) ?? { b: item.difficulty, n: 0, residualSum: 0 };
    const p = sigmoid(r.thetaBefore - w.b);
    const y = r.correct ? 1 : 0;
    w.b = w.b - opts.kItem * (y - p);
    w.n += 1;
    w.residualSum += y - p;
    work.set(key, w);
  }

  const updates: CalibrationUpdate[] = [];
  for (const [key, w] of work) {
    if (w.n < opts.minResponses) continue;
    const item = byKey.get(key)!;
    const old = item.difficulty;
    const clamped = Math.max(old - opts.maxShift, Math.min(old + opts.maxShift, w.b));
    const rounded = Math.round(clamped * 100) / 100;
    if (rounded === old) continue;
    updates.push({
      itemId: item.id,
      language: languageOf(item.language),
      oldDifficulty: old,
      newDifficulty: rounded,
      n: w.n,
      meanResidual: Math.round((w.residualSum / w.n) * 1000) / 1000,
    });
  }
  updates.sort((a, b) => Math.abs(b.newDifficulty - b.oldDifficulty) - Math.abs(a.newDifficulty - a.oldDifficulty));
  return updates;
}
