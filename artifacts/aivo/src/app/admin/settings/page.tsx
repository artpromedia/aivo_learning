import { AdminSettingsClient } from "@/components/admin/AdminSettingsClient";
import { RoleDenied } from "@/components/shell/RoleDenied";
import { requireRole } from "@/lib/auth/session";
import { ADMIN_SETTINGS_ROLES } from "@/lib/admin/access";

/**
 * Shared admin account + settings surface. Organization roles only: a platform
 * operator's settings (passkeys, API keys, notification preferences) live in
 * the control plane's own Operator settings console, not here. Removing
 * `platform_admin` also removes the last route in the customer app that would
 * have rendered for a control-plane session (packet A2).
 */
export default async function AdminSettingsPage() {
  const { user, allowed } = await requireRole([...ADMIN_SETTINGS_ROLES]);
  if (!allowed) return <RoleDenied user={user} />;
  return <AdminSettingsClient user={user} />;
}
