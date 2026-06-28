import "server-only";
import { PLATFORM_NAV, type PlatformNavGroup } from "@/components/nav/platform-admin-nav";
import { canSee, type PlatformRole } from "./roles";

/**
 * Server-only: filter the grouped nav registry to the consoles a role may see.
 * Empty groups are dropped. Settings is always visible. Use this in the layout
 * so the markup/hrefs for forbidden consoles never reach the browser (the
 * command palette is fed from the SAME filtered set — no client-side leakage).
 */
export function navForRole(role: PlatformRole): PlatformNavGroup[] {
  return PLATFORM_NAV.map((g) => ({
    ...g,
    items: g.items.filter((it) => canSee(role, it.navKey)),
  })).filter((g) => g.items.length > 0);
}
