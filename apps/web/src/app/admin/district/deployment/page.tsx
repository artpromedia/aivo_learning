import { redirect } from "next/navigation";
import { DistrictDeployment } from "@/components/admin/DistrictDeployment";
import { getSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/**
 * District "Deploy to schools". The district layout gates this route; the
 * district comes from the verified session and billing-svc re-checks role +
 * district scope on every read and assignment.
 */
export default async function DistrictDeploymentPage() {
  const session = await getSession();
  if (!session) redirect("/signin");
  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-heading text-2xl font-bold text-ink">Deploy to schools</h1>
      <DistrictDeployment districtTenantId={session.tenantId ?? null} />
    </div>
  );
}
