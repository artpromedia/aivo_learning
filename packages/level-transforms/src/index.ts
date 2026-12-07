import type { Activity, AdaptationProfile } from "@aivo/content-pack";
import type { FunctioningLevel, LevelTransformResult } from "./types.js";
import { FUNCTIONING_LEVEL_ORDER, isDownhill, isUnavailableAtLevel } from "./types.js";
import { transformToSupported } from "./transforms/supported.js";
import { transformToLowVerbal } from "./transforms/lowVerbal.js";
import { transformToNonVerbal } from "./transforms/nonVerbal.js";
import { transformToPreSymbolic } from "./transforms/preSymbolic.js";

export type {
  FunctioningLevel,
  LevelTransformResult,
  UnadaptableReason,
  UnavailableAtLevel,
} from "./types.js";
export {
  FUNCTIONING_LEVEL_ORDER,
  isDownhill,
  isUnavailableAtLevel,
  UNADAPTABLE_REASONS,
  UNAVAILABLE_AT_LEVEL,
  unavailableAtLevel,
} from "./types.js";
export { transformToSupported } from "./transforms/supported.js";
export { transformToLowVerbal } from "./transforms/lowVerbal.js";
export { transformToNonVerbal } from "./transforms/nonVerbal.js";
export { transformToPreSymbolic } from "./transforms/preSymbolic.js";

export interface TransformOptions {
  /** Default adaptation profile to apply (e.g. from `pack.defaultAdaptations`). */
  defaultAdaptations?: AdaptationProfile;
}

/**
 * Adapt an authored STANDARD-level activity to the target functioning
 * level. Returns the original activity unchanged if `target === "STANDARD"`.
 *
 * Returns the `unavailable_at_level` marker, stamped with `target`, when any
 * step on the way down cannot adapt the activity honestly. Callers must
 * check with `isUnavailableAtLevel` before serving the result.
 *
 * Throws when the requested transform is *uphill* — we never invent
 * additional content, only simplify.
 */
export function transformActivity(
  activity: Activity,
  target: FunctioningLevel,
  opts: TransformOptions = {},
): LevelTransformResult {
  if (target === "STANDARD") return mergeAdaptations(activity, opts.defaultAdaptations);
  if (!isDownhill("STANDARD", target)) {
    // Defensive: should never trigger with the canonical 5-level ladder
    // but preserves intent if FUNCTIONING_LEVEL_ORDER is ever extended.
    throw new RangeError(`Cannot transform STANDARD → ${target} (not downhill)`);
  }
  // Each step composes: STANDARD → SUPPORTED → LOW_VERBAL → NON_VERBAL →
  // PRE_SYMBOLIC. Stopping early returns the in-between form.
  const steps = [transformToSupported, transformToLowVerbal, transformToNonVerbal, transformToPreSymbolic];
  const depth = FUNCTIONING_LEVEL_ORDER.indexOf(target);
  let a: Activity = mergeAdaptations(activity, opts.defaultAdaptations);
  for (const step of steps.slice(0, depth)) {
    const next = step(a);
    if (isUnavailableAtLevel(next)) return { ...next, level: target };
    a = next;
  }
  return a;
}

function mergeAdaptations(activity: Activity, defaults: AdaptationProfile | undefined): Activity {
  if (!defaults) return activity;
  return {
    ...activity,
    adaptations: { ...defaults, ...(activity.adaptations ?? {}) },
  };
}
