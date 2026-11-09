/**
 * Web-local view of the canonical consumer plan + subject catalog. No longer a
 * hand-maintained mirror: everything here is DERIVED from
 * @aivo/billing-entitlements (PLAN_CATALOG / SUBJECT_CATALOG), so plan economics
 * and the Pro-selectable subject pool can never drift from the source of truth.
 * The module keeps its historical exported symbol names so existing imports
 * (learnerPlanReads, entitlement routes, tests) keep working unchanged.
 */
import {
  PLAN_CATALOG,
  PRO_SELECTABLE_SUBJECT_IDS,
  SUBJECT_CATALOG,
  getDisplayPrice,
  isPlanId,
  isSubjectId,
  type PlanId,
} from "@aivo/billing-entitlements";

export type ConsumerPlanId = PlanId;

export interface LocalPlanMeta {
  id: ConsumerPlanId;
  displayName: string;
  priceLabel: string;
  /** Pro chooses 2 additional subjects; other plans choose none. */
  selectableSubjectLimit: number;
}

/** Derived per-plan display metadata (billing-svc serves the same values). */
export const LOCAL_PLAN_CATALOG: Record<ConsumerPlanId, LocalPlanMeta> = Object.fromEntries(
  (Object.keys(PLAN_CATALOG) as ConsumerPlanId[]).map((id) => [
    id,
    {
      id,
      displayName: PLAN_CATALOG[id].displayName,
      priceLabel: getDisplayPrice(id),
      selectableSubjectLimit: PLAN_CATALOG[id].selectableSubjectLimit,
    },
  ]),
) as Record<ConsumerPlanId, LocalPlanMeta>;

export function isConsumerPlanId(v: string): v is ConsumerPlanId {
  return isPlanId(v);
}

/** Plan ranking used when a tenant has several learners on different plans. */
export const PLAN_RANK: Record<ConsumerPlanId, number> = { free: 0, pro: 1, premium: 2, enterprise: 3 };

/**
 * The Pro additional-subject pool (billing subject ids → display names),
 * straight from the canonical catalog. Speech and SEL are Premium-only by
 * design and therefore absent from the selectable tier.
 */
export const PRO_SELECTABLE_SUBJECTS: ReadonlyArray<{ id: string; name: string }> =
  PRO_SELECTABLE_SUBJECT_IDS.map((id) => ({ id, name: SUBJECT_CATALOG[id].name }));

export function isProSelectableSubjectId(id: string): boolean {
  return isSubjectId(id) && (PRO_SELECTABLE_SUBJECT_IDS as readonly string[]).includes(id);
}

export function subjectNameFor(id: string): string {
  return isSubjectId(id) ? SUBJECT_CATALOG[id].name : id;
}
