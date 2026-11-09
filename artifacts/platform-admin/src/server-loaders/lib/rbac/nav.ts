/**
 * Browser replacement for lib/rbac/nav (server-only in Next). The role comes
 * from the server-verified session view; filtering is identical. Note: in the
 * SPA the nav registry itself is part of the bundle, so forbidden console
 * hrefs are filtered from the DOM but not from the JS chunk. Routes remain
 * gated server-side by requireConsole on every page.
 */
import { PLATFORM_NAV, type PlatformNavGroup } from "@/components/nav/platform-admin-nav";
import { canSee, type PlatformRole } from "@/lib/rbac/roles";

export function navForRole(role: PlatformRole): PlatformNavGroup[] {
  return PLATFORM_NAV.map((g) => ({
    ...g,
    items: g.items.filter((it) => canSee(role, it.navKey)),
  })).filter((g) => g.items.length > 0);
}
