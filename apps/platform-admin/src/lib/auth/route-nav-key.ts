import { OPERATOR_MENU_ITEM, PLATFORM_NAV } from "@/components/nav/platform-admin-nav";
export { PLATFORM_PATHNAME_HEADER } from "@/lib/security/request-gate";

interface RouteEntry {
  href: string;
  navKey: string;
}

// Longest-prefix table built from the single nav registry so nested routes
// (e.g. `/platform/coupons/campaigns` → `campaigns`, `/platform/content/sufficiency`
// → `content-sufficiency`, `/platform/intel/sources` → `intel-sources`) beat
// their parent prefix (`/platform/coupons`, `/platform/content`, `/platform/intel`).
// Exact `/platform` is handled separately so unknown `/platform/*` routes (like
// `/platform/denied` or 404s) do not falsely map to `overview`.
const PREFIX_ROUTES: readonly RouteEntry[] = [
  ...PLATFORM_NAV.flatMap((group) =>
    group.items
      .filter((item) => item.href !== "/platform")
      .map((item) => ({ href: item.href, navKey: item.navKey })),
  ),
  { href: OPERATOR_MENU_ITEM.href, navKey: OPERATOR_MENU_ITEM.navKey },
  // Privacy request & DSAR job routes live under `/platform/privacy/*` and are
  // authorized under the `compliance` console.
  { href: "/platform/privacy", navKey: "compliance" },
].sort((a, b) => b.href.length - a.href.length);

/**
 * Resolve a `/platform/...` request pathname to the console `navKey` that owns
 * it, or `null` for non-console paths (such as `/platform/denied` or unknown
 * routes). Always paired with `requireConsole(navKey)` in the page itself as
 * defense-in-depth.
 */
export function navKeyForPlatformPath(pathname: string): string | null {
  const normalized = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  if (normalized === "/platform") return "overview";
  for (const entry of PREFIX_ROUTES) {
    if (normalized === entry.href || normalized.startsWith(`${entry.href}/`)) {
      return entry.navKey;
    }
  }
  return null;
}
