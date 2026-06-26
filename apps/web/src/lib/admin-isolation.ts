/**
 * Enterprise-app admin isolation (§4). Pure + dependency-free so it is
 * unit-testable and reused by middleware. The customer-facing app must never
 * expose the Platform Admin surface: any /platform/** request — or a legacy
 * /admin/platform/** path — is refused with a non-disclosing 404. Platform Admin
 * lives on the isolated control plane at admin.aivolearning.com.
 */
export function isPlatformSurfaceRequest(pathname: string): boolean {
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
