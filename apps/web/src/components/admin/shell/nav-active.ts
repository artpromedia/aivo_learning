import type { NavItem } from "@/components/shell/nav-config";

/**
 * Which admin nav item is the current page. The canonical school SPED
 * workspace (/admin/school/[schoolId]/sped) counts as the registry's
 * /admin/school/sped entry, and only the LONGEST matching href is active, so
 * a parent console never highlights alongside its child
 * (/admin/school/sped vs /admin/school/sped/reviews).
 */
export function adminNavPath(pathname: string): string {
  return /^\/admin\/school\/[^/]+\/sped$/.test(pathname) ? "/admin/school/sped" : pathname;
}

function matches(path: string, href: string): boolean {
  return path === href || (href !== "/admin" && path.startsWith(href + "/"));
}

export function isAdminNavItemActive(pathname: string, item: Pick<NavItem, "href">, all: readonly Pick<NavItem, "href">[]): boolean {
  const path = adminNavPath(pathname);
  if (!matches(path, item.href)) return false;
  return !all.some((other) => other.href.length > item.href.length && matches(path, other.href));
}
