import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { LearnerPlanManager } from "@/components/parent/LearnerPlanManager";
import { ParentSectionHeader } from "@/components/parent/inner/ParentSectionHeader";

/**
 * Parent upgrade landing — the destination of the upgrade-request email
 * deep link (/parent/billing/upgrade?learnerId=…&plan=…). Shows the
 * learner's plan, Free usage, Pro subject selection, and checkout CTAs.
 */
export default async function ParentUpgradePage({
  searchParams,
}: {
  searchParams: Promise<{ learnerId?: string; plan?: string; voucher?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const { learnerId, plan, voucher } = await searchParams;
  if (!learnerId) redirect("/parent/learners");
  const targetPlan = plan === "pro" || plan === "premium" ? plan : undefined;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6" data-testid="billing-root">
      <ParentSectionHeader
        level={1}
        title="Manage learning plan"
        description={
          <>
            Review this learner&apos;s plan, included subjects, and upgrade options.
          </>
        }
      />
      <LearnerPlanManager
        learnerId={learnerId}
        tenantId={user.tenantId ?? undefined}
        targetPlan={targetPlan}
        voucherCode={voucher}
      />
    </div>
  );
}
