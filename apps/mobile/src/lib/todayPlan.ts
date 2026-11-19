/**
 * Pure Today-plan decision helpers (MOBILE-PARITY-01, LEARNER-TODAY-01).
 *
 * Kept dependency-free (types only from @aivo/adaptive-states, erased at
 * build time) so this file can be exercised directly by the plain Node test
 * runner (`npm test`), the same way apps/web keeps its gate decision inline
 * in TodayGate.tsx but testable — see
 * design_handoff_aivo_day_one_intelligence/03-STATE-VOCABULARY.md for the
 * data-state vocabulary this mirrors.
 */
import type { SourceEnvelope, TodayPlanItemVM, TodayPlanVM } from "@aivo/adaptive-states";
import { isTodayPlanServable } from "../../../../packages/adaptive-states/src/today-plan.ts";

/**
 * Whether the Today plan is honest to render: delegates to the shared
 * `@aivo/adaptive-states` runtime validator (`isTodayPlanServable`) so web
 * and native enforce the exact same null/absent/malformed `items` contract
 * without throwing `TypeError` on malformed wire responses.
 */
export function isPlanServable(envelope: SourceEnvelope<TodayPlanVM> | null | undefined): boolean {
  return isTodayPlanServable(envelope);
}

/** Status-chip copy key for one plan card (mirrors web TodayPlanCard.statusKey). */
export function planStatusKey(
  item: TodayPlanItemVM,
): "done" | "preparing" | "required" | "review" | "flexible" | "resume" | "start" {
  if (item.itemState === "completed") return "done";
  if (item.itemState === "unavailable") return "preparing";
  if (item.required) return "required";
  if (item.kind === "review") return "review";
  if (item.kind === "choice") return "flexible";
  if (item.kind === "resume") return "resume";
  return "start";
}

/** Primary-action label key for one plan card (mirrors web TodayPlanCard.ctaKey). */
export function planCtaKey(item: TodayPlanItemVM): "revisit" | "choose" | "resume" | "start" {
  if (item.itemState === "completed") return "revisit";
  if (item.kind === "choice") return "choose";
  if (item.kind === "resume") return "resume";
  return "start";
}
