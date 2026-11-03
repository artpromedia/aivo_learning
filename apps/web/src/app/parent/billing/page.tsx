import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { HouseholdBillingCenter } from "@/components/parent/billing/HouseholdBillingCenter";
import { CheckoutStatusPanel } from "@/components/parent/billing/CheckoutStatusPanel";

/**
 * Parent billing center (household multi-learner billing) — one row per
 * learner subscription: each learner keeps their own plan, position, and
 * price; the graduated additional-learner discount and both totals are
 * server-calculated. Design ref: multi-learner pricing spec, screen 04.
 */
export default async function ParentBillingCenterPage({
  searchParams,
}: {
  searchParams: Promise<{ added?: string; learnerId?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const { added, learnerId } = await searchParams;
  const t = await getTranslations("billing.page");
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6" data-testid="household-billing-root">
      {added === "1" ? (
        <div className="mb-6 rounded-panel border border-default bg-card px-5 py-8 sm:px-8">
          <CheckoutStatusPanel
            learnerId={learnerId ?? null}
            planLabel={t("individualPlan")}
            headingLevel="h2"
            backHref={learnerId ? `/parent/learners/${encodeURIComponent(learnerId)}` : "/parent/learners"}
          />
        </div>
      ) : null}
      <HouseholdBillingCenter parentId={user.id} />
    </div>
  );
}
