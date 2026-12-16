import { redirect } from "next/navigation";
import { selectSchoolForScope } from "@aivo/admin-contracts";
import { adminDashboardsV3Enabled } from "@/lib/admin/admin-dashboards-v3";
import { PlanReviewQueue } from "@/components/admin/v3/PlanReviewQueue";
import { readLegacyPlanReviews } from "./readLegacyPlanReviews";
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
  const canonical = await isIepCanonicalEnabledForTenant(session.tenantId);
  // D14 step 6. Rebuild this tab as the one named review queue. The retired
  // /admin/school/sped/reviews URL still redirects here with its filter.
  if (tab === "deadlines" && await adminDashboardsV3Enabled()) {
    // The canonical BFF performs two more checks in the client. Never
    // serialize a preview into its server component payload.
    const legacyResult = canonical ? undefined : await readLegacyPlanReviews(session, scope.schoolId);
    return (
      <PlanReviewQueue
        key={`${canonical ? "canonical" : "legacy"}-${scope.schoolId}`}
        legacyResult={legacyResult}
        schoolId={scope.schoolId}
        canonical={canonical}
        legacyAlias={scope.source === "legacy_tenant_alias"}
        initialFilter={typeof query.filter === "string" ? query.filter : undefined}
      />
    );
  }
  if (canonical) {
    return <SchoolSpedWorkspaceCanonical schoolId={scope.schoolId} initialTab={tab} />;
  }
  const section = tab === "deadlines" ? "reviews" : tab === "overview" && query.section === "interventions" ? "interventions" : tab;
  return <SchoolSpedWorkspace schoolId={scope.schoolId} section={section} viewerRole={session.role} />;
}
