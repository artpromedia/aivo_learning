/**
 * FIRST-RELEASE SCOPE — the BEHAVIOURAL half.
 *
 * release-scope.test.ts (node) proves the gate exists and is wired into every
 * reachability path by reading source. This suite proves the wiring actually
 * WORKS, by running the real nav and destination modules under each release
 * profile and asking them what a parent can reach. A gate accidentally wired
 * to a constant passes the structural test and fails this one.
 *
 * Both directions are asserted deliberately. "Focus is absent when the flag is
 * off" alone would also pass if the Focus destination had simply been deleted
 * from the registry — which is exactly what the brief forbids ("do not delete
 * the future Focus implementation"). Asserting it comes BACK when the flag is
 * on is what proves the feature was excluded rather than destroyed.
 */
import { NAV_REGISTRY } from "@aivo/nav-registry";

const FOCUS_SCREEN = "parent-focus";

type NavModule = typeof import("@mobile/nav");
type DestinationsModule = typeof import("@mobile/navigation/destinations");

/**
 * Load the nav modules fresh under a given flag value. Both modules memoize
 * (nav.ts builds NAV at module scope; destinations.ts caches per role), so a
 * module-registry reset is the only way to evaluate them under a new env.
 */
function loadUnder(flag: string | undefined): {
  nav: NavModule;
  destinations: DestinationsModule;
} {
  if (flag === undefined) delete process.env.EXPO_PUBLIC_FOCUS_ENABLED;
  else process.env.EXPO_PUBLIC_FOCUS_ENABLED = flag;
  let nav!: NavModule;
  let destinations!: DestinationsModule;
  jest.isolateModules(() => {
    nav = require("@mobile/nav") as NavModule;
    destinations = require("@mobile/navigation/destinations") as DestinationsModule;
  });
  return { nav, destinations };
}

const previous = process.env.EXPO_PUBLIC_FOCUS_ENABLED;
afterAll(() => {
  if (previous === undefined) delete process.env.EXPO_PUBLIC_FOCUS_ENABLED;
  else process.env.EXPO_PUBLIC_FOCUS_ENABLED = previous;
});

describe("initial release (AIVO Focus excluded)", () => {
  // Every flag value that is not exactly "true" ships the initial release.
  it.each([undefined, "", "false", "1", "TRUE"])(
    "hides the Focus Center from every parent surface (flag=%p)",
    (flag) => {
      const { nav, destinations } = loadUnder(flag as string | undefined);

      const ids = nav.navFor("parent").map((item) => item.id);
      expect(ids).not.toContain(FOCUS_SCREEN);

      const tabIds = nav.tabsFor("parent").map((item) => item.id);
      expect(tabIds).not.toContain(FOCUS_SCREEN);

      const more = nav.moreFor("parent");
      expect([...more.top, ...more.utility].map((item) => item.id)).not.toContain(FOCUS_SCREEN);

      // Reachability, not just visibility: isNavigable is what a deep link and
      // restored history are validated against, so a false here is what makes
      // /parent/focus resolve to the recovery surface instead of the screen.
      expect(destinations.isNavigable("parent", FOCUS_SCREEN)).toBe(false);
      // The caregiver shares the guardian route table and must not slip past.
      expect(destinations.isNavigable("caregiver", FOCUS_SCREEN)).toBe(false);
    },
  );

  it("does not re-admit the screen through the route-parity table", () => {
    const { destinations } = loadUnder("false");
    // destinations.ts derives `contextual` from the parity table, which still
    // carries the web /parent/focus row (the web product keeps Focus). Without
    // an explicit exclusion the screen would drop out of the nav and quietly
    // return as a deep-link target — a hidden paywall, the worst outcome.
    expect(destinations.topLevelScreens("parent").has(FOCUS_SCREEN)).toBe(false);
    expect(destinations.contextualScreens("parent").has(FOCUS_SCREEN)).toBe(false);
  });

  it("leaves every other parent destination intact", () => {
    const { nav } = loadUnder("false");
    const ids = nav.navFor("parent").map((item) => item.id);
    // The exclusion must be surgical: a filter that over-matched would quietly
    // remove neighbouring destinations, and a parent would lose Privacy or
    // Team with nothing failing.
    for (const expected of ["home", "settings", "privacy", "care-team"]) {
      expect(ids).toContain(expected);
    }
  });
});

describe("future release (production-focus-future profile)", () => {
  it("restores the Focus Center — the feature is excluded, not deleted", () => {
    const { nav, destinations } = loadUnder("true");

    expect(nav.navFor("parent").map((item) => item.id)).toContain(FOCUS_SCREEN);
    expect(destinations.isNavigable("parent", FOCUS_SCREEN)).toBe(true);
  });
});

describe("the shared nav registry", () => {
  it("still declares the Focus destination for the web product", () => {
    // The registry is shared with apps/web, which is not submitted to a store
    // and keeps Focus. Removing the row to satisfy the mobile release would
    // break the web nav — which is why the filter lives in the mobile
    // consumer, not in the registry.
    const focusRow = NAV_REGISTRY.find(
      (d) => d.role === "parent" && d.mobileScreen === FOCUS_SCREEN,
    );
    expect(focusRow).toBeDefined();
    expect(focusRow?.route).toBe("/parent/focus");
  });
});
