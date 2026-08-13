// @vitest-environment jsdom
/**
 * LifecycleStateChip — 04-components.md: "one of the 15 canonical states …
 * glyph + text + color, always all three. Repo state vocabulary is
 * authoritative; do not invent states." Verified against
 * `@aivo/iep-contracts` `IEP_LIFECYCLE_STATES` — the SAME 15-state list ADR
 * 0010 defines — not a locally re-typed copy.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { IEP_LIFECYCLE_STATES } from "@aivo/iep-contracts";
import { LifecycleStateChip } from "./LifecycleStateChip";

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

describe("LifecycleStateChip", () => {
  it("renders a glyph, a text label, and a color for every one of the repo's 15 canonical states", () => {
    for (const state of IEP_LIFECYCLE_STATES) {
      render(<LifecycleStateChip state={state} />);
      const span = container!.querySelector("span")!;
      expect(span.textContent, `state=${state}`).not.toBe("");
      expect(span.getAttribute("style") ?? "", `state=${state}`).toMatch(/color/);
      // glyph is a separate aria-hidden span so screen readers get text, not a symbol.
      expect(container!.querySelector('[aria-hidden="true"]'), `state=${state}`).toBeTruthy();
      if (root) act(() => root!.unmount());
      container!.remove();
      container = document.createElement("div");
      document.body.appendChild(container);
      root = createRoot(container);
    }
    expect(IEP_LIFECYCLE_STATES.length).toBe(15);
  });

  it("an unrecognized state renders VERBATIM — never coerced to a known state", () => {
    render(<LifecycleStateChip state="some_future_16th_state" />);
    expect(container!.textContent).toContain("some_future_16th_state");
    for (const known of IEP_LIFECYCLE_STATES) {
      expect(container!.textContent).not.toBe(known);
    }
  });
});
