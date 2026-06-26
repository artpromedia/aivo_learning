import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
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
  // school_admin (principals) and sped_lead (school-scoped SPED administrators)
  // both land on the school overview; the overview itself adapts permission-
  // sensitive cards to the role (section 2.4 of the admin-review plan).
  if (session.role === "school_admin" || session.role === "sped_lead")
    return <SchoolOverview schoolId={session.tenantId ?? null} role={session.role} />;
  // Platform Admin is NOT a customer role and is no longer served from this app.
  // It lives on the isolated control plane at admin.aivolearning.com. Anyone who
  // reaches here with a platform role is sent to sign in (they cannot have a
  // valid enterprise session) — never rendered a platform surface here.
  redirect("/signin");
}
