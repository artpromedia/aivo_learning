/**
 * choice-shuffle/v1: keyed choices are served in a seeded random order.
 *
 * Authored and generated choice sets mostly put the key first (the
 * 2026-11-27 red-team count: 152 of 175 keyed sets). A learner who always
 * taps the first option scored about 87% on the first try. The shuffle runs
 * on the server, once, on the lesson a session stores: the stored step IS the
 * permuted step, so `score.ts`, `revealFor`, misconception replies and the
 * reduced-choice subset all keep reading the same indexes the client
 * submits. Nothing is re-mapped at grading time.
 *
 * The seed is (learner, step, attempt). `attempt` is a per-serve id, so the
 * same learner sees a new order on every serve and a resumed session keeps
 * the stored one.
 */
import { createHash } from "crypto";
import type { Lesson, Step } from "./types.js";

export const CHOICE_SHUFFLE_VERSION = "choice-shuffle/v1" as const;

/** Step kinds whose `choices` carry a key. checkin / reflect / story choices are ordinal scales and keep their order. */
const KEYED_CHOICE_KINDS: ReadonlySet<Step["kind"]> = new Set(["mcq", "guided", "exit", "game"]);

/** A choice that names another choice's place ("all of the above") pins the whole set. */
const POSITIONAL_CHOICE = /\b(above|below)\b|^\s*(?:both|all|none|neither)\s*$/i;

export interface ChoiceShuffleSeed {
  learnerId: string;
  /** Per-serve id (a new value on every prepare). */
  attempt: string;
}

export interface ChoiceShuffleReceipt {
  version: typeof CHOICE_SHUFFLE_VERSION;
  attempt: string;
  /** Step ids whose choices were permuted. */
  shuffledStepIds: string[];
  /** Keyed sets left in authored order, with the reason. */
  pinned: { stepId: string; reason: ChoicePinReason }[];
}

export type ChoicePinReason = "positional_choice_text" | "evidence_form";

function keyedChoiceCount(step: Step): number {
  return (step.choices ?? []).filter((choice) => choice.correct === true).length;
}

/** Whether the step has a keyed choice set at all. */
export function hasKeyedChoiceSet(step: Step): boolean {
  return KEYED_CHOICE_KINDS.has(step.kind) && (step.choices?.length ?? 0) >= 2 && keyedChoiceCount(step) > 0;
}

/** Why a keyed set must keep its authored order, or null when it may be shuffled. */
export function choicePinReason(step: Step): ChoicePinReason | null {
  if (step.evidenceForm) return "evidence_form";
  if ((step.choices ?? []).some((choice) => POSITIONAL_CHOICE.test(choice.t))) return "positional_choice_text";
  return null;
}

/** Deterministic 32-bit stream from a seed string (sha256 in counter mode). */
function seededStream(seed: string): () => number {
  let counter = 0;
  let block: Buffer = Buffer.alloc(0);
  let offset = 0;
  return () => {
    if (offset + 4 > block.length) {
      block = createHash("sha256").update(`${seed}:${counter++}`).digest();
      offset = 0;
    }
    const value = block.readUInt32BE(offset);
    offset += 4;
    return value;
  };
}

/** The seed string for one step of one serve. */
export function choiceShuffleSeedFor(seed: ChoiceShuffleSeed, stepId: string): string {
  return `${CHOICE_SHUFFLE_VERSION}|${seed.learnerId}|${stepId}|${seed.attempt}`;
}

/**
 * A uniform permutation of `n` indexes: `perm[newIndex] = oldIndex`
 * (Fisher-Yates with rejection sampling, so no position is favoured).
 */
export function seededPermutation(seed: string, n: number): number[] {
  const perm = Array.from({ length: n }, (_, i) => i);
  const next = seededStream(seed);
  for (let i = n - 1; i > 0; i--) {
    const bound = i + 1;
    const limit = Math.floor(0x1_0000_0000 / bound) * bound;
    let draw = next();
    while (draw >= limit) draw = next();
    const j = draw % bound;
    [perm[i], perm[j]] = [perm[j]!, perm[i]!];
  }
  return perm;
}

function inverse(perm: number[]): number[] {
  const inv = new Array<number>(perm.length);
  perm.forEach((oldIndex, newIndex) => {
    inv[oldIndex] = newIndex;
  });
  return inv;
}

/**
 * Remaps a reduced-choice subset to the permuted indexes. The subset keeps the
 * same choices (so it still holds the key) and is listed in served order, so
 * the key sits wherever the permutation put it.
 */
function remapReduced(reduced: number[] | undefined, inv: number[]): number[] | undefined {
  if (!reduced) return undefined;
  return reduced
    .filter((i) => Number.isInteger(i) && i >= 0 && i < inv.length)
    .map((i) => inv[i]!)
    .sort((a, b) => a - b);
}

