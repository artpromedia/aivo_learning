/**
 * Active-route matching for the shell (command-center spec §7): exact match,
 * or prefix match for nested routes — so /platform/tenants stays lit on
 * /platform/tenants/t_123. The overview ("/platform") matches only exactly,
 * otherwise it would glow on every console.
 */
export function isNavItemActive(pathname: string, href: string): boolean {
  return pathname === href || (href !== "/platform" && pathname.startsWith(href + "/"));
}

interface MatchableGroup {
  items: { href: string }[];
}

/**
 * The single most specific nav item for a pathname, and the group holding it.
 * Longest matching href wins, so /platform/intel/sources lights "Curriculum
 * Sources" rather than the /platform/intel overview it is nested under.
 */
export function resolveActiveNav<G extends MatchableGroup>(
  pathname: string,
  groups: G[],
): { group: G; item: G["items"][number] } | undefined {
  let best: { group: G; item: G["items"][number] } | undefined;
  for (const group of groups) {
    for (const item of group.items) {
      if (!isNavItemActive(pathname, item.href)) continue;
      if (!best || item.href.length > best.item.href.length) best = { group, item };
    }
  }
  return best;
}
