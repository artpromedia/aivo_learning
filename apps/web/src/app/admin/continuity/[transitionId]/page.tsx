import { ContinuityDecisionDetail } from "@/components/admin/ContinuityInbox";
import { RoleDenied } from "@/components/shell/RoleDenied";
import { requireRole } from "@/lib/auth/session";

export default async function ContinuityDetailPage() {
  const { user, allowed } = await requireRole(["school_admin", "district_admin"]);
  if (!allowed) return <RoleDenied user={user} />;
  return <ContinuityDecisionDetail key={JSON.stringify([user.id, user.tenantId])} actorId={user.id} />;
}
