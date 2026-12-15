/**
 * @vitest-environment jsdom
 */
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { sanitizePinnedHrefs, useConsoleShellPreferences } from "./useConsoleShellPreferences";

afterEach(() => {
  window.localStorage.clear();
});

describe("D14 step 7 — useConsoleShellPreferences", () => {
  it("filters persisted pins strictly against server-authorized destinations", () => {
    const allowed = ["/admin", "/admin/sponsor", "/admin/sponsor/facilitators"];
    const sanitized = sanitizePinnedHrefs(
      ["/admin/sponsor", "https://evil.example/phish", "/admin/secret", "/admin/sponsor", "/admin"],
      allowed,
    );
    expect(sanitized).toEqual(["/admin/sponsor", "/admin"]);
  });

  it("persists pins and rail state per console scope and rejects unauthorized toggles", () => {
    const allowed = ["/admin", "/admin/district/schools", "/admin/sponsor"];
    const { result, rerender } = renderHook(
      ({ scope }: { scope: "district" | "school" | "sponsor" }) =>
        useConsoleShellPreferences(scope, allowed),
      { initialProps: { scope: "district" as "district" | "school" | "sponsor" } },
    );

    expect(result.current.railOpen).toBe(true);
    expect(result.current.pins.hrefs).toEqual([]);

    act(() => {
      result.current.pins.toggle("/admin/district/schools");
      result.current.pins.toggle("javascript:alert(1)");
      result.current.setRailOpen(false);
    });
    expect(result.current.pins.hrefs).toEqual(["/admin/district/schools"]);
    expect(result.current.railOpen).toBe(false);

    // Sponsor scope keeps independent preferences.
    rerender({ scope: "sponsor" });
    expect(result.current.pins.hrefs).toEqual([]);
    expect(result.current.railOpen).toBe(true);

    // Returning to district restores persisted pins and collapsed rail.
    rerender({ scope: "district" });
    expect(result.current.pins.hrefs).toEqual(["/admin/district/schools"]);
    expect(result.current.railOpen).toBe(false);
  });
});
