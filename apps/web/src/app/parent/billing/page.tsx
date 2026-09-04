import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { HouseholdBillingCenter } from "@/components/parent/billing/HouseholdBillingCenter";

/**
 * Parent billing center (household multi-learner billing) — one row per
 * learner subscription: each learner keeps their own plan, position, and
 * price; the graduated additional-learner discount and both totals are
 * server-calculated. Design ref: multi-learner pricing spec, screen 04.
 */
export default async function ParentBillingCenterPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6" data-testid="household-billing-root">
      <HouseholdBillingCenter parentId={user.id} />
    </div>
  );
}
