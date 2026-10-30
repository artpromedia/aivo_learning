import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { StatStrip } from "@/components/ui/StatStrip";
import { readAccessDirectorySource, readAssignableRolesSource } from "@/lib/platform-api/server";
import { ROLES, CAP_AREAS, accessLevel, type PlatformRole } from "@/lib/rbac/roles";
import { AccessClient, type MatrixRow } from "./AccessClient";
import { Permission, hasPermission } from "@aivo/security/permissions";

/**
 * /platform/access — operator directory + the roles × capability matrix. The
 * matrix is computed from the SAME ROLE_ACCESS policy that drives nav filtering
 * and the route gate — it is reference, not the boundary.
 */
export default async function AccessPage() {
  const session = await requireConsole("access");
  const canManage = mayManage(session, "access");
  const canProvision = canManage && hasPermission(session.permissions, Permission.StaffProvision);
  const [src, assignableRoles] = await Promise.all([
    readAccessDirectorySource(),
    readAssignableRolesSource(),
  ]);
  const operators = src.data?.operators ?? [];

  const roles = Object.keys(ROLES) as PlatformRole[];
  const matrix: MatrixRow[] = CAP_AREAS.map((area) => ({
    label: area.label,
    cells: roles.map((role) => {
      const levels = area.keys.map((k) => accessLevel(role, k));
      return levels.includes("manage") ? "manage" : levels.includes("read") ? "read" : "none";
    }),
  }));
  const roleCols = roles.map((r) => ({ key: r, label: ROLES[r].team, color: ROLES[r].color }));

  const value = (count: number) => src.data == null ? null : String(count);
  const active = operators.filter((o) => o.status === "active").length;
  const suspended = operators.filter((o) => o.status === "suspended").length;
  const credentialPending = operators.filter((o) => o.credentialPending).length;

  return (
    <>
      <PageHeader title="Access & roles" subtitle="Platform operator directory and the roles × capability matrix." />
      <StatStrip
        provenance={src}
        items={[
          { label: "Operators", value: value(operators.length) },
          { label: "Active", value: value(active), tone: "ok" },
          { label: "Suspended", value: value(suspended), tone: "warn" },
          { label: "Temporary credential pending", value: value(credentialPending), tone: "warn" },
          { label: "Roles", value: value(roles.length), tone: "info" },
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
