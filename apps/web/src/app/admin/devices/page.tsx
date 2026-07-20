import { DeviceBilling } from "@/components/admin/DeviceBilling";
import { RoleDenied } from "@/components/shell/RoleDenied";
import { requireRole } from "@/lib/auth/session";

/**
 * Device fleet & billing console (/admin/devices) — the admin surface
 * PORT-NOTES.md describes. District/school admins only: they hold
 * device:manage (sped_lead does not, per the RBAC defaults), and every
 * /api/devices route re-enforces the permission server-side.
 */
export default async function AdminDevicesPage() {
  const { user, allowed } = await requireRole(["district_admin", "school_admin"]);
  if (!allowed) return <RoleDenied user={user} />;
  return <DeviceBilling />;
}
