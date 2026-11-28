/**
 * LJ WS3 — Schema proposal & deterministic server-side scorers for interactive
 * `number_line` and `ordering` item-bank item types.
 *
 * NOTE: This is a typed schema proposal only. The Discovery Studio player
 * feature flag remains OFF and untouched.
 */
export interface NumberLineItemSpec {
  readonly kind: "number_line";
  readonly schemaVersion: 1;
  readonly min: number;
  readonly max: number;
  readonly tickStep: number;
  /** Server-only target value (never serialized to learner client). */
  readonly targetValue: number;
  /** Maximum inclusive numeric tolerance around targetValue. */
  readonly tolerance: number;
  readonly prompt: string;
  readonly audioScript: string;
  readonly altText: string;
  readonly unitLabel?: string;
}

export interface OrderingItemOption {
  readonly id: string;
  readonly label: string;
  readonly audioScript: string;
  readonly altText: string;
  readonly iconKey?: string;
}

export interface OrderingItemSpec {
  readonly kind: "ordering";
  readonly schemaVersion: 1;
  readonly prompt: string;
  readonly audioScript: string;
  readonly directionLabel: string;
  readonly options: readonly OrderingItemOption[];
  /** Server-only canonical ordered option ids (never serialized to client). */
  readonly correctOrderIds: readonly string[];
}

export type InteractiveItemSpec = NumberLineItemSpec | OrderingItemSpec;

export function validateNumberLineItem(spec: NumberLineItemSpec): string[] {
  const issues: string[] = [];
  if (!Number.isFinite(spec.min) || !Number.isFinite(spec.max) || spec.max <= spec.min) {
    issues.push("number_line requires finite min < max.");
  }
  if (!Number.isFinite(spec.tickStep) || spec.tickStep <= 0) {
    issues.push("number_line requires tickStep > 0.");
  }
  if (spec.targetValue < spec.min || spec.targetValue > spec.max) {
    issues.push("number_line targetValue must fall within [min, max].");
  }
  if (!Number.isFinite(spec.tolerance) || spec.tolerance < 0) {
    issues.push("number_line tolerance must be >= 0.");
  }
  if (!spec.prompt.trim() || !spec.audioScript.trim() || !spec.altText.trim()) {
    issues.push("number_line requires non-empty prompt, audioScript, and altText.");
  }
  return issues;
}

export function scoreNumberLineResponse(
  spec: NumberLineItemSpec,
  submittedValue: number,
): { correct: boolean; delta: number } {
  if (!Number.isFinite(submittedValue)) {
    return { correct: false, delta: Number.POSITIVE_INFINITY };
  }
  const delta = Math.abs(submittedValue - spec.targetValue);
  return { correct: delta <= spec.tolerance + 1e-9, delta };
}

export function validateOrderingItem(spec: OrderingItemSpec): string[] {
  const issues: string[] = [];
  if (spec.options.length < 2) {
    issues.push("ordering item requires at least 2 options.");
  }
  const optionIds = new Set(spec.options.map((o) => o.id));
  if (optionIds.size !== spec.options.length) {
    issues.push("ordering item option ids must be unique.");
  }
  if (spec.correctOrderIds.length !== spec.options.length) {
    issues.push("ordering correctOrderIds must include every option exactly once.");
  }
  for (const id of spec.correctOrderIds) {
    if (!optionIds.has(id)) {
      issues.push(`ordering correctOrderIds references unknown option "${id}".`);
    }
  }
  for (const opt of spec.options) {
    if (!opt.label.trim() || !opt.audioScript.trim() || !opt.altText.trim()) {
      issues.push(`ordering option "${opt.id}" requires non-empty label, audioScript, and altText.`);
    }
  }
  if (!spec.prompt.trim() || !spec.audioScript.trim()) {
    issues.push("ordering item requires non-empty prompt and audioScript.");
  }
  return issues;
}

export function scoreOrderingResponse(
  spec: OrderingItemSpec,
  submittedOrderIds: readonly string[],
): { correct: boolean; matchedPositions: number; totalPositions: number } {
  const totalPositions = spec.correctOrderIds.length;
  if (submittedOrderIds.length !== totalPositions) {
    return { correct: false, matchedPositions: 0, totalPositions };
  }
  let matchedPositions = 0;
  for (let i = 0; i < totalPositions; i += 1) {
    if (submittedOrderIds[i] === spec.correctOrderIds[i]) matchedPositions += 1;
  }
  return {
    correct: matchedPositions === totalPositions,
    matchedPositions,
    totalPositions,
  };
}
