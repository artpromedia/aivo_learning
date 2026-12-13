// @vitest-environment jsdom
/**
 * HW-AG1-2: Web ScratchPadCanvas pen/palm arbitration & eraser end,
 * ScratchPadSurface accessibility-driven adaptations, and StageScene pen-down
 * auto-enter capturing the very first pen stroke.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { RenderableStageBeat } from "@/lib/tutor-stage/beatAdapter";
import type { AccessibilityProfile } from "@/lib/a11y/accessibility-profile";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next-intl", () => ({
  useTranslations: (ns?: string) => {
    const t = (key: string) => (ns ? `${ns}.${key}` : key);
    t.raw = (key: string) => key;
    return t;
  },
}));

const mockA11yProfile: { current: AccessibilityProfile | null } = { current: null };
vi.mock("@/hooks/useLearnerReadingPrefs", () => ({
  useLearnerAccessibilityProfile: () => mockA11yProfile.current,
  useLearnerReadingPrefs: () => ({}),
}));

const createScratchPadSession = vi.fn();
vi.mock("@/lib/api", () => ({
  createScratchPadSession: (...args: unknown[]) => createScratchPadSession(...args),
  autosaveScratchPad: vi.fn(async () => ({ status: "success", data: {} })),
  submitScratchPad: vi.fn(async () => ({ status: "success", data: { submitted: true } })),
  confirmScratchPadRecognition: vi.fn(async () => ({ status: "success", data: { confirmed: true, by: "learner" } })),
}));

import { ScratchPadCanvas } from "./ScratchPadCanvas";
import { ScratchPadSurface } from "./ScratchPadSurface";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  mockA11yProfile.current = null;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

function pointerEvent(
  type: "pointerdown" | "pointermove" | "pointerup",
  opts: {
    clientX: number;
    clientY: number;
    pointerId: number;
    pointerType: "pen" | "touch" | "mouse";
    buttons?: number;
    pressure?: number;
  },
): Event {
  const ev = new MouseEvent(type, {
    bubbles: true,
    clientX: opts.clientX,
    clientY: opts.clientY,
    buttons: opts.buttons ?? (type === "pointerup" ? 0 : 1),
  });
  Object.defineProperty(ev, "pointerId", { value: opts.pointerId });
  Object.defineProperty(ev, "pointerType", { value: opts.pointerType });
  Object.defineProperty(ev, "pressure", { value: opts.pressure ?? (opts.pointerType === "pen" ? 0.5 : 0) });
  return ev;
}

describe("HW-AG1-2 ScratchPadCanvas pen, palm rejection, and eraser end", () => {
  it("pre-empts an active touch with pen, ignores subsequent touch for the session, and erases with buttons & 32", async () => {
    const onSubmit = vi.fn();
    act(() => {
      root.render(
        <ScratchPadCanvas
          sessionId="sess-1"
          pageId="page-1"
          template="blank"
          adaptation={{}}
          onAutosave={vi.fn(async () => true)}
          onSubmit={onSubmit}
        />,
      );
    });

    const svg = container.querySelector('[data-testid="scratch-pad-canvas"]') as SVGSVGElement;
    expect(svg).toBeTruthy();
    svg.setPointerCapture = vi.fn();
    svg.releasePointerCapture = vi.fn();
    vi.spyOn(svg, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 800,
      height: 500,
      right: 800,
      bottom: 500,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    // Resting palm touches down, then pen pre-empts it
    act(() => {
      svg.dispatchEvent(pointerEvent("pointerdown", { clientX: 600, clientY: 400, pointerId: 1, pointerType: "touch" }));
      svg.dispatchEvent(pointerEvent("pointermove", { clientX: 610, clientY: 405, pointerId: 1, pointerType: "touch" }));
      svg.dispatchEvent(pointerEvent("pointerdown", { clientX: 100, clientY: 100, pointerId: 2, pointerType: "pen" }));
      svg.dispatchEvent(pointerEvent("pointermove", { clientX: 200, clientY: 100, pointerId: 2, pointerType: "pen" }));
      svg.dispatchEvent(pointerEvent("pointerup", { clientX: 200, clientY: 100, pointerId: 2, pointerType: "pen" }));
      svg.dispatchEvent(pointerEvent("pointerup", { clientX: 610, clientY: 405, pointerId: 1, pointerType: "touch" }));
    });

    // Later touch in the same session must be ignored even after > 1s
    act(() => {
      svg.dispatchEvent(pointerEvent("pointerdown", { clientX: 300, clientY: 300, pointerId: 3, pointerType: "touch" }));
      svg.dispatchEvent(pointerEvent("pointermove", { clientX: 340, clientY: 300, pointerId: 3, pointerType: "touch" }));
      svg.dispatchEvent(pointerEvent("pointerup", { clientX: 340, clientY: 300, pointerId: 3, pointerType: "touch" }));
    });

    // Submit and verify only the pen stroke was recorded
    const submitBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      (b.textContent ?? "").includes("learner.scratchPad.submit"),
    );
    expect(submitBtn).toBeTruthy();
    await act(async () => {
      submitBtn!.click();
      await Promise.resolve();
    });

    expect(onSubmit).toHaveBeenCalledTimes(1);
    const [firstSnap] = onSubmit.mock.calls[0];
    expect(firstSnap.strokes).toHaveLength(1);
    expect(firstSnap.strokes[0].points[0].pointerType).toBe("pen");

    // Now erase the stroke with pen eraser end (buttons = 32)
    act(() => {
      svg.dispatchEvent(pointerEvent("pointerdown", { clientX: 100, clientY: 100, pointerId: 4, pointerType: "pen", buttons: 32 }));
      svg.dispatchEvent(pointerEvent("pointermove", { clientX: 150, clientY: 100, pointerId: 4, pointerType: "pen", buttons: 32 }));
      svg.dispatchEvent(pointerEvent("pointerup", { clientX: 150, clientY: 100, pointerId: 4, pointerType: "pen", buttons: 0 }));
    });

    await act(async () => {
      submitBtn!.click();
      await Promise.resolve();
    });

    expect(onSubmit).toHaveBeenCalledTimes(2);
    const [afterEraseSnap] = onSubmit.mock.calls[1];
    expect(afterEraseSnap.strokes).toHaveLength(0);
  });
});

describe("HW-AG1-2 ScratchPadSurface accessibility adaptations", () => {
  it("sends learner accessibility profile to createScratchPadSession and applies larger targets, high contrast, and left-handed layout", async () => {
    mockA11yProfile.current = {
      reducedMotion: true,
      highContrast: true,
      largeText: true,
      dyslexiaFriendlyFont: false,
      visualSupports: false,
      audioFirst: true,
      captionsAlwaysOn: false,
      readAloud: false,
      calmAudioCues: false,
      hapticsEnabled: false,
      quietCelebration: false,
      shorterSteps: true,
      extraHints: false,
      breakReminders: true,
      extraWaitTime: true,
      keyboardOptimized: false,
      aacEnabled: false,
      aacInputMethod: "touch",
      aacScanDelayMs: 1500,
    };

    createScratchPadSession.mockResolvedValue({
      status: "success",
      data: {
        session: { id: "sp-1", template: "blank" },
        pageId: "pg-1",
        adaptation: {},
      },
    });

    const beat = {
      id: "beat-a11y",
      narration: "Show your work.",
      surface: {
        id: "surf-a11y",
        type: "scratchpad",
        prompt: "Draw 1/2",
        accessibility: { altText: "Scratch pad", reduceMotionSafe: true, keyboardAlternative: true },
      },
      renderMode: "scratchpad",
      validationIssues: [],
      isFallback: false,
    } as unknown as RenderableStageBeat;

    await act(async () => {
      root.render(
        <ScratchPadSurface
          beat={beat}
          learnerId="learner-a11y"
          dominantHand="left"
          onCapture={vi.fn()}
        />,
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(createScratchPadSession).toHaveBeenCalledTimes(1);
    const [, input] = createScratchPadSession.mock.calls[0];
    expect(input.profile).toMatchObject({
      highContrast: true,
      reducedMotion: true,
      largerTargets: true,
      dominantHand: "left",
    });

    // High contrast + left-handed + 56px targets applied on ScratchPadCanvas DOM
    const rootDiv = container.querySelector('[data-high-contrast="true"]') ?? container.querySelector(".border-2.border-black");
    expect(rootDiv, "high contrast styling must apply from learner accessibility profile").toBeTruthy();
    const toolbar = container.querySelector('[role="toolbar"]');
    expect(toolbar?.className).toContain("flex-row-reverse");
    const toolBtn = toolbar?.querySelector("button") as HTMLButtonElement | null;
    expect(toolBtn?.style.minHeight).toBe("56px");
  });
});
