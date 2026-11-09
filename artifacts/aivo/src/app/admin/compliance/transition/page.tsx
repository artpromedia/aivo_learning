import { TransitionComplianceConsole } from "@/components/admin/TransitionComplianceConsole";
import { RoleDenied } from "@/components/shell/RoleDenied";
import { requireRole } from "@/lib/auth/session";

/**
 * IDEA transition compliance (Indicator 13/14) report. Org-oversight roles —
 * the same set /api/transition/compliance's authorizeDistrictOversight admits
 * (district/school admins + SPED leads, who own this domain).
 */
export default async function AdminTransitionCompliancePage() {
  const { user, allowed } = await requireRole(["district_admin", "school_admin", "sped_lead"]);
  if (!allowed) return <RoleDenied user={user} />;
  return <TransitionComplianceConsole />;
}
