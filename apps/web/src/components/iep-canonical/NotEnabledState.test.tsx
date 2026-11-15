// @vitest-environment jsdom
/**
 * NotEnabledState — the honest state every canonical screen renders while
 * `iep_canonical_cutover` is off for the tenant. Must name the real reason,
 * never present as a generic error or a blank/empty screen.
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

import { NotEnabledState } from "./NotEnabledState";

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

describe("NotEnabledState", () => {
  it("names the real reason — the tenant hasn't cut over — never a generic failure", () => {
    render(<NotEnabledState />);
    expect(text()).toMatch(/isn't turned on here yet/i);
    // The reason stays real — the district hasn't turned this on —
    // said in human words (implementation vocabulary in UI is a hard failure).
    expect(text()).toMatch(/hasn't switched this iep view on/i);
    expect(text()).not.toMatch(/error/i);
    // Journeys find this state by id (design/e2e-state-contracts doc 09).
    expect(container!.querySelector('[data-testid="iep-not-enabled"]')).toBeTruthy();
  });

  it("offers a back action only when a destination is given", () => {
    render(<NotEnabledState />);
    expect(container!.querySelector("a,button")).toBeNull();
    render(<NotEnabledState backHref="/learners/l1/iep" backLabel="Back to overview" />);
    expect(text()).toContain("Back to overview");
  });
});
