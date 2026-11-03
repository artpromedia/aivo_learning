import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { DistrictDeployment } from "@/components/admin/DistrictDeployment";
import { getSession } from "@/lib/auth/session";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";

export const dynamic = "force-dynamic";

/**
 * District "Deploy to schools". The district layout gates this route; the
 * district comes from the verified session and billing-svc re-checks role +
 * district scope on every read and assignment.
 */
export default async function DistrictDeploymentPage() {
  const session = await getSession();
  if (!session) redirect("/signin");
  const t = await getTranslations("admin.nav");
  return (
    <div className="flex flex-col gap-4">
      <AdminPageHeader title={t("deployment")} />
      <DistrictDeployment districtTenantId={session.tenantId ?? null} />
    </div>
  );
}
