// @vitest-environment jsdom
/**
 * Contract tests for SessionChip.
 * Design: Aivo redesign handoff W2 §8 — the session-state pill.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { SessionChip, type SessionChipProps, type SessionChipState } from "./SessionChip.js";
import { createHarness, type Harness } from "./test-utils.js";

let h: Harness;

beforeEach(() => {
  h = createHarness();
});

afterEach(() => {
  h.destroy();
  vi.clearAllMocks();
});

function render(props: SessionChipProps) {
  h.render(<SessionChip {...props} />);
}

function chip(): HTMLElement {
  const el = h.container.querySelector('[role="status"]');
  expect(el).toBeTruthy();
  return el as HTMLElement;
}

/** All six states with a localized label (icon glyph chosen by the app) and
 * the ratified background fallback hex from the handoff. */
const CASES: Array<{ state: SessionChipState; label: string; bg: string }> = [
  { state: "saved", label: "✓ Saved", bg: "#ECFDF5" },
  { state: "saving", label: "… Saving", bg: "#FFFBEB" },
  { state: "offline", label: "⚡ Offline — kept safe on this device", bg: "#FFF7E6" },
  { state: "reconnecting", label: "↻ Reconnecting", bg: "#ECFEFF" },
  { state: "resumed", label: "▶ Picked up where you left off", bg: "#F5F3FF" },
  { state: "complete", label: "★ Session complete", bg: "#F5F3FF" },
];

describe("SessionChip — session-state pill", () => {
  it("renders each of the six states as a role=status pill carrying the given label", () => {
    for (const c of CASES) {
      render({ state: c.state, label: c.label });
      const el = chip();
      expect(el.tagName).toBe("SPAN");
      expect(el.textContent).toBe(c.label);
      expect(el.getAttribute("data-state")).toBe(c.state);
    }
  });

  it("maps each state to its session token background (var + ratified fallback)", () => {
    for (const c of CASES) {
      render({ state: c.state, label: c.label });
      const bg = chip().style.background;
      expect(bg).toContain(`--session-${c.state}-bg`);
      expect(bg).toContain(c.bg);
    }
  });

  it("reads the fg and border sides of the token triplet too — never a bare hex", () => {
    render({ state: "saved", label: "✓ Saved" });
    expect(chip().style.color).toContain("--session-saved-fg");
    expect(chip().style.border).toContain("--session-saved-border");
  });

  it("default sizing: fontSize 12, padding 5px 12px, pill radius", () => {
    render({ state: "saved", label: "✓ Saved" });
    expect(chip().style.fontSize).toBe("12px");
    expect(chip().style.padding).toBe("5px 12px");
    expect(chip().style.borderRadius).toBe("999px");
    expect(chip().style.fontWeight).toBe("800");
  });

  it("compact tightens to fontSize 11 and padding 3px 9px", () => {
    render({ state: "saving", label: "… Saving", compact: true });
    expect(chip().style.fontSize).toBe("11px");
    expect(chip().style.padding).toBe("3px 9px");
  });

  it("passes className and style through (style wins over defaults)", () => {
    render({
      state: "complete",
      label: "★ Session complete",
      className: "header-chip",
      style: { marginLeft: 8 },
    });
    expect(chip().className).toBe("header-chip");
    expect(chip().style.marginLeft).toBe("8px");
    // Defaults survive alongside the passthrough.
    expect(chip().style.background).toContain("--session-complete-bg");
  });
});
