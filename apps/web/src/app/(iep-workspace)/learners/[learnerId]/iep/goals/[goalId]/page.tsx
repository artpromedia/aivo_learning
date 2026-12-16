import { getLocale } from "next-intl/server";
import { oneProductIepEnabled } from "@/lib/one-product/area-flags";
import { iepPresentation } from "@/app/(iep-workspace)/presentation";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { GoalProgressDetail } from "@/components/iep-canonical/GoalProgressDetail";

/**
 * Goal Progress (canonical plane) — design_handoff_iep_agent
 * `01-information-architecture.md` `/learners/:learnerId/iep/goals/:goalId`.
 * Flag-gated inside `GoalProgressDetail` itself (via the `/api/iep-canonical/*`
 * proxy) so this page renders the honest "not enabled" state rather than a
 * broken screen for a tenant that hasn't cut over.
 */
export default async function GoalProgressPage({
  params,
}: {
  params: Promise<{ learnerId: string; goalId: string }>;
}) {
  const { learnerId, goalId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  if (user.role !== "parent" && await oneProductIepEnabled()) {
    return <GoalProgressDetail key={goalId} learnerId={learnerId} goalId={goalId} presentation={iepPresentation(await getLocale())} />;
  }
  return <GoalProgressDetail learnerId={learnerId} goalId={goalId} />;
}
