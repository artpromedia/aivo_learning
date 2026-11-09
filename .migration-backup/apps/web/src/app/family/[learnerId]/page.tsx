import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { FamilyHome } from "@/components/family-iep/home/FamilyHome";

/**
 * `/family/:learnerId` — the W5 §6.1 family IEP home over the real family
 * overview read. Parent-role-gated exactly like the existing
 * `/family/:learnerId/iep` route (a learner or staff visit gets the honest
 * denial, never a blank page); iep-svc re-enforces the guardian
 * relationship server-side on every read this page makes.
 */
export default async function FamilyHomePage({ params }: { params: Promise<{ learnerId: string }> }) {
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
  return <FamilyHome learnerId={learnerId} />;
}
