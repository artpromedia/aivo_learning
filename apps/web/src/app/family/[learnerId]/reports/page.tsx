import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { FamilyReleasedReports } from "@/components/family-iep/engage/FamilyReleasedReports";

/**
 * `/family/:learnerId/reports` — released progress reports with a download
 * and a receipt. Parent-role-gated like the rest of the family area; which
 * learners a parent may read is decided by the canonical service per call.
 */
export default async function FamilyReportsPage({ params }: { params: Promise<{ learnerId: string }> }) {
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
  return <FamilyReleasedReports learnerId={learnerId} />;
}
