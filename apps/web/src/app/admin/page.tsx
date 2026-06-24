import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { PlatformOverview } from "@/components/admin/PlatformOverview";
import { DistrictOverview } from "@/components/admin/DistrictOverview";
import { SchoolOverview } from "@/components/admin/SchoolOverview";

export default async function AdminOverviewPage() {
  const session = await getSession();
  if (!session) redirect("/signin");
  // District/school admins render their own scoped console. The caller's tenant
  // UUID (their district id, or for a school admin their school id) comes from
  // the session and is passed to the real, tenant-scoped overview endpoint.
  if (session.role === "district_admin")
    return <DistrictOverview districtId={session.tenantId ?? null} />;
  if (session.role === "school_admin")
    return <SchoolOverview schoolId={session.tenantId ?? null} />;
  return <PlatformOverview />;
}
