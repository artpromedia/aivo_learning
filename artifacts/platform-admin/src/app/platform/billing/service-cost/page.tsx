import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/primitives";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { canAccessServiceCost } from "@/lib/platform-api/service-cost-access";
import { ServiceCostListClient } from "./ServiceCostListClient";

export default async function ServiceCostPage() {
  const session = await requireConsole("billing");
  const t = await getTranslations("serviceCost");
  if (!canAccessServiceCost(session.role)) {
    return (
      <>
        <PageHeader title={t("title")} subtitle={t("forbidden")} />
        <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          {t("forbidden")}
        </p>
      </>
    );
  }
  return (
    <>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={<Link className="text-sm font-semibold text-aivo-primary hover:underline" href="/platform/billing">{t("backToBilling")}</Link>}
      />
      <ServiceCostListClient canManage={mayManage(session, "billing")} />
    </>
  );
}
