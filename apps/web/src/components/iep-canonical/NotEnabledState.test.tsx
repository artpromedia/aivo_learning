// @vitest-environment jsdom
/**
 * NotEnabledState — the honest state every canonical screen renders while
 * `iep_canonical_cutover` is off for the tenant. Must name the real reason,
 * never present as a generic error or a blank/empty screen.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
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
    expect(text()).toMatch(/not enabled/i);
    expect(text()).toMatch(/cut over/i);
    expect(text()).not.toMatch(/error/i);
  });

  it("offers a back action only when a destination is given", () => {
    render(<NotEnabledState />);
    expect(container!.querySelector("a,button")).toBeNull();
    render(<NotEnabledState backHref="/learners/l1/iep" backLabel="Back to overview" />);
    expect(text()).toContain("Back to overview");
  });
});
