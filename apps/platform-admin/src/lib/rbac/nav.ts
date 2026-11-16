import "server-only";
import { hasPermission } from "@aivo/security/permissions";
import { PLATFORM_NAV, type PlatformNavGroup } from "@/components/nav/platform-admin-nav";
import { canSee, NAV_PERMISSION, type PlatformRole } from "./roles";

/**
 * Server-only: filter the grouped nav registry to the consoles a role may see
 * AND the session's effective permissions allow.
 * Empty groups are dropped. Settings is always visible. Use this in the layout
 * so the markup/hrefs for forbidden consoles never reach the browser (the
 * command palette is fed from the SAME filtered set — no client-side leakage).
 */
export function navForRole(role: PlatformRole, permissions?: readonly string[]): PlatformNavGroup[] {
  return PLATFORM_NAV.map((g) => ({
    ...g,
    items: g.items.filter((it) => {
      if (!canSee(role, it.navKey)) return false;
      if (!permissions) return true;
      const perm = NAV_PERMISSION[it.navKey];
      return !perm || hasPermission(permissions, perm);
    }),
  })).filter((g) => g.items.length > 0);
}
