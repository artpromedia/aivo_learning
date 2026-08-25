// @vitest-environment jsdom
/**
 * Contract tests for StateBanner.
 * Design: Aivo redesign handoff W2 §4.2 (session state banners) + W1
 * (offline banner) — one polite status banner shape, per-variant session
 * tints, copy always carried in words via children.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { StateBanner, type StateBannerProps, type StateBannerVariant } from "./StateBanner.js";
import { createHarness, click, type Harness } from "./test-utils.js";

let h: Harness;

beforeEach(() => {
  h = createHarness();
});

afterEach(() => {
  h.destroy();
  vi.clearAllMocks();
});

function render(props: Partial<StateBannerProps> = {}) {
  const merged: StateBannerProps = {
    variant: "saved",
    children: "Saved just now",
    ...props,
  };
  h.render(<StateBanner {...merged} />);
}

function banner(): HTMLElement {
  const el = h.container.querySelector('[role="status"]');
  expect(el).toBeTruthy();
  return el as HTMLElement;
}

/** Expected background per variant — var name + ratified fallback hex. */
const EXPECTED_BG: Record<StateBannerVariant, { varName: string; fallback: string }> = {
  saved: { varName: "--session-saved-bg", fallback: "#ECFDF5" },
  saving: { varName: "--session-saving-bg", fallback: "#FFFBEB" },
  offline: { varName: "--session-offline-bg", fallback: "#FFF7E6" },
  reconnecting: { varName: "--session-reconnecting-bg", fallback: "#ECFEFF" },
  resumed: { varName: "--session-resumed-bg", fallback: "#F5F3FF" },
  complete: { varName: "--session-complete-bg", fallback: "#F5F3FF" },
  // W1: unavailable wears the offline/warn triplet.
  unavailable: { varName: "--session-offline-bg", fallback: "#FFF7E6" },
  readonly: { varName: "--slate-100", fallback: "#F1F5F9" },
};

describe("StateBanner — session status banner contract", () => {
  it("renders the localized children copy", () => {
    render({ children: "Hors ligne — ta progression est gardée ici." });
    expect(banner().textContent).toContain("Hors ligne — ta progression est gardée ici.");
  });

  it("is a polite status region (role=status, never an alert)", () => {
    render();
    expect(banner()).toBeTruthy();
    expect(h.container.querySelector('[role="alert"]')).toBeNull();
    expect(h.container.querySelector('[aria-live="assertive"]')).toBeNull();
  });

  for (const [variant, expected] of Object.entries(EXPECTED_BG) as Array<
    [StateBannerVariant, { varName: string; fallback: string }]
  >) {
    it(`variant "${variant}" maps to the ${expected.varName} background`, () => {
      render({ variant, children: `state: ${variant}` });
      const bg = banner().style.background;
      expect(bg).toContain(expected.varName);
      expect(bg).toContain(expected.fallback);
    });
  }

  it("wears the banner geometry from the handoff (radius 14, 9px 14px, 13/700)", () => {
    render();
    const s = banner().style;
    expect(s.borderRadius).toBe("14px");
    expect(s.padding).toBe("9px 14px");
    expect(s.fontSize).toBe("13px");
    expect(s.fontWeight).toBe("700");
  });

  it("renders the optional icon aria-hidden — decoration, never the message", () => {
    render({ icon: "📶", children: "You're offline" });
    const icon = Array.from(h.container.querySelectorAll('[aria-hidden="true"]')).find(
      (el) => el.textContent === "📶",
    );
    expect(icon).toBeTruthy();
    // The state is still carried in words.
    expect(banner().textContent).toContain("You're offline");
  });

  it("omitting icon renders no aria-hidden marker", () => {
    render();
    expect(h.container.querySelector('[aria-hidden="true"]')).toBeNull();
  });

  it("renders the trailing action slot and keeps it pressable", () => {
    const onRetry = vi.fn();
    render({
      variant: "offline",
      children: "You're offline",
      action: (
        <button type="button" onClick={onRetry}>
          Retry now
        </button>
      ),
    });
    const button = h.container.querySelector("button");
    expect(button).toBeTruthy();
    expect(button?.textContent).toBe("Retry now");
    click(button as HTMLButtonElement);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("passes className and merges style overrides onto the banner", () => {
    render({ className: "sticky-banner", style: { marginTop: 8 } });
    expect(banner().className).toBe("sticky-banner");
    expect(banner().style.marginTop).toBe("8px");
    // Overrides merge — the variant tint is still applied.
    expect(banner().style.background).toContain("--session-saved-bg");
  });
});
