/**
 * Enterprise-app admin isolation (§4). Pure + dependency-free so it is
 * unit-testable and reused by middleware. The customer-facing app must never
 * expose the Platform Admin surface: any /platform/** request — or a legacy
 * /admin/platform/** path — is refused with a non-disclosing 404. Platform Admin
 * lives on the isolated control plane at admin.aivolearning.com.
 *
 * Carve-out (GTM IA): the marketing site owns a small, ENUMERATED set of
 * public /platform pages (docs/design/marketing-gtm-aligned-v2.md §5). Exact
 * matches only — anything else under /platform/** stays refused, so a new
 * control-plane route can never leak by omission.
 */
const MARKETING_PLATFORM_PAGES = new Set([
  "/platform",
  "/platform/tour",
  "/platform/learner-profile",
  "/platform/teams",
  "/platform/insights",
  "/platform/iep-support",
]);

export function isPlatformSurfaceRequest(pathname: string): boolean {
  if (
    MARKETING_PLATFORM_PAGES.has(pathname) ||
    /^\/platform\/tour\/opengraph-image-[a-z0-9]+$/.test(pathname)
  ) {
    return false;
  }
  return (
    pathname === "/platform" ||
    pathname.startsWith("/platform/") ||
    pathname === "/admin/platform" ||
    pathname.startsWith("/admin/platform/")
  );
}

/** Org-admin surfaces are private — never index them (§16). */
export function isAdminPath(pathname: string): boolean {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}
