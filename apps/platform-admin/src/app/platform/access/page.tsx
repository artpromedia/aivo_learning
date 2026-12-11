import { controlPlaneEnabled } from "@/lib/control-plane";
import { Records, RecordLink } from "@/components/control-records/records";
import type { RecordQuery } from "@/lib/platform-api/control-records";
import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { StatStrip } from "@/components/ui/StatStrip";
import { readAccessDirectorySource, readAssignableRolesSource } from "@/lib/platform-api/server";
import { ROLES, CAP_AREAS, accessLevel, type PlatformRole } from "@/lib/rbac/roles";
import { AccessClient, type MatrixRow } from "./AccessClient";
import { Permission, hasPermission } from "@aivo/security/permissions";
import { getTranslations } from "next-intl/server";

/**
 * /platform/access — operator directory + the roles × capability matrix. The
 * matrix is computed from the SAME ROLE_ACCESS policy that drives nav filtering
 * and the route gate — it is reference, not the boundary.
 */
export default async function AccessPage({ searchParams }: { searchParams?: Promise<RecordQuery> }) {
  const session = await requireConsole("access");
  const enabled = controlPlaneEnabled();
  if (enabled) {
    const query = (await searchParams) ?? {};
    if (query.records === "1" || query.record !== undefined) {
      return <Records owner="access" session={session} query={query} />;
    }
  }
  const copy = await getTranslations("platformB.accessPage");
  const canManage = mayManage(session, "access");
  const canProvision = canManage && hasPermission(session.permissions, Permission.StaffProvision);
  const [src, assignableRoles] = await Promise.all([
    readAccessDirectorySource(),
    readAssignableRolesSource(),
  ]);
  const operators = src.data?.operators ?? [];

  const roles = Object.keys(ROLES) as PlatformRole[];
  const teamLabels: Record<PlatformRole, string> = {
    super: copy("teamSuper"), devops: copy("teamDevops"), finance: copy("teamFinance"),
    sales: copy("teamSales"), marketing: copy("teamMarketing"), security: copy("teamSecurity"),
    support: copy("teamSupport"), engineering: copy("teamEngineering"), care: copy("teamCare"),
  };
  const areaLabels: Record<string, string> = {
    overview: copy("areaOverview"), tenants: copy("areaTenancy"), billing: copy("areaBilling"),
    security: copy("areaTrust"), "system-health": copy("areaOperations"),
    access: copy("areaGovernance"), "intel-overview": copy("areaIntelligence"),
  };
  const matrix: MatrixRow[] = CAP_AREAS.map((area) => ({
    label: areaLabels[area.keys[0]] ?? area.label,
    cells: roles.map((role) => {
      const levels = area.keys.map((k) => accessLevel(role, k));
      return levels.includes("manage") ? "manage" : levels.includes("read") ? "read" : "none";
    }),
  }));
  const roleCols = roles.map((r) => ({ key: r, label: teamLabels[r], color: ROLES[r].color }));

  const value = (count: number) => src.data == null ? null : String(count);
  const active = operators.filter((o) => o.status === "active").length;
  const suspended = operators.filter((o) => o.status === "suspended").length;
  const credentialPending = operators.filter((o) => o.credentialPending).length;

  return (
    <>
      <PageHeader title={copy("title")} subtitle={copy("description")} />
      {enabled && <RecordLink owner="access" />}
      <StatStrip
        provenance={src}
        items={[
          { label: copy("operators"), value: value(operators.length) },
          { label: copy("active"), value: value(active), tone: "ok" },
          { label: copy("suspended"), value: value(suspended), tone: "warn" },
          { label: copy("credentialPending"), value: value(credentialPending), tone: "warn" },
          { label: copy("roles"), value: value(roles.length), tone: "info" },
        ]}
      />
      <AccessClient
        key={`${session.operatorId}:${session.wireRole}:${session.permissions.join(",")}`}
        canManage={canManage}
        canProvision={canProvision}
        selfId={session.operatorId}
        actorScope={`${session.operatorId}:${session.wireRole}:${session.permissions.join(",")}`}
        assignableRoles={assignableRoles}
        operator={operatorOf(session)}
        matrix={matrix}
        roleCols={roleCols}
      />
    </>
  );
}
