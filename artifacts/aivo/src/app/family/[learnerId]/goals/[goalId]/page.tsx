import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { FamilyGoalExplanation } from "@/components/family-iep/home/FamilyGoalExplanation";

/**
 * `/family/:learnerId/goals/:goalId` — W5 §6.2 goal explanation over the
 * real family overview goal row. Parent-role-gated like the family home.
 */
export default async function FamilyGoalPage({
  params,
}: {
  params: Promise<{ learnerId: string; goalId: string }>;
}) {
  const { learnerId, goalId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  if (user.role !== "parent") {
    const t = await getTranslations("familyIep.home");
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied title={t("gateTitle")} body={t("gateBody")} actionLabel={t("gateAction")} actionHref="/" />
      </div>
    );
  }
  return <FamilyGoalExplanation learnerId={learnerId} goalId={goalId} />;
}