function shuffleSceneChoice(step: Step, seed: string): Step["scene"] {
  const scene = step.scene;
  if (!scene || scene.answer.kind !== "choice") return scene;
  const answer = scene.answer;
  if (answer.options.length < 2 || answer.options.some((option) => POSITIONAL_CHOICE.test(String(option)))) return scene;
  const perm = seededPermutation(`${seed}|scene`, answer.options.length);
  const inv = inverse(perm);
  const reduced = remapReduced(answer.reduced, inv);
  return {
    ...scene,
    answer: { ...answer, options: perm.map((oldIndex) => answer.options[oldIndex]!), ...(reduced ? { reduced } : {}) },
  };
}

/** One step with its keyed choices (and a choice scene's options) in seeded order. Unkeyed and pinned sets are returned as they are. */
export function shuffleStepChoices(step: Step, seed: ChoiceShuffleSeed): Step {
  const stepSeed = choiceShuffleSeedFor(seed, step.id);
  let next = step;
  if (hasKeyedChoiceSet(step) && choicePinReason(step) === null) {
    const choices = step.choices!;
    const perm = seededPermutation(stepSeed, choices.length);
    const inv = inverse(perm);
    const reduced = remapReduced(step.reduced, inv);
    next = { ...step, choices: perm.map((oldIndex) => choices[oldIndex]!), ...(reduced ? { reduced } : {}) };
  }
  if (step.scene?.answer.kind === "choice") {
    const scene = shuffleSceneChoice(next, stepSeed);
    if (scene !== next.scene) next = { ...next, scene };
  }
  return next;
}

/**
 * The lesson a session stores, with every keyed choice set shuffled for this
 * serve. `onlyStepIds` limits the shuffle to steps added mid-session (a
 * continuation or an adaptation), so a step already on screen keeps its order.
 */
export function shuffleLessonChoices(
  lesson: Lesson,
  seed: ChoiceShuffleSeed,
  opts: { onlyStepIds?: ReadonlySet<string> } = {},
): { lesson: Lesson; receipt: ChoiceShuffleReceipt } {
  const shuffledStepIds: string[] = [];
  const pinned: ChoiceShuffleReceipt["pinned"] = [];
  const steps = lesson.steps.map((step) => {
    if (opts.onlyStepIds && !opts.onlyStepIds.has(step.id)) return step;
    if (hasKeyedChoiceSet(step)) {
      const reason = choicePinReason(step);
      if (reason) pinned.push({ stepId: step.id, reason });
    }
    const next = shuffleStepChoices(step, seed);
    if (next !== step) shuffledStepIds.push(step.id);
    return next;
  });
  return {
    lesson: { ...lesson, steps },
    receipt: { version: CHOICE_SHUFFLE_VERSION, attempt: seed.attempt, shuffledStepIds, pinned },
  };
}

/** Shuffle a list of steps added to a stored lesson mid-session. */
export function shuffleInsertedSteps(steps: Step[], seed: ChoiceShuffleSeed, previous: Pick<Lesson, "steps">): Step[] {
  const known = new Set(previous.steps.map((step) => step.id));
  return steps.map((step) => (known.has(step.id) ? step : shuffleStepChoices(step, seed)));
}

// ---------------------------------------------------------------------------
// Key-position gate (authored and generated content)
// ---------------------------------------------------------------------------

export interface KeyPositionStats {
  /** Keyed choice sets counted. */
  sets: number;
  /** Count of keys at each served position (first key of each set). */
  byPosition: number[];
  /** Share of keyed sets whose key is at index 0. */
  firstShare: number;
  /** Keyed MCQs with fewer than three options (an accommodation may set 2 with `reduced`). */
  twoOptionSets: string[];
}

export function keyPositionStats(steps: readonly Step[]): KeyPositionStats {
  const byPosition: number[] = [];
  const twoOptionSets: string[] = [];
  let sets = 0;
  for (const step of steps) {
    if (!hasKeyedChoiceSet(step)) continue;
    const index = step.choices!.findIndex((choice) => choice.correct === true);
    sets += 1;
    byPosition[index] = (byPosition[index] ?? 0) + 1;
    if (step.choices!.length < 3) twoOptionSets.push(step.id);
  }
  for (let i = 0; i < byPosition.length; i++) byPosition[i] ??= 0;
  return { sets, byPosition, firstShare: sets === 0 ? 0 : (byPosition[0] ?? 0) / sets, twoOptionSets };
}

/**
 * Highest share of a lesson's keyed sets that may sit at one position. Over
 * three or more sets of three or more options, chance alone rarely puts more
 * than two thirds in one place.
 */
export const KEY_POSITION_MAX_SHARE = 2 / 3;

/**
 * Problems with a lesson's authored key positions. Serving shuffles keyed sets,
 * so this keeps pinned sets (positional text) and any path that
 * serves stored content unshuffled from leaking the key by position. Fewer
 * than three keyed sets are too few to judge.
 */
export function keyPositionProblems(steps: readonly Step[]): string[] {
  const problems: string[] = [];
  const stats = keyPositionStats(steps);
  if (stats.sets >= 3) {
    const max = Math.max(...stats.byPosition);
    if (max / stats.sets > KEY_POSITION_MAX_SHARE) {
      const at = stats.byPosition.indexOf(max);
      problems.push(`key_position_unbalanced: ${max} of ${stats.sets} keyed sets have the key at position ${at}`);
    }
  }
  return problems;
}
