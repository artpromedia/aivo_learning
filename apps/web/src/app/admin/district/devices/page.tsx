import { DistrictDeviceConsole } from "@/components/admin/DistrictDeviceConsole";
import { RoleDenied } from "@/components/shell/RoleDenied";
import { requireRole } from "@/lib/auth/session";

/**
 * District device fleet console (/admin/district/devices) — tenant-scoped
 * device ops for the org-admin roles holding device:manage (sped_lead does
 * not, per the RBAC defaults); every /api/devices route re-enforces the
 * permission server-side. The cross-tenant fleet console is a platform
 * surface (apps/platform-admin) and intentionally does NOT live here.
 */
export default async function DistrictDevicesPage() {
  const { user, allowed } = await requireRole(["district_admin", "school_admin"]);
  if (!allowed) return <RoleDenied user={user} />;
  return <DistrictDeviceConsole />;
}
