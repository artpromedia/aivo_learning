// @vitest-environment jsdom
/**
 * WeightTotalBar math + policy branches (AC-07):
 *   • effectiveShares: weight ÷ Σ, drafted value substitutes its row live;
 *   • weightTotal: invalid/≤0 drafts contribute nothing; null-id draft = add form;
 *   • percentBlocked: only under percent_100 and only while Σ≠100;
 *   • relative render: note + never a blocking state;
 *   • percent_100 render: live total, delta sentence naming direction, ok state.
 * Translations resolve from the REAL en.json so the shipped sentences are locked.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next-intl", async () => {
  const messages = (await import("../../../messages/en.json")).default as Record<string, unknown>;
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), messages);
  return {
    useTranslations: (ns: string) => (key: string, vals?: Record<string, unknown>) => {
      const raw = lookup(`${ns}.${key}`);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

import { WeightTotalBar, effectiveShares, weightTotal, percentBlocked } from "./WeightTotalBar";

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});
function render(el: React.ReactElement) {
  if (root) {
    act(() => root!.unmount());
    container?.remove();
  }
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(el));
}

const rows = [
  { id: "a", weight: 70 },
  { id: "b", weight: 20 },
  { id: "c", weight: 10 },
];

describe("weight math", () => {
  it("weightTotal sums committed weights and substitutes a row draft", () => {
    expect(weightTotal(rows)).toBe(100);
    expect(weightTotal(rows, { id: "a", weight: 50 })).toBe(80);
    // Invalid drafts contribute nothing (the row's committed weight is displaced).
    expect(weightTotal(rows, { id: "a", weight: null })).toBe(30);
    expect(weightTotal(rows, { id: "a", weight: -3 })).toBe(30);
    expect(weightTotal(rows, { id: "a", weight: Number.NaN })).toBe(30);
    // null-id draft = the add form: additive.
    expect(weightTotal(rows, { id: null, weight: 25 })).toBe(125);
  });

  it("effectiveShares divides by the draft-inclusive total", () => {
    const s = effectiveShares(rows);
    expect(s.get("a")).toBe(70);
    expect(s.get("b")).toBe(20);
    expect(s.get("c")).toBe(10);
    const drafted = effectiveShares(rows, { id: "b", weight: 70 });
    expect(drafted.get("a")).toBe(Math.round((70 / 150) * 100));
    expect(drafted.get("b")).toBe(Math.round((70 / 150) * 100));
    // Zero total → 0 shares, never NaN.
    expect(effectiveShares([{ id: "x", weight: 0 }]).get("x")).toBe(0);
  });

  it("percentBlocked fires only under percent_100 and only while Σ≠100", () => {
    expect(percentBlocked("relative", [{ id: "a", weight: 3 }])).toBe(false);
    expect(percentBlocked("percent_100", rows)).toBe(false); // Σ=100
    expect(percentBlocked("percent_100", rows, { id: "a", weight: 60 })).toBe(true); // Σ=90
  });
});

describe("rendering", () => {
  it("hidden until at least one category exists", () => {
    render(<WeightTotalBar weightMode="relative" rows={[]} />);
    expect(container!.querySelector('[data-testid="weight-total-bar"]')).toBeNull();
  });

  it("relative: renders the note and no blocking delta", () => {
    render(<WeightTotalBar weightMode="relative" rows={rows} />);
    const bar = container!.querySelector('[data-testid="weight-total-bar"]')!;
    expect(bar.textContent).toContain("Weights are relative");
    expect(bar.textContent).not.toContain("Live total");
    expect(bar.getAttribute("aria-live")).toBe("polite");
  });

  it("percent_100: names the missing delta, then the excess, then ok", () => {
    render(<WeightTotalBar weightMode="percent_100" rows={rows} draft={{ id: "a", weight: 65 }} />);
    expect(container!.textContent).toContain("Live total: 95%");
    expect(container!.textContent).toContain("Add 5% to a category");
    render(<WeightTotalBar weightMode="percent_100" rows={rows} draft={{ id: "a", weight: 80 }} />);
    expect(container!.textContent).toContain("Remove 10% from a category");
    render(<WeightTotalBar weightMode="percent_100" rows={rows} />);
    expect(container!.textContent).toContain("Adds up to 100%");
  });
});
