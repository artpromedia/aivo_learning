// @vitest-environment jsdom
/**
 * ScratchPadSurface local mode — the truthful unavailable inset.
 * Design: AIVO Design Program Spec 3 §2.
 *
 * Contract pinned here:
 *   1. when the session API is unavailable the degradation is no longer
 *      silent: an honest compact inset says saving isn't ready and the work
 *      stays on this device, announced once politely;
 *   2. the pad keeps working — the inset never replaces the canvas, and the
 *      primary CTA ("keep drawing here") dismisses the inset because keeping
 *      working locally IS the current behavior;
 *   3. no retry is offered (a mid-work session swap could silently drop
 *      earlier strokes from the durable session);
 *   4. the real cause goes to ops (console breadcrumb), never to the DOM;
 *   5. a successful open renders NO inset.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { RenderableStageBeat } from "@/lib/tutor-stage/beatAdapter";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next-intl", () => ({
  useTranslations: (ns?: string) => {
    const t = (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      return vals ? `${full}:${JSON.stringify(vals)}` : full;
    };
    t.raw = (key: string) => key;
    return t;
  },
}));

vi.mock("./ScratchPadCanvas", () => ({
  ScratchPadCanvas: () => <div data-canvas="yes" />,
}));

const createScratchPadSession = vi.fn();
vi.mock("@/lib/api", () => ({
  createScratchPadSession: (...args: unknown[]) => createScratchPadSession(...args),
  autosaveScratchPad: vi.fn(async () => ({ status: "success", data: {} })),
  submitScratchPad: vi.fn(async () => ({ status: "success", data: {} })),
}));

import { ScratchPadSurface } from "./ScratchPadSurface";

const beat = {
  id: "beat-1",
  narration: "Draw it out.",
  surface: {
    id: "surface-1",
    type: "scratchpad",
    prompt: "Sketch two halves.",
    accessibility: { altText: "Scratch pad", reduceMotionSafe: true, keyboardAlternative: true },
  },
  renderMode: "scratchpad",
  validationIssues: [],
  isFallback: false,
} as unknown as RenderableStageBeat;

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
  vi.clearAllMocks();
});

async function render() {
  act(() => {
    root.render(
      <ScratchPadSurface beat={beat} learnerId="learner-1" onCapture={vi.fn()} />,
    );
  });
  // Let the open-session effect and the announce effect settle.
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("ScratchPadSurface local mode (session API unavailable)", () => {
  it("shows the honest inset while the canvas keeps working", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    createScratchPadSession.mockResolvedValue({
      status: "error",
      error: { code: "learning_svc_unreachable", message: "boom" },
    });
    await render();
    // Honest inset (mocked i18n echoes keys).
    expect(container.textContent).toContain("learner.lesson.unavailable.padTitle");
    expect(container.textContent).toContain("learner.lesson.unavailable.padBody");
    // The canvas is still there — the pad works.
    expect(container.querySelector('[data-canvas="yes"]')).toBeTruthy();
    // Announced once, politely.
    const region = container.querySelector('[aria-live="polite"]');
    expect(region?.textContent).toContain("learner.lesson.unavailable.padTitle");
    // No retry affordance — one button only (the alternate).
    const buttons = Array.from(container.querySelectorAll("button"));
    expect(buttons).toHaveLength(1);
    expect(buttons[0].textContent).toBe("learner.lesson.unavailable.padAlternate");
    // The real cause went to ops, not the DOM.
    expect(warn).toHaveBeenCalledWith("[scratch-pad] local-only mode: learning_svc_unreachable");
    expect(container.innerHTML).not.toContain("learning_svc_unreachable");
    warn.mockRestore();
  });

  it("the primary CTA dismisses the inset — keep working locally IS the behavior", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    createScratchPadSession.mockResolvedValue({ status: "error", error: { code: "x", message: "x" } });
    await render();
    const alternate = Array.from(container.querySelectorAll("button")).find((b) =>
      (b.textContent ?? "").includes("padAlternate"),
    );
    expect(alternate).toBeTruthy();
    act(() => {
      alternate!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(container.textContent).not.toContain("padTitle");
    // The canvas survives the dismissal.
    expect(container.querySelector('[data-canvas="yes"]')).toBeTruthy();
  });

  it("renders NO inset when the session opens successfully", async () => {
    createScratchPadSession.mockResolvedValue({
      status: "success",
      data: {
        session: { id: "s1", template: "blank" },
        pageId: "p1",
        adaptation: {},
      },
    });
    await render();
    expect(container.textContent).not.toContain("padTitle");
    expect(container.querySelector('[data-canvas="yes"]')).toBeTruthy();
  });
});
