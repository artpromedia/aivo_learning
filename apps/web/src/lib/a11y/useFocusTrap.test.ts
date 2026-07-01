import { describe, it, expect } from "vitest";
import { nextTrapFocusIndex, focusTrapDialogProps } from "./useFocusTrap";

describe("nextTrapFocusIndex — Tab cycling decision", () => {
  it("wraps forward Tab off the last element to the first", () => {
    expect(nextTrapFocusIndex(3, 2, false)).toBe(0);
  });

  it("does not intervene on forward Tab in the middle (native order is fine)", () => {
    expect(nextTrapFocusIndex(3, 0, false)).toBeNull();
    expect(nextTrapFocusIndex(3, 1, false)).toBeNull();
  });

  it("wraps backward Tab off the first element to the last", () => {
    expect(nextTrapFocusIndex(3, 0, true)).toBe(2);
  });

  it("does not intervene on backward Tab in the middle", () => {
    expect(nextTrapFocusIndex(3, 2, true)).toBeNull();
    expect(nextTrapFocusIndex(3, 1, true)).toBeNull();
  });

  it("pulls focus back INTO the trap when it has escaped (index -1)", () => {
    expect(nextTrapFocusIndex(3, -1, false)).toBe(0); // Tab → first
    expect(nextTrapFocusIndex(3, -1, true)).toBe(2); // Shift+Tab → last
  });

  it("returns 0 for an empty trap so the caller can pin the container", () => {
    expect(nextTrapFocusIndex(0, -1, false)).toBe(0);
    expect(nextTrapFocusIndex(0, -1, true)).toBe(0);
  });

  it("handles a single-element trap by keeping focus on it (wrap to itself)", () => {
    expect(nextTrapFocusIndex(1, 0, false)).toBe(0);
    expect(nextTrapFocusIndex(1, 0, true)).toBe(0);
  });
});

describe("focusTrapDialogProps", () => {
  it("marks the surface as a modal dialog with an accessible name", () => {
    expect(focusTrapDialogProps("Goal bank")).toEqual({
      role: "dialog",
      "aria-modal": true,
      "aria-label": "Goal bank",
    });
  });
});
