import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { StatStrip } from "@/components/ui/StatStrip";
import { getAccessDirectory } from "@/lib/platform-api/server";
import { ROLES, CAP_AREAS, accessLevel, type PlatformRole } from "@/lib/rbac/roles";
import { AccessClient, type MatrixRow } from "./AccessClient";

/**
 * /platform/access — operator directory + the roles × capability matrix. The
 * matrix is computed from the SAME ROLE_ACCESS policy that drives nav filtering
 * and the route gate — it is reference, not the boundary.
 */
export default async function AccessPage() {
  const session = await requireConsole("access");
  const canManage = mayManage(session, "access");
  // The stat strip reads the summary server-side; the operator list itself is
  // fetched by the grid through the cursor endpoint one page at a time.
  const operators = await getAccessDirectory();

  const roles = Object.keys(ROLES) as PlatformRole[];
  const matrix: MatrixRow[] = CAP_AREAS.map((area) => ({
    label: area.label,
    cells: roles.map((role) => {
      const levels = area.keys.map((k) => accessLevel(role, k));
      return levels.includes("manage") ? "manage" : levels.includes("read") ? "read" : "none";
    }),
  }));
  const roleCols = roles.map((r) => ({ key: r, label: ROLES[r].team, color: ROLES[r].color }));

  const active = operators.filter((o) => o.status === "active").length;
  const invited = operators.filter((o) => o.status === "invited").length;

  return (
    <>
      <PageHeader title="Access & roles" subtitle="Platform operator directory and the roles × capability matrix." />
      <StatStrip
        items={[
          { label: "Operators", value: String(operators.length) },
          { label: "Active", value: String(active), tone: "ok" },
          { label: "Invited", value: String(invited), tone: "warn" },
          { label: "Roles", value: String(roles.length), tone: "info" },
        ]}
      />
      <AccessClient
        canManage={canManage}
        operator={operatorOf(session)}
        matrix={matrix}
        roleCols={roleCols}
      />
    </>
  );
}
