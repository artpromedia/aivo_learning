import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  NAV_REGISTRY,
  ROUTE_ALIASES,
  desktopSections,
  destinationForPath,
  destinationsFor,
  desktopMoreDestinations,
  desktopPrimaryDestinations,
  drawerDestinations,
  moreMenu,
  nativeDestinations,
  phoneTabs,
  railDestinations,
  webDestinations,
  type NavRole,
} from "./index";

const ROLES: NavRole[] = ["learner", "parent", "teacher", "therapist", "caregiver"];

function lookupCatalog(catalog: Record<string, unknown>, dottedKey: string): unknown {
  return dottedKey.split(".").reduce<unknown>((acc, part) => {
    if (acc && typeof acc === "object" && part in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[part];
    }
    return undefined;
  }, catalog);
}

describe("registry shape", () => {
  it("has a unique id per role", () => {
    for (const role of ROLES) {
      const ids = destinationsFor(role).map((d) => d.id);
      expect(new Set(ids).size, `duplicate destination id for ${role}`).toBe(ids.length);
    }
  });

  it("gives every role exactly four labeled phone tabs, in slots 1-4", () => {
    for (const role of ROLES) {
      const tabs = phoneTabs(role, "native");
      expect(tabs.map((t) => t.phoneTab), `${role} phone tabs`).toEqual([1, 2, 3, 4]);
      for (const tab of tabs) expect(tab.nativeLabelKey, `${role}/${tab.id} needs a label`).toBeTruthy();
    }
  });

  it("resolves every nativeLabelKey in apps/web/messages/en.json (RT-38)", () => {
    const enPath = resolve(__dirname, "../../../apps/web/messages/en.json");
    const en = JSON.parse(readFileSync(enPath, "utf8")) as Record<string, unknown>;
    for (const role of ROLES) {
      for (const dest of nativeDestinations(role)) {
        const value = lookupCatalog(en, dest.nativeLabelKey);
        expect(
          typeof value === "string" && value.trim().length > 0,
          `${role}/${dest.id} nativeLabelKey "${dest.nativeLabelKey}" missing in apps/web/messages/en.json`,
        ).toBe(true);
      }
    }
  });

  it("keeps every phone tab at priority 0", () => {
    for (const destination of NAV_REGISTRY) {
      if (destination.phoneTab !== null) expect(destination.priority, destination.id).toBe(0);
    }
  });

  it("documents every platform exception", () => {
    for (const destination of NAV_REGISTRY) {
      if (destination.platform && destination.platform !== "both") {
        expect(destination.exception, `${destination.role}/${destination.id}`).toBeTruthy();
      }
    }
  });
});

describe("complete discoverability", () => {
  /**
   * The rule from the navigation spec: nothing authorized is reachable only by
   * deep link. Each non-contextual destination must appear in the desktop
   * sidebar, on the tablet, and on the phone.
   */
  it("surfaces every destination in all three web chromes", () => {
    for (const role of ROLES) {
      const sidebar = new Set(desktopSections(role).flatMap((g) => g.items.map((d) => d.id)));
      const tablet = new Set([...railDestinations(role), ...drawerDestinations(role)].map((d) => d.id));
      const { top, utility } = moreMenu(role);
      const phone = new Set([...phoneTabs(role), ...top, ...utility].map((d) => d.id));

      for (const destination of webDestinations(role)) {
        expect(sidebar.has(destination.id), `${role}/${destination.id} missing from sidebar`).toBe(true);
        expect(tablet.has(destination.id), `${role}/${destination.id} missing from tablet`).toBe(true);
        expect(phone.has(destination.id), `${role}/${destination.id} missing from phone`).toBe(true);
      }
    }
  });

  it("keeps the desktop primary list to seven and places the rest in More", () => {
    for (const role of ROLES) {
      const primary = desktopPrimaryDestinations(role);
      const more = desktopMoreDestinations(role);
      expect(primary.length, `${role} desktop primary count`).toBeLessThanOrEqual(7);
      expect(new Set([...primary, ...more]).size, `${role} desktop duplicates`).toBe(
        primary.length + more.length,
      );
      expect([...primary, ...more].map((item) => item.id).sort()).toEqual(
        webDestinations(role).map((item) => item.id).sort(),
      );
    }
  });

  it("surfaces every native destination in a tab or the More menu", () => {
    for (const role of ROLES) {
      const { top, utility } = moreMenu(role, "native");
      const reachable = new Set([...phoneTabs(role, "native"), ...top, ...utility].map((d) => d.id));
      for (const destination of nativeDestinations(role)) {
        expect(reachable.has(destination.id), `${role}/${destination.id} unreachable on phone`).toBe(true);
      }
    }
  });
});

