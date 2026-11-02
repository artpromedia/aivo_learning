/**
 * @aivo/nav-registry — one typed navigation registry for every AIVO shell.
 *
 * apps/web/src/components/shell/nav-config.tsx and apps/mobile/src/nav.ts are
 * both thin adapters over this list, and the route-parity audit asserts that
 * every registry destination is declared in routeParity.ts. Adding a screen is
 * one edit here, not three that drift.
 */
export { NAV_REGISTRY, ROUTE_ALIASES } from "./registry";
export { NAV_SECTIONS } from "./types";
export type {
  NavDestination,
  NavRole,
  NavPriority,
  NavSection,
  PhoneTab,
  BadgeSource,
} from "./types";

import { NAV_REGISTRY } from "./registry";
import { NAV_SECTIONS, type NavDestination, type NavRole, type NavSection } from "./types";

const onWeb = (d: NavDestination) => d.platform !== "mobileOnly";
const onNative = (d: NavDestination) => d.platform !== "webOnly";
const primary = (d: NavDestination) => !d.contextualOnly;

/** Every destination declared for a role, in registry (design) order. */
export function destinationsFor(role: NavRole): NavDestination[] {
  return NAV_REGISTRY.filter((d) => d.role === role);
}

/** Destinations the web shells render (desktop sidebar, tablet rail, mobile web). */
export function webDestinations(role: NavRole): NavDestination[] {
  return destinationsFor(role).filter(onWeb).filter(primary);
}

/** Destinations the native shells render (tabs + More). */
export function nativeDestinations(role: NavRole): NavDestination[] {
  return destinationsFor(role).filter(onNative).filter(primary);
}

/**
 * The four phone tabs, in tab order. Exactly four by construction — the
 * registry test fails if a role declares more, fewer, or a duplicate slot.
 */
export function phoneTabs(role: NavRole, platform: "web" | "native" = "web"): NavDestination[] {
  const source = platform === "native" ? nativeDestinations(role) : webDestinations(role);
  return source
    .filter((d) => d.phoneTab !== null)
    .sort((a, b) => (a.phoneTab ?? 0) - (b.phoneTab ?? 0));
}

/** Everything that is not a phone tab, grouped as the More menu renders it. */
export function moreMenu(
  role: NavRole,
  platform: "web" | "native" = "web",
): { top: NavDestination[]; utility: NavDestination[] } {
  const source = platform === "native" ? nativeDestinations(role) : webDestinations(role);
  const rest = source.filter((d) => d.phoneTab === null);
  return {
    top: rest.filter((d) => d.priority <= 1),
    utility: rest.filter((d) => d.priority === 2),
  };
}

/** Sidebar groups in heading order, empty sections omitted. */
export function desktopSections(role: NavRole): { section: NavSection; items: NavDestination[] }[] {
  const items = webDestinations(role);
  return NAV_SECTIONS.map((section) => ({
    section,
    items: items.filter((d) => d.desktopSection === section),
  })).filter((group) => group.items.length > 0);
}

/** The seven desktop primary destinations; remaining routes belong in More. */
export function desktopPrimaryDestinations(role: NavRole): NavDestination[] {
  return webDestinations(role).slice(0, 7);
}

/** Desktop destinations beyond the seven-item primary-navigation limit. */
export function desktopMoreDestinations(role: NavRole): NavDestination[] {
  return webDestinations(role).slice(7);
}

/** Tablet rail items (icon + label, always visible); the rest go in the drawer. */
export function railDestinations(role: NavRole): NavDestination[] {
  return webDestinations(role)
    .filter((d) => d.tablet === "rail")
    .slice(0, 6);
}

export function drawerDestinations(role: NavRole): NavDestination[] {
  const railIds = new Set(railDestinations(role).map((d) => d.id));
  return webDestinations(role).filter((d) => d.tablet === "drawer" || !railIds.has(d.id));
}

/** Look up a destination by the mobile screen id the native shell switches on. */
export function destinationByScreen(role: NavRole, mobileScreen: string): NavDestination | undefined {
  return destinationsFor(role).find((d) => d.mobileScreen === mobileScreen);
}

/**
 * Does a pathname sit under a route pattern? `[param]` segments match any one
 * segment, so /parent/learners/abc/iep matches /parent/learners/[learnerId]/iep.
 * Returns the number of literal segments matched (the specificity score), or
 * -1 for no match.
 */
function matchScore(pattern: string, pathname: string): number {
  const patternParts = pattern.split("/").filter(Boolean);
  const pathParts = pathname.split("/").filter(Boolean);
  if (pathParts.length < patternParts.length) return -1;
  let literals = 0;
  for (let i = 0; i < patternParts.length; i++) {
    const part = patternParts[i];
    if (part.startsWith("[") && part.endsWith("]")) continue;
    if (part !== pathParts[i]) return -1;
    literals++;
  }
  return literals;
}

/**
 * The destination a web pathname belongs to — used for `aria-current="page"`
 * and the topbar area label. The most specific pattern wins, so
 * /parent/learners/123/iep highlights Living IEP rather than Learners.
 */
export function destinationForPath(role: NavRole, pathname: string): NavDestination | undefined {
  let best: NavDestination | undefined;
  let bestScore = -1;
  for (const destination of webDestinations(role)) {
    if (!destination.route) continue;
    const score = matchScore(destination.route, pathname);
    if (score > bestScore) {
      best = destination;
      bestScore = score;
    }
  }
  return best;
}
