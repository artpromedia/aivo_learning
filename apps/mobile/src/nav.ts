import {
  NAV_REGISTRY,
  moreMenu,
  nativeDestinations,
  phoneTabs,
  type NavDestination,
  type NavRole,
} from "@aivo/nav-registry";
import type { Role } from "@mobile/shared";
import { focusReleaseEnabled } from "@mobile/lib/releaseScope";

export interface NavItem {
  id: string;
  /** Full i18n key (mobile.nav.*) — resolved with the app's translator. */
  labelKey: string;
  icon: string;
  /** Live counter this item's badge reads from, if any. */
  badgeSource?: NavDestination["badgeSource"];
}

/**
 * Registry destinations this BINARY may show, filtered by release scope.
 *
 * The nav registry is shared with the web app, which keeps every destination —
 * the web is not submitted to a store. Only the mobile artifact carries a
 * release scope, so the filter belongs here, at the one place mobile reads the
 * registry, rather than in the registry itself.
 *
 * AIVO Focus is out of the FIRST release (packages/mobile-store-contract
 * MOBILE_RELEASE_PROFILES): no tab, no More-menu row, no drawer entry. Note
 * this is reachability, not merely visibility — destinations.ts derives
 * navigability from the same filtered list, so a deep link to `parent-focus`
 * lands on the named recovery surface instead of a hidden screen.
 */
const inReleaseScope = (destination: NavDestination): boolean =>
  destination.mobileScreen !== "parent-focus" || focusReleaseEnabled();

const toItem = (destination: NavDestination): NavItem => ({
  id: destination.mobileScreen,
  labelKey: destination.nativeLabelKey,
  icon: destination.nativeIcon,
  badgeSource: destination.badgeSource,
});

/** The nav-registry roles this app can sign in as (registry roles that are
 *  also product roles — the web-only `staff` group never reaches a shell here). */
type AppNavRole = Extract<NavRole, Role>;

const isNavRole = (role: Role): role is AppNavRole =>
  role === "learner" || role === "parent" || role === "teacher" || role === "therapist" || role === "caregiver";

/**
 * Per-role navigation, generated from @aivo/nav-registry.
 *
 * This list used to be maintained by hand alongside the web sidebar config and
 * the route-parity table, and it had fallen behind all three: the parent could
 * not reach Notifications, Team or Privacy from any menu, the therapist was
 * missing Reports, the caregiver was missing Notifications, and the therapist
 * carried a Calendar item the web has no route for. One registry, no drift.
 */
export const NAV: Partial<Record<Role, NavItem[]>> = Object.fromEntries(
  (["learner", "parent", "teacher", "therapist", "caregiver"] as NavRole[]).map((role) => [
    role,
    nativeDestinations(role).filter(inReleaseScope).map(toItem),
  ]),
) as Partial<Record<Role, NavItem[]>>;

export function navFor(role: Role): NavItem[] {
  return NAV[role] ?? NAV.learner!;
}

/** The four labeled bottom tabs, in tab order. */
export function tabsFor(role: Role): NavItem[] {
  if (!isNavRole(role)) return phoneTabs("learner", "native").filter(inReleaseScope).map(toItem);
  return phoneTabs(role, "native").filter(inReleaseScope).map(toItem);
}

/** Everything behind More, split into the primary group and utilities. */
export function moreFor(role: Role): { top: NavItem[]; utility: NavItem[] } {
  const source: NavRole = isNavRole(role) ? role : "learner";
  const { top, utility } = moreMenu(source, "native");
  return {
    top: top.filter(inReleaseScope).map(toItem),
    utility: utility.filter(inReleaseScope).map(toItem),
  };
}

export const ROLES: Role[] = ["learner", "parent", "teacher", "caregiver", "therapist"];

/** Re-exported so screens can look up a destination's metadata by screen id. */
export { NAV_REGISTRY };
