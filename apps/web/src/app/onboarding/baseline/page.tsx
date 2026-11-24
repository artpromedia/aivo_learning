import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/**
 * Preserve bookmarked onboarding URLs without rendering an ungated client-scored quiz.
 * A learner-scoped bookmark opens that learner's server-scored baseline: discovery
 * preparation is optional (owner decision), so the bookmark is never parked on the
 * preparation board, which stays reachable from the baseline and readiness pages.
 */
export default async function BaselinePage({
  searchParams,
}: {
  searchParams: Promise<{ learnerId?: string | string[] }>;
}) {
  const { learnerId } = await searchParams;
  if (typeof learnerId === "string" && learnerId.trim()) {
    redirect(`/onboarding/baseline-adaptive?${new URLSearchParams({ learnerId }).toString()}`);
  }
  redirect("/onboarding/baseline-adaptive");
}
