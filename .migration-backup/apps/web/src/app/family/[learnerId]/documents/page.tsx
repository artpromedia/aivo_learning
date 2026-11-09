import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { FamilyDocumentsHistory } from "@/components/family-iep/home/FamilyDocumentsHistory";

/**
 * `/family/:learnerId/documents` — W5 §6.12 documents & history over the
 * reads the family scope really has (active version + notices + meetings
 * from the overview, full consent record, parent-package export).
 * Parent-role-gated like the family home.
 */
export default async function FamilyDocumentsPage({ params }: { params: Promise<{ learnerId: string }> }) {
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
  return <FamilyDocumentsHistory learnerId={learnerId} />;
}
