/** View-model contracts the slices consume. Figures come from the plan
 *  catalog (packages/billing-entitlements), never hard-coded in the UI. */
export type FamilyPlanId = "free" | "pro" | "premium";

export interface FamilyPlanVM {
  id: FamilyPlanId;
  name: string;              // catalog displayName
  displayPrice: string;      // e.g. "$0", "$39.99"
  amountCents: number;
  annualAmountCents?: number | null;
  unitKey: "perUnitMonth" | "perUnitYear";
  featured: boolean;
  trialDays: number;
  requiresCardForTrial: boolean;
  pointsKey: string;         // i18n key prefix -> pricing.${id}P1..P5
  signupHref: string;        // /signup?plan=${id} on the app host
}

export type MessageState = "normal" | "sending" | "failed" | "expired" | "revoked" | "stale";
export type IepState = "requested" | "granted" | "declined" | "expired" | "revoked" | "stale" | "waiting" | "failed" | "applied";
export type SafetyState = "queued" | "accepted" | "delivered" | "ack" | "failed" | "norecipient" | "outage";
