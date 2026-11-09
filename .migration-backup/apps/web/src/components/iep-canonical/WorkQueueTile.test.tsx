// @vitest-environment jsdom
/**
 * WorkQueueTile / QueueTable — 04-components.md rule: "`count === null`
 * renders the reason word … never 0."
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../messages/en.json";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), enMessages as Record<string, unknown>);
  return {
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

import { WorkQueueTile, QueueTable } from "./WorkQueueTile";

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});
function render(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(el));
}
const text = () => container!.textContent ?? "";

describe("WorkQueueTile", () => {
  it("renders a real count as the digit, with an aria-label naming the queue", () => {
    render(<WorkQueueTile label="Overdue annual reviews" count={12} deepLink="#queue" />);
    expect(text()).toContain("12");
    const link = container!.querySelector("a")!;
    expect(link.getAttribute("aria-label")).toMatch(/Overdue annual reviews: 12 — open queue/);
  });

  it("a null count NEVER renders 0 — it renders the unavailable reason word instead", () => {
    render(<WorkQueueTile label="Progress reports due" count={null} unavailableReason="suppressed to protect learner privacy" deepLink="#queue" />);
    expect(text()).not.toMatch(/\b0\b/);
    expect(text()).toContain("suppressed to protect learner privacy");
    const link = container!.querySelector("a")!;
    expect(link.getAttribute("aria-label")).toMatch(/unavailable — suppressed to protect learner privacy/);
  });

  it("a null count with no reason still never renders 0 — falls back to the literal word 'unavailable'", () => {
    render(<WorkQueueTile label="Transfers pending" count={null} deepLink="#queue" />);
    expect(text()).not.toMatch(/\b0\b/);
    expect(text()).toContain("unavailable");
  });

  it("a genuine zero renders as 0, distinct from unavailable", () => {
    render(<WorkQueueTile label="Missing consents" count={0} deepLink="#queue" />);
    expect(text()).toContain("0");
    expect(text()).not.toContain("unavailable");
  });

  it("an in-page deepLink starting with # renders as a real anchor, not a fake button", () => {
    render(<WorkQueueTile label="X" count={3} deepLink="#detail" />);
    const a = container!.querySelector("a")!;
    expect(a.getAttribute("href")).toBe("#detail");
  });

  it("with no deepLink, renders a non-interactive group (no dead click)", () => {
    render(<WorkQueueTile label="X" count={3} />);
    expect(container!.querySelector("a,button")).toBeNull();
    expect(container!.querySelector('[role="group"]')).toBeTruthy();
  });
});

describe("QueueTable", () => {
  it("renders every row's null count as its reason, never 0", () => {
    render(
      <QueueTable
        rows={[
          { key: "a", label: "A", count: 4 },
          { key: "b", label: "B", count: null, unavailableReason: "no school_id column" },
        ]}
      />,
    );
    expect(text()).toContain("4");
    expect(text()).toContain("no school_id column");
    expect(text()).not.toMatch(/\bB\b[\s\S]*\b0\b/);
  });
});
