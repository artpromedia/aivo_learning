import { describe, expect, it } from "vitest";
import {
  desktopMoreDestinations,
  desktopPrimaryDestinations,
  drawerDestinations,
  phoneTabs,
  railDestinations,
  webDestinations,
  type NavRole,
} from "@aivo/nav-registry";
import { primaryDestinationsForRole } from "./nav-config";

const roles: NavRole[] = ["parent", "caregiver", "teacher", "therapist", "learner", "staff"];

describe("non-admin primary navigation", () => {
  it.each(roles)("%s exposes no more than seven primary destinations", (role) => {
    expect(primaryDestinationsForRole(role).length).toBeLessThanOrEqual(7);
    const desktopPrimary = desktopPrimaryDestinations(role);
    const desktopMore = desktopMoreDestinations(role);
    expect(desktopPrimary.length).toBeLessThanOrEqual(7);
    expect([...desktopPrimary, ...desktopMore].map((item) => item.id).sort()).toEqual(
      webDestinations(role).map((item) => item.id).sort(),
    );
    expect(phoneTabs(role).length + 1).toBeLessThanOrEqual(7);
    expect(railDestinations(role).length + (drawerDestinations(role).length > 0 ? 1 : 0))
      .toBeLessThanOrEqual(7);
    expect([...railDestinations(role), ...drawerDestinations(role)].map((item) => item.id).sort()).toEqual(
      webDestinations(role).map((item) => item.id).sort(),
    );
  });
});
