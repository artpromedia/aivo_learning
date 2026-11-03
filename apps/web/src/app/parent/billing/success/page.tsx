import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { CheckoutStatusPanel } from "@/components/parent/billing/CheckoutStatusPanel";
import { ParentSectionCard } from "@/components/parent/inner/ParentSectionHeader";

/**
 * Post-checkout landing — the Stripe `success_url` for the BFF checkout fallback
 * (F-34). Stripe redirects here after a completed Checkout Session. Confirms the
 * subscription is being activated and routes the parent back to their learner.
 * (Entitlement activation happens asynchronously via the signed Stripe webhook →
 * `billing.plan.activated`; this page is the human-facing confirmation, not the
 * activation itself, so it never fakes a "paid" state it can't verify here.)
 */
export default async function ParentBillingSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ learnerId?: string; plan?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const { learnerId, plan } = await searchParams;
  const planLabel = plan === "premium" ? "Aivo Premium" : plan === "pro" ? "Aivo Pro" : "your new plan";
  const backHref = learnerId ? `/parent/learners/${encodeURIComponent(learnerId)}` : "/parent/learners";

  return (
    <div className="mx-auto max-w-xl px-4 py-12 sm:px-6 sm:py-16">
      <ParentSectionCard as="div" className="sm:p-8">
        <CheckoutStatusPanel learnerId={learnerId ?? null} planLabel={planLabel} backHref={backHref} />
      </ParentSectionCard>
    </div>
  );
}
