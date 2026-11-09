// @vitest-environment jsdom
/**
 * AnnounceOnce — single polite announcement, re-armed only by a new key.
 * Design: AIVO Design Program Spec 3 §2 — "announced once, calmly".
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { AnnounceOnce } from "./AnnounceOnce.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function region(): HTMLElement {
  return container.querySelector('[aria-live="polite"]') as HTMLElement;
}

describe("AnnounceOnce", () => {
  it("mounts empty, then announces the message once via the polite region", async () => {
    act(() => root.render(<AnnounceOnce message="The pen is ready." />));
    await act(async () => {
      await Promise.resolve();
    });
    expect(region().textContent).toBe("The pen is ready.");
    expect(region().getAttribute("role")).toBe("status");
  });

  it("does not re-announce when the message prop changes under the same key", async () => {
    act(() => root.render(<AnnounceOnce message="First." announceKey="state-a" />));
    await act(async () => {
      await Promise.resolve();
    });
    act(() => root.render(<AnnounceOnce message="Second (same state)." announceKey="state-a" />));
    await act(async () => {
      await Promise.resolve();
    });
    expect(region().textContent).toBe("First.");
  });

  it("a new key re-arms exactly one announcement for the new state", async () => {
    act(() => root.render(<AnnounceOnce message="First." announceKey="state-a" />));
    await act(async () => {
      await Promise.resolve();
    });
    act(() => root.render(<AnnounceOnce message="Settled." announceKey="state-b" />));
    await act(async () => {
      await Promise.resolve();
    });
    expect(region().textContent).toBe("Settled.");
  });
});
