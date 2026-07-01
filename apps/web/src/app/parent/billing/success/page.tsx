import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";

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
  searchParams: Promise<{ learnerId?: string; plan?: string; session_id?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const { learnerId, plan } = await searchParams;
  const planLabel = plan === "premium" ? "AIVO Premium" : plan === "pro" ? "AIVO Pro" : "your new plan";
  const backHref = learnerId ? `/parent/learners/${encodeURIComponent(learnerId)}` : "/parent/learners";

  return (
    <div className="mx-auto max-w-[560px] px-6 py-16 text-center sm:px-8">
      <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M20 6 9 17l-5-5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <h1 className="mb-2 font-heading text-2xl font-bold text-ink">Payment received — thank you!</h1>
      <p className="mb-1 text-[15px] text-muted">
        Your subscription to <span className="font-semibold text-ink">{planLabel}</span> is being activated.
      </p>
      <p className="mb-7 text-sm text-muted">
        This usually takes a few moments while we confirm the payment with Stripe. Your learner&apos;s
        plan and subjects will update automatically — no need to pay again.
      </p>
      <div className="flex flex-col items-center gap-3">
        <Link
          href={backHref}
          className="rounded-[11px] bg-pink-700 px-6 py-3 text-[14px] font-extrabold text-white hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          Back to my learner
        </Link>
        <Link href="/parent/learners" className="text-[13px] font-semibold text-muted underline hover:text-ink">
          View all learners
        </Link>
      </div>
    </div>
  );
}
