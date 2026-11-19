/**
 * Shared runtime validator for the Learner Today plan envelope (R18).
 *
 * Kept strictly dependency-free (type-only imports erased at build /
 * strip-types time) so BOTH apps/web (Next.js / Vitest) and apps/mobile
 * (Metro / Jest / plain `node --experimental-strip-types --test`) execute
 * the exact same validator instead of maintaining two drifting copies.
 */
import type { DataState, SourceEnvelope } from "./index";
import type { TodayPlanVM } from "./view-models";

const SERVABLE_PLAN_STATES: ReadonlySet<DataState> = new Set([
  "live",
  "partial",
  "degraded",
]);

/**
 * Whether a wire-cast Today plan envelope is safe and honest to render:
 *   - non-null object envelope whose `state` is `live`, `partial`, or `degraded`;
 *   - non-null object `data` carrying a real non-empty `items` array;
 *   - every element in `items` is a non-null plain object.
 *
 * Returns `false` (never throws `TypeError`) for null, undefined, absent
 * `items`, non-array `items`, empty `items`, or malformed entries so both web
 * and native fall back cleanly to the deterministic learner home.
 */
export function isTodayPlanServable(
  envelope: unknown,
): envelope is SourceEnvelope<TodayPlanVM> & {
  state: "live" | "partial" | "degraded";
  data: TodayPlanVM;
} {
  if (envelope === null || typeof envelope !== "object") return false;
  const candidate = envelope as { state?: unknown; data?: unknown };
  if (
    typeof candidate.state !== "string" ||
    !SERVABLE_PLAN_STATES.has(candidate.state as DataState)
  ) {
    return false;
  }
  const plan = candidate.data;
  if (plan === null || typeof plan !== "object" || Array.isArray(plan)) return false;
  const items = (plan as { items?: unknown }).items;
  if (!Array.isArray(items) || items.length === 0) return false;
  return items.every(
    (item) => item !== null && typeof item === "object" && !Array.isArray(item),
  );
}
