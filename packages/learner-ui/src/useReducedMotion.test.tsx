// @vitest-environment jsdom
/**
 * useReducedMotion — OS preference ∪ profile flag, live-subscribed, SSR-safe.
 * Design: AIVO Design Program Spec 3 — one reduced-motion source of truth.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useReducedMotion } from "./useReducedMotion.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Listener = () => void;

function installMatchMedia(initialMatches: boolean) {
  const listeners = new Set<Listener>();
  let matches = initialMatches;
  const mql = {
    get matches() {
      return matches;
    },
    media: "(prefers-reduced-motion: reduce)",
    addEventListener: (_: string, cb: Listener) => listeners.add(cb),
    removeEventListener: (_: string, cb: Listener) => listeners.delete(cb),
  };
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation(() => mql),
  );
  return {
    set(next: boolean) {
      matches = next;
      for (const cb of Array.from(listeners)) cb();
    },
    listenerCount: () => listeners.size,
  };
}

function Probe({ flag }: { flag?: boolean }) {
  const reduced = useReducedMotion(flag);
  return <output>{String(reduced)}</output>;
}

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
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function value(): string {
  return container.querySelector("output")?.textContent ?? "";
}

describe("useReducedMotion", () => {
  it("reflects the OS preference", () => {
    installMatchMedia(true);
    act(() => root.render(<Probe />));
    expect(value()).toBe("true");
  });

  it("is false when neither the OS nor the profile asks for reduced motion", () => {
    installMatchMedia(false);
    act(() => root.render(<Probe />));
    expect(value()).toBe("false");
  });

  it("updates live when the OS preference changes mid-session", () => {
    const mm = installMatchMedia(false);
    act(() => root.render(<Probe />));
    expect(value()).toBe("false");
    act(() => mm.set(true));
    expect(value()).toBe("true");
    act(() => mm.set(false));
    expect(value()).toBe("false");
  });

  it("profile flag forces reduced motion even when the OS does not (union)", () => {
    installMatchMedia(false);
    act(() => root.render(<Probe flag />));
    expect(value()).toBe("true");
  });

  it("OS preference wins even when the profile flag is false (union, not override)", () => {
    installMatchMedia(true);
    act(() => root.render(<Probe flag={false} />));
    expect(value()).toBe("true");
  });

  it("unsubscribes from the media query on unmount", () => {
    const mm = installMatchMedia(false);
    act(() => root.render(<Probe />));
    expect(mm.listenerCount()).toBeGreaterThan(0);
    act(() => root.unmount());
    expect(mm.listenerCount()).toBe(0);
    // Re-create the root so afterEach's unmount stays valid.
    root = createRoot(container);
  });

  it("is safe when matchMedia is missing (SSR-shaped environments)", () => {
    vi.stubGlobal("matchMedia", undefined);
    act(() => root.render(<Probe />));
    expect(value()).toBe("false");
  });
});
