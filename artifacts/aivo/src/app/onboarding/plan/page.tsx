import { getCurrentUser } from "@/lib/auth/session";
import { PlanStep } from "@/components/onboarding/PlanStep";

/**
 * Parent onboarding — "Choose your plan" (step 3, right after Add-learner so
 * a learnerId exists for per-learner checkout). The role gate lives in the
 * onboarding layout; this server shell only resolves the tenant the billing
 * calls (free activation / checkout session) are scoped to.
 */
export default async function OnboardingPlanPage() {
  const user = await getCurrentUser();
  return <PlanStep tenantId={user?.tenantId} />;
}
