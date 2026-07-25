import { test } from "node:test";
import assert from "node:assert/strict";
import { NAV_REGISTRY, ROUTE_ALIASES } from "../../../../packages/nav-registry/src/registry.ts";
import { WEB_TO_MOBILE_ROUTE_PARITY } from "../routeParity.ts";

/**
 * The navigation registry and the deep-link parity table are two halves of one
 * promise: everything the chrome offers is a real destination, and every
 * destination is reachable from a link. This audit fails the build the moment
 * they disagree — which is exactly how the app ended up with a therapist
 * "Calendar" nav item pointing at nothing and three parent screens that existed
 * but appeared in no menu.
 */
const ROLES = ["learner", "parent", "teacher", "therapist", "caregiver"] as const;
type Role = (typeof ROLES)[number];

const forRole = (role: Role) => NAV_REGISTRY.filter((d) => d.role === role && !d.contextualOnly);
const onWeb = (role: Role) => forRole(role).filter((d) => d.platform !== "mobileOnly");
const onNative = (role: Role) => forRole(role).filter((d) => d.platform !== "webOnly");

/** Registry route → the role-relative key routeParity is written in. */
function parityKey(role: Role, route: string): string {
  const prefix = `/${role}`;
  const relative =
    route === prefix ? "" : route.startsWith(`${prefix}/`) ? route.slice(prefix.length + 1) : route;
  return relative.replace(/^\//, "");
}

for (const role of ROLES) {
  const table = WEB_TO_MOBILE_ROUTE_PARITY[role];

  test(`[${role}] every web destination is declared in the parity table`, () => {
    for (const destination of onWeb(role)) {
      const key = parityKey(role, destination.route);
      assert.ok(
        Object.prototype.hasOwnProperty.call(table, key),
        `${role}/${destination.id} → "${key}" missing from routeParity`,
      );
      assert.equal(
        table[key].mobileScreen,
        destination.mobileScreen,
        `${role}/${destination.id} resolves to a different screen than the registry declares`,
      );
    }
  });

  test(`[${role}] every native destination maps to a real screen`, () => {
    const screens = new Set(Object.values(table).map((entry) => entry.mobileScreen));
    for (const destination of onNative(role)) {
      if (destination.platform === "mobileOnly") {
        // A native-only surface has no web route to declare, so it cannot own a
        // parity row. What it MUST have is a documented reason and a deepLink
        // that lands on the web surface covering the same job.
        assert.ok(destination.exception, `${role}/${destination.id} is native-only without a reason`);
        assert.ok(
          Object.prototype.hasOwnProperty.call(table, parityKey(role, destination.deepLink)),
          `${role}/${destination.id} falls back to "${destination.deepLink}", which is not a real route`,
        );
        continue;
      }
      assert.ok(
        screens.has(destination.mobileScreen),
        `${role}/${destination.id} names screen "${destination.mobileScreen}", which no parity row produces`,
      );
    }
  });

  test(`[${role}] the phone gets exactly four labeled tabs`, () => {
    const tabs = onNative(role)
      .filter((d) => d.phoneTab !== null)
      .map((d) => d.phoneTab)
      .sort();
    assert.deepEqual(tabs, [1, 2, 3, 4], `${role} must declare tabs 1-4 exactly once`);
  });

  test(`[${role}] nothing is deep-link-only`, () => {
    // Reachable = a phone tab, or anywhere in the More menu.
    for (const destination of onNative(role)) {
      const reachable = destination.phoneTab !== null || destination.priority >= 0;
      assert.ok(reachable, `${role}/${destination.id} has no place in the phone chrome`);
    }
  });
}

test("route aliases point at real destinations", () => {
  const routes = new Set(NAV_REGISTRY.map((d) => d.route));
  for (const [alias, target] of Object.entries(ROUTE_ALIASES)) {
    assert.ok(routes.has(target), `alias ${alias} → ${target} is not a registry route`);
  }
});

test("platform exceptions are documented, never silent", () => {
  for (const destination of NAV_REGISTRY) {
    if (destination.platform && destination.platform !== "both") {
      assert.ok(
        destination.exception,
        `${destination.role}/${destination.id} differs by platform without a documented reason`,
      );
    }
  }
});
