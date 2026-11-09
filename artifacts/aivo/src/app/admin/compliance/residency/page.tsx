import { ResidencyConsole } from "@/components/admin/ResidencyConsole";
import { RoleDenied } from "@/components/shell/RoleDenied";
import { requireRole } from "@/lib/auth/session";

/**
 * Data-residency policy console. Org-admin only (district/school admins hold
 * trust:manage; the /api/residency routes re-enforce it server-side).
 */
export default async function AdminResidencyPage() {
  const { user, allowed } = await requireRole(["district_admin", "school_admin"]);
  if (!allowed) return <RoleDenied user={user} />;
  return <ResidencyConsole />;
}
