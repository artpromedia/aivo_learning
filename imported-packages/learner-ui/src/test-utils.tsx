/**
 * Shared test harness for @aivo/learner-ui pattern suites (vitest + jsdom).
 * Excluded from the build (tsconfig `exclude`) — test-only code.
 */
import { vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { RegisterScanTarget, ScanTargetMeta } from "./scanTarget.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

export interface Harness {
  container: HTMLDivElement;
  render: (el: React.ReactElement) => void;
  unmount: () => void;
  remount: () => void;
  destroy: () => void;
}

/** Create a fresh mount point + root with render/unmount/remount helpers. */
export function createHarness(): Harness {
  const container = document.createElement("div");
  document.body.appendChild(container);
  let root: Root = createRoot(container);
  return {
    container,
    render(el) {
      act(() => root.render(el));
    },
    unmount() {
      act(() => root.unmount());
    },
    remount() {
      root = createRoot(container);
    },
    destroy() {
      act(() => root.unmount());
      container.remove();
    },
  };
}

export async function flush(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
  });
}

export function click(el: Element): void {
  act(() => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

export function key(el: Element, k: string): void {
  act(() => {
    el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
  });
}

/** All rendered buttons, in DOM order. */
export function buttonsOf(container: HTMLElement): HTMLButtonElement[] {
  return Array.from(container.querySelectorAll("button"));
}

export function buttonByText(container: HTMLElement, text: string): HTMLButtonElement {
  const b = buttonsOf(container).find((x) => (x.textContent ?? "").includes(text));
  if (!b) {
    throw new Error(
      `No button containing "${text}". Buttons: ${buttonsOf(container)
        .map((x) => JSON.stringify(x.textContent))
        .join(", ")}`,
    );
  }
  return b;
}

/** Recording spy for the registerScanTarget seam. */
export interface ScanSpy {
  register: RegisterScanTarget;
  /** ids currently registered (unregistered ids removed). */
  activeIds: () => string[];
  /** every registration ever seen. */
  all: () => Array<{ node: HTMLElement; meta: ScanTargetMeta }>;
  /** activate a registered control through the scan path. */
  activate: (id: string) => void;
}

export function createScanSpy(): ScanSpy {
  const active = new Map<string, { node: HTMLElement; meta: ScanTargetMeta }>();
  const seen: Array<{ node: HTMLElement; meta: ScanTargetMeta }> = [];
  const register: RegisterScanTarget = (node, meta) => {
    active.set(meta.id, { node, meta });
    seen.push({ node, meta });
    return () => {
      active.delete(meta.id);
    };
  };
  return {
    register,
    activeIds: () => Array.from(active.keys()),
    all: () => seen,
    activate: (id) => {
      const entry = active.get(id);
      if (!entry) throw new Error(`scan target "${id}" is not registered`);
      act(() => entry.meta.activate());
    },
  };
}

/** matchMedia stub for reduced-motion assertions (mirrors useReducedMotion.test). */
export function installMatchMedia(initialMatches: boolean) {
  const listeners = new Set<() => void>();
  let matches = initialMatches;
  const mql = {
    get matches() {
      return matches;
    },
    media: "(prefers-reduced-motion: reduce)",
    addEventListener: (_: string, cb: () => void) => listeners.add(cb),
    removeEventListener: (_: string, cb: () => void) => listeners.delete(cb),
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
  };
}

/** The polite live region's current text (joined across regions). */
export function liveText(container: HTMLElement): string {
  return Array.from(container.querySelectorAll('[aria-live="polite"]'))
    .map((r) => r.textContent ?? "")
    .join(" ")
    .trim();
}

/** Assert-friendly: the surface root carrying data-state. */
export function stateOf(container: HTMLElement): string | null {
  const el = container.querySelector("[data-state]");
  return el ? el.getAttribute("data-state") : null;
}