describe("the drift this registry closes", () => {
  const ids = (role: NavRole) => nativeDestinations(role).map((d) => d.id);

  it("gives the parent Notifications, Team and Privacy on mobile", () => {
    expect(ids("parent")).toEqual(expect.arrayContaining(["notifications", "team", "privacy"]));
  });

  it("lists the parent Focus Center on both platforms (App Review 2.3.6: parental controls must be findable, not deep-link-only)", () => {
    expect(ids("parent")).toContain("focus");
    expect(webDestinations("parent").map((d) => d.route)).toContain("/parent/focus");
  });

  it("gives the therapist Reports on mobile", () => {
    expect(ids("therapist")).toContain("reports");
  });

  it("gives the caregiver Notifications on mobile", () => {
    expect(ids("caregiver")).toContain("notifications");
  });

  it("demotes the therapist calendar out of the primary set and keeps Sessions", () => {
    const tabs = phoneTabs("therapist", "native").map((d) => d.id);
    expect(tabs).toContain("sessions");
    expect(tabs).not.toContain("calendar");
    const calendar = destinationsFor("therapist").find((d) => d.id === "calendar");
    expect(calendar?.platform).toBe("mobileOnly");
    expect(calendar?.priority).toBe(2);
  });

  it("canonicalizes the therapist caseload and keeps /therapist/clients as a redirect", () => {
    const routes = webDestinations("therapist").map((d) => d.route);
    expect(routes).toContain("/therapist/caseload");
    expect(routes).not.toContain("/therapist/clients");
    expect(ROUTE_ALIASES["/therapist/clients"]).toBe("/therapist/caseload");
  });

  it("gives the parent a top-level Progress route", () => {
    const progress = destinationsFor("parent").find((d) => d.id === "progress");
    expect(progress?.route).toBe("/parent/progress");
    expect(progress?.learnerScoped).toBe(true);
  });

  it("keeps billing and privacy administration out of caregiver navigation", () => {
    const caregiver = destinationsFor("caregiver").map((d) => d.id);
    expect(caregiver).not.toContain("billing");
    expect(caregiver).not.toContain("privacy");
  });
});

describe("destinationForPath", () => {
  it("prefers the most specific pattern", () => {
    expect(destinationForPath("parent", "/parent/learners/abc123/iep")?.id).toBe("iep");
    expect(destinationForPath("parent", "/parent/learners")?.id).toBe("learners");
    expect(destinationForPath("parent", "/parent/learners/abc123")?.id).toBe("learners");
  });

  it("matches a role root", () => {
    expect(destinationForPath("teacher", "/teacher")?.id).toBe("home");
    expect(destinationForPath("therapist", "/therapist/notes")?.id).toBe("notes");
  });

  it("returns undefined for a route outside the role", () => {
    expect(destinationForPath("teacher", "/parent/home")).toBeUndefined();
  });
});

describe("W4 staff role homes (aivo redesign Phase 7)", () => {
  const staff = destinationsFor("staff");

  it("declares exactly the five W4 role-home routes plus the Day-One teacher consoles", () => {
    expect(staff.map((d) => d.route)).toEqual([
      "/staff/caseload",
      "/staff/teacher",
      // Day-One Adaptive Intelligence teacher consoles (TEACHER-01/02/07) —
      // sub-destinations of the teacher role home, not new role homes.
      "/staff/teacher/adaptive",
      "/staff/teacher/adaptive/reports",
      "/staff/provider",
      "/staff/school",
      "/staff/district",
    ]);
  });

  it("is web-only end to end: no native destination, and every row documents the exception", () => {
    expect(nativeDestinations("staff")).toEqual([]);
    for (const destination of staff) {
      expect(destination.platform, destination.id).toBe("webOnly");
      expect(destination.exception, destination.id).toBeTruthy();
      // No native screen exists — the registry must not invent one.
      expect(destination.mobileScreen, destination.id).toBe("");
      // Never a phone tab: there is no staff phone chrome.
      expect(destination.phoneTab, destination.id).toBeNull();
    }
  });

  it("points the redirect aliases (school/district) at their canonical admin destinations", () => {
    expect(staff.find((d) => d.id === "school")?.deepLink).toBe("/admin/school/[schoolId]/sped");
    expect(staff.find((d) => d.id === "district")?.deepLink).toBe("/admin/district/sped");
  });

  it("does not disturb the five product-role shells", () => {
    for (const role of ROLES) {
      expect(destinationsFor(role).some((d) => d.route.startsWith("/staff/")), role).toBe(false);
    }
  });
});
