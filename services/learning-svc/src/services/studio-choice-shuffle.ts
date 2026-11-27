/**
 * choice-shuffle/v1 for Lesson Studio: a `mark` or `order` step's options go
 * out in a learner-seeded order, so a lesson authored key-first is never
 * served key-first. Options are id-keyed, so scoring is unaffected. A set
 * whose labels point at their neighbours ("all of the above") keeps its order.
 */
import { choiceShuffleSeedFor, seededPermutation, type ChoiceShuffleSeed } from "@aivo/lesson-shell";

const SHUFFLED_TOOLS = new Set(["mark", "order"]);
const POSITIONAL_LABEL = /\b(above|below)\b|^\s*(?:both|all|none|neither)\s*$/i;

interface ShufflableStep {
  occurrenceId: string;
  studio: { tool: string; options: readonly { id: string; label: string }[] };
}

export function shuffleStudioDelivery<T extends ShufflableStep>(delivery: T, seed: ChoiceShuffleSeed): T {
  const { studio } = delivery;
  const n = studio.options.length;
  if (!SHUFFLED_TOOLS.has(studio.tool) || n < 2) return delivery;
  if (studio.options.some((option) => POSITIONAL_LABEL.test(option.label))) return delivery;
  const perm = seededPermutation(choiceShuffleSeedFor(seed, delivery.occurrenceId), n);
  // The identity permutation would serve the authored order; rotate it once.
  const order = perm.every((p, i) => p === i) ? perm.map((p) => (p + 1) % n) : perm;
  return { ...delivery, studio: { ...studio, options: order.map((i) => studio.options[i]!) } };
}
