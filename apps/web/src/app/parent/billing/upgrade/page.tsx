import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { LearnerPlanManager } from "@/components/parent/LearnerPlanManager";

/**
 * Parent upgrade landing — the destination of the upgrade-request email
 * deep link (/parent/billing/upgrade?learnerId=…&plan=…). Shows the
 * learner's plan, Free usage, Pro subject selection, and checkout CTAs.
 */
export default async function ParentUpgradePage({
  searchParams,
}: {
  searchParams: Promise<{ learnerId?: string; plan?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const { learnerId, plan } = await searchParams;
  if (!learnerId) redirect("/parent/learners");
  const targetPlan = plan === "pro" || plan === "premium" ? plan : undefined;

  return (
    <div className="mx-auto max-w-[760px] px-6 py-8 sm:px-8" data-testid="billing-root">
      <h1 className="mb-1 font-heading text-2xl font-bold text-ink">Manage learning plan</h1>
      <p className="mb-5 text-sm text-muted">
        Review this learner&apos;s plan, included subjects, and upgrade options.
      </p>
      <LearnerPlanManager
        learnerId={learnerId}
        tenantId={user.tenantId ?? undefined}
        targetPlan={targetPlan}
      />
    </div>
  );
}
