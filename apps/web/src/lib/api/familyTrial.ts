import { viaServiceWrite } from "./wire/transport";

export type TrialPlan = "pro" | "premium";
export interface FamilyTrialReceipt {
  learnerId: string;
  planId: TrialPlan;
  startedAt: string;
  endsAt: string;
  autoRenews: false;
  nextPlan: "free";
}

export function startFamilyTrial(learnerId: string, planId: TrialPlan) {
  return viaServiceWrite<FamilyTrialReceipt, FamilyTrialReceipt>(
    "billing", `/api/billing/learners/${encodeURIComponent(learnerId)}/trial`,
    { method: "POST", body: { planId }, contractErrors: true, accessMutation: true },
    (receipt) => {
      if (receipt?.learnerId !== learnerId || receipt.planId !== planId ||
          receipt.autoRenews !== false || receipt.nextPlan !== "free" || !Number.isFinite(Date.parse(receipt.endsAt))) {
        throw new Error("Invalid family trial confirmation");
      }
      return receipt;
    },
    async () => ({ status: "error", error: { code: "trial_unavailable", message: "Trial service unavailable.", ref: "AIVO-TRIAL" } }),
  );
}
