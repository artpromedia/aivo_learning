import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { FamilyProgressExplanation } from "@/components/family-iep/home/FamilyProgressExplanation";

/**
 * `/family/:learnerId/progress` — W5 §6.3 progress explanation over the real
 * worded goal-progress list. Parent-role-gated like the family home.
 */
export default async function FamilyProgressPage({ params }: { params: Promise<{ learnerId: string }> }) {
  const { learnerId } = await params;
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
  return <FamilyProgressExplanation learnerId={learnerId} />;
}
