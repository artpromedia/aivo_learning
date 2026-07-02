/**
 * Web-local mirror of the canonical consumer plan + subject catalog
 * (@aivo/billing-entitlements PLAN_CATALOG / SUBJECT_CATALOG). apps/web does not
 * depend on that Node package, but the self-contained topology (BILLING_SVC_URL
 * unset) still needs the real plan economics + Pro-selectable subject pool to
 * serve honest local entitlement reads (see app/api/billing/learners/**) and to
 * validate Pro subject selections. Keep in lock-step with the package; prices
 * displayed here must match the configured Stripe Prices.
 */

export type ConsumerPlanId = "free" | "pro" | "premium" | "enterprise";

export interface LocalPlanMeta {
  id: ConsumerPlanId;
  displayName: string;
  priceLabel: string;
  /** Pro chooses 2 additional subjects; other plans choose none. */
  selectableSubjectLimit: number;
}

export const LOCAL_PLAN_CATALOG: Record<ConsumerPlanId, LocalPlanMeta> = {
  free: { id: "free", displayName: "AIVO Free", priceLabel: "$0", selectableSubjectLimit: 0 },
  pro: { id: "pro", displayName: "AIVO Pro", priceLabel: "$39.99", selectableSubjectLimit: 2 },
  premium: { id: "premium", displayName: "AIVO Premium", priceLabel: "$59.99", selectableSubjectLimit: 0 },
  enterprise: { id: "enterprise", displayName: "AIVO Enterprise", priceLabel: "Contract", selectableSubjectLimit: 0 },
};

export function isConsumerPlanId(v: string): v is ConsumerPlanId {
  return v === "free" || v === "pro" || v === "premium" || v === "enterprise";
}

/** Plan ranking used when a tenant has several learners on different plans. */
export const PLAN_RANK: Record<ConsumerPlanId, number> = { free: 0, pro: 1, premium: 2, enterprise: 3 };

/**
 * The Pro additional-subject pool (billing subject ids → display names). Mirrors
 * `PRO_SELECTABLE_SUBJECT_IDS` + `SUBJECT_CATALOG` names; Speech and SEL are
 * Premium-only by design and therefore absent.
 */
export const PRO_SELECTABLE_SUBJECTS: ReadonlyArray<{ id: string; name: string }> = [
  { id: "science", name: "Science" },
  { id: "executive-function", name: "Executive Function" },
  { id: "life", name: "Life Skills" },
  { id: "art", name: "Art" },
  { id: "social-studies", name: "Social Studies" },
  { id: "world-languages", name: "World Languages" },
  { id: "coding", name: "Coding" },
  { id: "geography", name: "Geography" },
  { id: "music", name: "Music" },
  { id: "physical-education", name: "PE & Health" },
  { id: "engineering", name: "STEM & Engineering" },
];

const PRO_SELECTABLE_BY_ID = new Map(PRO_SELECTABLE_SUBJECTS.map((s) => [s.id, s.name]));

export function isProSelectableSubjectId(id: string): boolean {
  return PRO_SELECTABLE_BY_ID.has(id);
}

export function subjectNameFor(id: string): string {
  return PRO_SELECTABLE_BY_ID.get(id) ?? id;
}
