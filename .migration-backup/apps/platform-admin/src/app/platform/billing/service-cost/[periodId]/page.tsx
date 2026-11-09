import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/primitives";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { canAccessServiceCost } from "@/lib/platform-api/service-cost-access";
import { ServiceCostDetailClient } from "../ServiceCostDetailClient";

export default async function ServiceCostPeriodPage({ params }: { params: Promise<{ periodId: string }> }) {
  const [{ periodId }, session, t] = await Promise.all([
    params,
    requireConsole("billing"),
    getTranslations("serviceCost"),
  ]);
  if (!canAccessServiceCost(session.role)) {
    return (
      <>
        <PageHeader title={t("detailTitle")} subtitle={t("forbidden")} />
        <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          {t("forbidden")}
        </p>
      </>
    );
  }
  return (
    <>
      <PageHeader title={t("detailTitle")} subtitle={t("detailSubtitle")} />
      <ServiceCostDetailClient periodId={periodId} canManage={mayManage(session, "billing")} />
    </>
  );
}
