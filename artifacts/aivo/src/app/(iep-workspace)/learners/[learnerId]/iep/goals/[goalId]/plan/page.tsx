import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { GoalMeasurementPlanBuilder } from "@/components/iep-canonical/GoalMeasurementPlanBuilder";

/**
 * Goal Builder & measurement plan (canonical plane) —
 * `01-information-architecture.md` `/learners/:learnerId/iep/goals/:goalId/plan`.
 * `?fromRecommendationId=` pre-fills the form from an accepted agent
 * proposal's `update_measurement_plan` patch — see
 * `GoalMeasurementPlanBuilder` for the AI-suggested vs team-accepted rule.
 */
export default async function GoalMeasurementPlanPage({
  params,
  searchParams,
}: {
  params: Promise<{ learnerId: string; goalId: string }>;
  searchParams: Promise<{ fromRecommendationId?: string }>;
}) {
  const { learnerId, goalId } = await params;
  const { fromRecommendationId } = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return <GoalMeasurementPlanBuilder learnerId={learnerId} goalId={goalId} fromRecommendationId={fromRecommendationId} />;
}
