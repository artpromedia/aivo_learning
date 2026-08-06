/**
 * Active-route matching for the shell (command-center spec §7): exact match,
 * or prefix match for nested routes — so /platform/tenants stays lit on
 * /platform/tenants/t_123. The overview ("/platform") matches only exactly,
 * otherwise it would glow on every console.
 */
export function isNavItemActive(pathname: string, href: string): boolean {
  return pathname === href || (href !== "/platform" && pathname.startsWith(href + "/"));
}
