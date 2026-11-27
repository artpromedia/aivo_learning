import { redirect } from "next/navigation";
import { selectSchoolForScope } from "@aivo/admin-contracts";
import { getSession } from "@/lib/auth/session";
import { isIepCanonicalEnabledForTenant } from "@/server/services/iep/cutover";
import { SchoolSpedWorkspace } from "@/components/admin/SchoolSpedWorkspace";
import { SchoolSpedWorkspaceCanonical } from "@/components/iep-canonical/SchoolSpedWorkspaceCanonical";
import { normalizeWorkspaceTab } from "@/components/iep-canonical/schoolWorkspaceTabs";

export default async function SchoolSpedWorkspacePage({
  params, searchParams,
}: {
  params: Promise<{ schoolId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ schoolId }, query, session] = await Promise.all([params, searchParams, getSession()]);
  if (!session) redirect("/signin");
  if (!session.tenantId || (session.role !== "school_admin" && session.role !== "sped_lead")) redirect("/admin");
  const scope = selectSchoolForScope({
    requestedSchoolId: schoolId, primarySchoolId: session.schoolId ?? null,
    availableSchoolIds: session.availableSchoolIds ?? null, tenantId: session.tenantId,
    allowLegacyTenantAlias: true,
  });
  if (!scope.ok) redirect("/admin");
  const tab = normalizeWorkspaceTab(query.tab);
  if (await isIepCanonicalEnabledForTenant(session.tenantId)) {
    return <SchoolSpedWorkspaceCanonical schoolId={scope.schoolId} initialTab={tab} />;
  }
  const section = tab === "deadlines" ? "reviews" : tab === "overview" && query.section === "interventions" ? "interventions" : tab;
  return <SchoolSpedWorkspace schoolId={scope.schoolId} section={section} viewerRole={session.role} />;
}
