import { ContinuityInbox } from "@/components/admin/ContinuityInbox";
import { RoleDenied } from "@/components/shell/RoleDenied";
import { requireRole } from "@/lib/auth/session";

export default async function ContinuityInboxPage() {
  const { user, allowed } = await requireRole(["school_admin", "district_admin"]);
  if (!allowed) return <RoleDenied user={user} />;
  return <ContinuityInbox key={JSON.stringify([user.id, user.tenantId])} />;
}
