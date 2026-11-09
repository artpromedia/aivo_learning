// @vitest-environment jsdom
/**
 * Contract tests for AacQuickBar.
 * Design: Aivo redesign handoff W1 §7.1.7 + W2 §4.8 — the Non-Verbal
 * quick-words toolbar: four big word buttons (emoji aria-hidden, label is
 * the accessible name), ratified per-id calm colors, switch-scan seam.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { AacQuickBar, type AacQuickBarProps } from "./AacQuickBar.js";
import {
  createHarness,
  createScanSpy,
  buttonsOf,
  buttonByText,
  click,
  type Harness,
} from "./test-utils.js";

let h: Harness;

beforeEach(() => {
  h = createHarness();
});

afterEach(() => {
  h.destroy();
  vi.clearAllMocks();
});

function quickItems(onPress: (id: string) => void = () => {}) {
  return [
    { id: "yes", emoji: "👍", label: "Yes", onPress: () => onPress("yes") },
    { id: "no", emoji: "👎", label: "No", onPress: () => onPress("no") },
    { id: "help", emoji: "🖐️", label: "Help", onPress: () => onPress("help") },
    { id: "break", emoji: "🌿", label: "Break", onPress: () => onPress("break") },
  ];
}

function render(props: Partial<AacQuickBarProps> = {}) {
  h.render(<AacQuickBar ariaLabel="Quick words" items={quickItems()} {...props} />);
}

function toolbar(): HTMLElement {
  const el = h.container.querySelector('[role="toolbar"]');
  expect(el).toBeTruthy();
  return el as HTMLElement;
}

/** Accessible-name approximation: visible text minus aria-hidden content. */
function accessibleText(el: HTMLElement): string {
  const clone = el.cloneNode(true) as HTMLElement;
  for (const hidden of Array.from(clone.querySelectorAll('[aria-hidden="true"]'))) {
    hidden.remove();
  }
  return (clone.textContent ?? "").trim();
}

describe("AacQuickBar — quick-words toolbar contract", () => {
  it("renders the toolbar with its aria-label", () => {
    render();
    expect(toolbar().getAttribute("aria-label")).toBe("Quick words");
  });

  it("renders all 4 items as buttons whose accessible names are the labels", () => {
    render();
    const buttons = buttonsOf(h.container);
    expect(buttons).toHaveLength(4);
    expect(buttons.map((b) => accessibleText(b))).toEqual(["Yes", "No", "Help", "Break"]);
    for (const b of buttons) {
      expect(b.getAttribute("type")).toBe("button");
    }
  });

  it("hides every emoji from the accessibility tree (word carried by the label)", () => {
    render();
    for (const emoji of ["👍", "👎", "🖐️", "🌿"]) {
      const span = Array.from(h.container.querySelectorAll('[aria-hidden="true"]')).find(
        (el) => el.textContent === emoji,
      );
      expect(span).toBeTruthy();
    }
  });

  it("fires onPress for the pressed word — and only that word", () => {
    const pressed = vi.fn();
    h.render(<AacQuickBar ariaLabel="Quick words" items={quickItems(pressed)} />);
    click(buttonByText(h.container, "Help"));
    expect(pressed).toHaveBeenCalledTimes(1);
    expect(pressed).toHaveBeenCalledWith("help");
  });

  it("meets the 64px quick-word height with the learner hit-target floor", () => {
    render();
    for (const b of buttonsOf(h.container)) {
      expect(b.style.minHeight).toBe("max(64px, var(--learner-hit-target, 48px))");
    }
  });

  it("applies the ratified per-id colors, with break on the calm tokens", () => {
    render();
    // break wraps the matching design token; the rest are ratified literals.
    const breakBtn = buttonByText(h.container, "Break");
    expect(breakBtn.style.background).toContain("--learner-warm-calm-bg");
    expect(breakBtn.style.border).toContain("--learner-warm-calm-border");
    expect(buttonByText(h.container, "Yes").style.background).toMatch(
      /#DCFCE7|rgb\(220,\s*252,\s*231\)/i,
    );
    expect(buttonByText(h.container, "No").style.background).toMatch(
      /#FEE2E2|rgb\(254,\s*226,\s*226\)/i,
    );
    expect(buttonByText(h.container, "Help").style.background).toMatch(
      /#FFF7E6|rgb\(255,\s*247,\s*230\)/i,
    );
  });

  it("per-item background/borderColor overrides win over the defaults", () => {
    const items = quickItems();
    items[0] = { ...items[0], background: "#123456", borderColor: "#654321" };
    h.render(<AacQuickBar ariaLabel="Quick words" items={items} />);
    const yes = buttonByText(h.container, "Yes");
    expect(yes.style.background).toMatch(/#123456|rgb\(18,\s*52,\s*86\)/i);
    expect(yes.style.border).toMatch(/#654321|rgb\(101,\s*67,\s*33\)/i);
  });

  it("sticky docks the bar (position sticky); default is not sticky", () => {
    render();
    expect(toolbar().style.position).toBe("");
    render({ sticky: true });
    expect(toolbar().style.position).toBe("sticky");
  });
});

describe("AacQuickBar — switch-scan seam", () => {
  it("registers every quick word when the seam is provided", () => {
    const scan = createScanSpy();
    render({ registerScanTarget: scan.register });
    expect(scan.activeIds()).toEqual(
      expect.arrayContaining(["aac-quick:yes", "aac-quick:no", "aac-quick:help", "aac-quick:break"]),
    );
    expect(scan.all().map((r) => r.meta.label)).toEqual(
      expect.arrayContaining(["Yes", "No", "Help", "Break"]),
    );
  });

  it("scan activation fires the SAME onPress path a tap uses", () => {
    const pressed = vi.fn();
    const scan = createScanSpy();
    h.render(
      <AacQuickBar
        ariaLabel="Quick words"
        items={quickItems(pressed)}
        registerScanTarget={scan.register}
      />,
    );
    scan.activate("aac-quick:break");
    expect(pressed).toHaveBeenCalledTimes(1);
    expect(pressed).toHaveBeenCalledWith("break");
  });

  it("unmount unregisters every target (no stale scan stops)", () => {
    const scan = createScanSpy();
    render({ registerScanTarget: scan.register });
    expect(scan.activeIds()).toHaveLength(4);
    h.unmount();
    expect(scan.activeIds()).toHaveLength(0);
    h.remount();
  });
});
