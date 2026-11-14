/**
 * Display lookups for the parent hub's effective-source cards and weekly
 * plans. Every server enum reaches the page through one of these: a value
 * we recognise gets reviewed copy and its tone, anything else is neutral
 * with an explicit "not recognised" label. Nothing here invents a state.
 */
import type { BadgeTone } from "@/components/primitives";

type Display<K extends string> = { known: boolean; tone: BadgeTone; messageKey: K };

const KIND = {
  class_source: { tone: "success", messageKey: "kind.class_source" },
  parent_weekly_plan: { tone: "primary", messageKey: "kind.parent_weekly_plan" },
  none: { tone: "neutral", messageKey: "kind.none" },
} as const;
export type SourceKindKey = (typeof KIND)[keyof typeof KIND]["messageKey"] | "kind.unknown";

export function sourceKindDisplay(kind: string): Display<SourceKindKey> {
  return Object.hasOwn(KIND, kind)
    ? { known: true, ...KIND[kind as keyof typeof KIND] }
    : { known: false, tone: "neutral", messageKey: "kind.unknown" };
}

/** Only a recognised class source or weekly plan may show a unit and goals. */
export const sourceCarriesContent = (kind: string): boolean =>
  kind === "class_source" || kind === "parent_weekly_plan";

const REASON = {
  class_assignment_active: "reason.class_assignment_active",
  parent_plan_this_week: "reason.parent_plan_this_week",
  class_overrides_parent_plan: "reason.class_overrides_parent_plan",
  no_published_source: "reason.no_published_source",
  plan_needs_correction: "reason.plan_needs_correction",
  plan_in_conflict: "reason.plan_in_conflict",
  outside_effective_window: "reason.outside_effective_window",
} as const;
export type SourceReasonKey = (typeof REASON)[keyof typeof REASON] | "reason.unknown";

export function sourceReasonDisplay(reason: string): { known: boolean; messageKey: SourceReasonKey } {
  return Object.hasOwn(REASON, reason)
    ? { known: true, messageKey: REASON[reason as keyof typeof REASON] }
    : { known: false, messageKey: "reason.unknown" };
}

/** Reasons whose next step lives in the weekly-plans list. */
export const reasonPointsAtPlans = (reason: string): boolean =>
  reason === "plan_needs_correction" || reason === "plan_in_conflict";

const PLAN_STATUS = {
  processing: "neutral",
  needs_correction: "warning",
  ready: "neutral",
  active: "neutral",
  scheduled: "neutral",
  expired: "neutral",
  conflict: "warning",
  superseded: "neutral",
  withdrawn: "neutral",
} as const satisfies Record<string, BadgeTone>;
export type KnownPlanStatus = keyof typeof PLAN_STATUS;

/**
 * `active` is the week window only; it is green solely when the server also
 * says the resolver is serving this plan (`inUse`). A class plan can lead
 * the week while a parent plan is still "active".
 */
export function planStatusDisplay(
  status: string,
  inUse: boolean | undefined,
): { known: true; status: KnownPlanStatus; tone: BadgeTone } | { known: false; tone: "neutral" } {
  if (!Object.hasOwn(PLAN_STATUS, status)) return { known: false, tone: "neutral" };
  const known = status as KnownPlanStatus;
  return { known: true, status: known, tone: known === "active" && inUse === true ? "success" : PLAN_STATUS[known] };
}
