/**
 * Which screen ids each role may reach, and how they behave in the stack.
 *
 * Two sets, both DERIVED — nothing here is a hand-maintained third list that
 * can drift from the nav registry or the route-parity table the audits check:
 *
 *   • topLevel   — the role's declared nav destinations (tabs + More menu).
 *                  Navigating to one switches destination and preserves its
 *                  stack; it is also the set a persisted route is validated
 *                  against after a restart or a role switch.
 *   • contextual — screens reached FROM a destination: the route-parity table's
 *                  remaining mobileScreens (learner detail, tutor stage, …)
 *                  plus the focused flows that own their whole viewport and are
 *                  entered by an action rather than a link (onboarding,
 *                  assessment, the IEP editors, provisioning).
 *
 * A screen in neither set is not navigable for that role. That is deliberate:
 * `pruneForRole` uses it to drop restored or role-switched history that the
 * current session has no business rendering.
 */
import { nativeDestinations, type NavRole } from "@aivo/nav-registry";
import type { Role } from "@mobile/shared";
import { WEB_TO_MOBILE_ROUTE_PARITY } from "@mobile/routeParity";
import { focusReleaseEnabled } from "@mobile/lib/releaseScope";

/**
 * Screen ids this BINARY excludes by release scope, whatever the registry and
 * the parity table say about the product as a whole.
 *
 * `parent-focus` is out of the FIRST store release (packages/mobile-store-contract
 * MOBILE_RELEASE_PROFILES). It must leave BOTH sets, not just `topLevel`:
 * `contextual` is derived from the route-parity table, which correctly still
 * carries the web `/parent/focus` row, so dropping the destination alone would
 * quietly re-admit the screen as a deep-link target. Out of both sets,
 * `isNavigable` is false and the deep link resolves to the named recovery
 * surface (ADR 0021) instead of a screen the release does not ship.
 */
function outOfReleaseScope(screen: string): boolean {
  return screen === "parent-focus" && !focusReleaseEnabled();
}

const NAV_ROLES: NavRole[] = ["learner", "parent", "teacher", "therapist", "caregiver"];

const asNavRole = (role: Role): NavRole => (NAV_ROLES as string[]).includes(role) ? (role as NavRole) : "learner";

/**
 * Focused flows that are not web routes and therefore have no route-parity row,
 * but are real screens the shell renders. Each is entered by an in-app action
 * (a button, an invitation acceptance, a completed lesson) and must be poppable
 * — before the stack existed these were the screens Android back could not
 * escape at all.
 */
const FLOW_SCREENS: Partial<Record<Role, readonly string[]>> = {
  // "link-recovery" (every role) is the named recovery surface for deep links
  // that resolve wrong-role/unsupported (ADR 0021) — a real, poppable screen,
  // so no link is ever silently dropped.
  learner: ["stage", "tutor", "complete", "tasks", "play", "badges", "gradebook", "link-recovery"],
  // "parent-focus" moved OUT of this list: the Focus Center is a declared nav
  // destination now (registry row parent/focus), not a deep-link-only flow.
  // "activation" is the activation-v2 flow screen (flag-gated in App.tsx —
  // an OFF build renders the unknown-screen surface for it, same as any
  // unregistered id, so listing it here leaks nothing).
  parent: ["onboarding", "activation", "assessment", "learner-detail", "brain-clone-watch", "brain", "change-password", "billing", "link-recovery", "parent-suggestions"],
  // "tasks" is the caregiver task respond flow (GL-F08/R19) — entered from
  // the home primary card; web renders the same feed inline on the home, so
  // there is no parity row to derive it from.
  caregiver: ["assessment", "learner-detail", "brain", "change-password", "tasks", "link-recovery"],
  teacher: [
    "assessment", "learner-detail", "learner-work", "adaptive", "provision",
    "iep-living", "iep-create", "iep-import", "change-password", "link-recovery",
  ],
  therapist: [
    "assessment", "learner-detail", "learner-work", "adaptive",
    "iep-living", "iep-create", "iep-import", "change-password", "link-recovery",
  ],
};

const cache = new Map<Role, { topLevel: ReadonlySet<string>; contextual: ReadonlySet<string> }>();

/** The role's declared nav destinations, by mobile screen id. */
export function topLevelScreens(role: Role): ReadonlySet<string> {
  return resolve(role).topLevel;
}

/** Screens the role may push onto a destination's stack. */
export function contextualScreens(role: Role): ReadonlySet<string> {
  return resolve(role).contextual;
}

/** Every screen id the role may render, top-level or contextual. */
export function isNavigable(role: Role, screen: string): boolean {
  const { topLevel, contextual } = resolve(role);
  return topLevel.has(screen) || contextual.has(screen);
}

function resolve(role: Role) {
  const hit = cache.get(role);
  if (hit) return hit;

  const navRole = asNavRole(role);
  const topLevel = new Set(
    nativeDestinations(navRole)
      .map((d) => d.mobileScreen)
      .filter((screen) => !outOfReleaseScope(screen)),
  );

  const contextual = new Set<string>();
  if(role!=="learner")contextual.add("adult-workspace");
  const parity = WEB_TO_MOBILE_ROUTE_PARITY[navRole as keyof typeof WEB_TO_MOBILE_ROUTE_PARITY];
  if (parity) {
    for (const row of Object.values(parity)) {
      for (const destination of Object.values(row.queryDestinations ?? {})) {
        if (!outOfReleaseScope(destination.mobileScreen) && !topLevel.has(destination.mobileScreen)) contextual.add(destination.mobileScreen);
      }
      if (outOfReleaseScope(row.mobileScreen)) continue;
      if (!topLevel.has(row.mobileScreen)) contextual.add(row.mobileScreen);
    }
  }
  for (const screen of FLOW_SCREENS[role] ?? []) {
    if (outOfReleaseScope(screen)) continue;
    if (!topLevel.has(screen)) contextual.add(screen);
  }

  const value = { topLevel, contextual };
  cache.set(role, value);
  return value;
}
