import * as React from "react";
import { getTranslations } from "next-intl/server";
import { getCurrentUser, getSession } from "@/lib/auth/session";
import { readService } from "@/lib/admin-dashboard/sources/server";
import { readVerifiedTenantIdentity } from "@/lib/admin-dashboard/tenant-identity";
import { selectSchoolForScope } from "@aivo/admin-contracts";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { SCHOOL_CONSOLE_ROLES } from "@/lib/admin/access";
import { SchoolScopeBar, type CampusOption } from "@/components/admin/SchoolScopeBar";

/**
 * School / program admin console gate + persistent scope.
 *
 * The gate is unchanged: school_admin and sped_lead reach /admin/school/*, the
 * backend re-checks role and authorizes organization + school independently
 * through the shared school-scope resolver, and platform_admin arrives only
 * through audited impersonation (design doc 03, packet A2 — it is time-boxed,
 * case-tied, customer-visible, and operator-attributed; ordinary access had
 * none of those properties, so it is gone).
 *
 * What is new is the scope bar. It was mounted per console, so campus context
 * was rebuilt on every page and reset when an administrator moved between
 * learners, staff and SPED — release blockers 1 and 2. Resolving assignments
 * once here and rendering the bar above {children} makes campus shell state.
 * Pages keep resolving their own `?school=` value against the session via
 * resolveSchoolPageScope — the bar changes where scope is DISPLAYED and
 * CHOSEN, never where it is authorized.
 *
 * The organization slot renders the REAL tenant display name from the
 * session's own memberships (readVerifiedTenantIdentity — the same verified
 * read the dashboard header uses). When that read cannot answer, the bar says
 * the name is unavailable rather than printing an internal id.
 */
interface AssignmentsPayload {
  assignments?: Array<{ schoolId: string; schoolName: string | null; role: string }>;
  primarySchoolId?: string | null;
}

export default async function SchoolAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  const t = await getTranslations("admin");

  if (!user || !SCHOOL_CONSOLE_ROLES.includes(user.role)) {
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied className="admin-permission-panel" title={t("deniedTitle")} body={t("deniedBody")} />
      </div>
    );
  }

  const session = await getSession();
  let campuses: CampusOption[] = [];
  let orgName: string | null = null;
  if (session) {
    const available = session.availableSchoolIds ?? [];
    const [assignmentsRead, identity] = await Promise.all([
      readService<AssignmentsPayload>("identity", "/api/school/assignments", session),
      session.tenantId ? readVerifiedTenantIdentity(session, session.tenantId) : null,
    ]);
    orgName = identity?.name ?? null;
    if (assignmentsRead.kind === "ok") {
      campuses = (assignmentsRead.body.assignments ?? [])
        // The session's durable claim set is the authority on which campuses
        // may be OFFERED; identity-svc re-verifies any choice server-side.
        // Legacy sessions without claims render whatever the durable
        // assignments read returned — same source of truth, older mint.
        .filter((a) => available.length === 0 || available.includes(a.schoolId))
        // A campus whose name we cannot read is not rendered as its id: an
        // opaque identifier in a scope control is how operators lose track
        // of which campus they are acting on.
        .filter((a) => !!a.schoolName)
        .map((a) => ({ id: a.schoolId, name: a.schoolName as string }));
    }
    // A failed assignments read leaves campuses empty: the bar then states
    // the organization and role and omits a switcher it cannot honestly
    // offer.
  }

  // The DEFAULT campus for this session, from the same canonical selection
  // every page uses (primary claim → sole assignment → legacy tenant alias).
  // The bar itself refines the display against `?school=` client-side.
  const selection = session?.tenantId
    ? selectSchoolForScope({
        primarySchoolId: session.schoolId ?? null,
        availableSchoolIds: session.availableSchoolIds ?? null,
        tenantId: session.tenantId,
        allowLegacyTenantAlias: true,
      })
    : null;
  const current = selection?.ok ? selection.schoolId : (campuses[0]?.id ?? null);

  return (
    <>
      <SchoolScopeBar
        orgName={orgName}
        campuses={campuses}
        current={current}
        roleLabel={t(`roles.${user.role}`)}
      />
      {children}
    </>
  );
}
