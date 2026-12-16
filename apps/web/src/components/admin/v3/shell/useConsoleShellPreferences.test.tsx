/**
 * @vitest-environment jsdom
 */
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { sanitizePinnedHrefs, useConsoleShellPreferences } from "./useConsoleShellPreferences";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
}));
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

afterEach(() => {
  window.localStorage.clear();
});

describe("D14 step 7 — useConsoleShellPreferences (G4)", () => {
  it("filters persisted pins strictly against server-authorized destinations", () => {
    const allowed = ["/admin", "/admin/sponsor", "/admin/sponsor/facilitators"];
    const sanitized = sanitizePinnedHrefs(
      ["/admin/sponsor", "https://evil.example/phish", "/admin/secret", "/admin/sponsor", "/admin"],
      allowed,
    );
    expect(sanitized).toEqual(["/admin/sponsor", "/admin"]);
  });

  it("isolates pins, rail state, and group-collapse map per (personId, organizationId, scope) on one browser", () => {
    const allowed = ["/admin", "/admin/district/schools", "/admin/sponsor"];
    const { result, rerender } = renderHook(
      ({
        scope,
        personId,
        organizationId,
      }: {
        scope: "district" | "school" | "sponsor";
        personId: string;
        organizationId: string;
      }) =>
        useConsoleShellPreferences(scope, allowed, { personId, organizationId }),
      {
        initialProps: {
          scope: "district" as "district" | "school" | "sponsor",
          personId: "admin-alice",
          organizationId: "org-north",
        },
      },
    );

    expect(result.current.railOpen).toBe(true);
    expect(result.current.pins.hrefs).toEqual([]);
    expect(result.current.groups.openById).toEqual({});

    act(() => {
      result.current.pins.toggle("/admin/district/schools");
      result.current.pins.toggle("javascript:alert(1)");
      result.current.setRailOpen(false);
      result.current.groups.setOpen("people", true);
      result.current.groups.setOpen("setup", false);
    });
    expect(result.current.pins.hrefs).toEqual(["/admin/district/schools"]);
    expect(result.current.railOpen).toBe(false);
    expect(result.current.groups.openById).toEqual({ people: true, setup: false });

    // Second administrator on the same shared browser & same org sees none of Alice's prefs.
    rerender({ scope: "district", personId: "admin-bob", organizationId: "org-north" });
    expect(result.current.pins.hrefs).toEqual([]);
    expect(result.current.railOpen).toBe(true);
    expect(result.current.groups.openById).toEqual({});

    // Same person (Alice) switching to a second organization gets an independent set.
    rerender({ scope: "district", personId: "admin-alice", organizationId: "org-south" });
    expect(result.current.pins.hrefs).toEqual([]);
    expect(result.current.railOpen).toBe(true);
    expect(result.current.groups.openById).toEqual({});

    // Returning to Alice in org-north restores her pins, collapsed rail, and group-collapse map.
    rerender({ scope: "district", personId: "admin-alice", organizationId: "org-north" });
    expect(result.current.pins.hrefs).toEqual(["/admin/district/schools"]);
    expect(result.current.railOpen).toBe(false);
    expect(result.current.groups.openById).toEqual({ people: true, setup: false });

    // Storage key uses versioned per-(person, org) format, never bare scope key.
    expect(window.localStorage.getItem("aivo.admin.v3.pins.district")).toBeNull();
    expect(window.localStorage.getItem("aivo.admin.nav.v3:admin-alice:org-north:district")).toContain("/admin/district/schools");
  });

  it("AdminNavDrawer exposes >=44px controls, opens a modal dialog, and restores focus to the trigger on Escape", async () => {
    const { AdminNavDrawer } = await import("../../shell/AdminNavDrawer");
    render(
      <AdminNavDrawer
        role="district_admin"
        navigation={(close) => (
          <nav aria-label="Primary navigation">
            <button type="button" onClick={close}>Schools</button>
          </nav>
        )}
      />,
    );
    const trigger = screen.getByRole("button", { name: "menu" });
    expect(trigger.className).toContain("size-11");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");

    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole("dialog");
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(trigger.getAttribute("aria-expanded")).toBe("true");

    const closeBtn = screen.getByRole("button", { name: "closeMenu" });
    expect(closeBtn.className).toContain("size-11");

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger);
  });
});
