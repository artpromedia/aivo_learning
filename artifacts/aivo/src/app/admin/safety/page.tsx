import { SafetyReviewQueue } from "@/components/admin/SafetyReviewQueue";
import { RoleDenied } from "@/components/shell/RoleDenied";
import { requireRole } from "@/lib/auth/session";

/**
 * Trust & safety review queue. Org-admin only (district/school admins hold
 * trust:manage; the /api/trust routes re-enforce it server-side). SPED leads
 * are intentionally excluded — they do not hold trust:manage.
 */
export default async function AdminSafetyPage() {
  const { user, allowed } = await requireRole(["district_admin", "school_admin"]);
  if (!allowed) return <RoleDenied user={user} />;
  return <SafetyReviewQueue />;
}
