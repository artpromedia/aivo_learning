import { AdminSettingsClient } from "@/components/admin/AdminSettingsClient";
import { RoleDenied } from "@/components/shell/RoleDenied";
import { requireRole } from "@/lib/auth/session";

export default async function AdminSettingsPage() {
  const { user, allowed } = await requireRole([
    "platform_admin",
    "district_admin",
    "school_admin",
    "sped_lead",
  ]);
  if (!allowed) return <RoleDenied user={user} />;
  return <AdminSettingsClient user={user} />;
}
