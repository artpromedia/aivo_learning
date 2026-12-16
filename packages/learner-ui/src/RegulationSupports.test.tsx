// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FirstThenStrip,
  LessonRegulationSupports,
  VisualTimer,
} from "./RegulationSupports.js";
import {
  computeVisualTimerState,
  resolveRegulationSupports,
} from "./regulationSupportsModel.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("regulationSupportsModel (AG2-3)", () => {
  it("stays off by default and activates only for profiles that request first_then or visual_timer", () => {
    expect(resolveRegulationSupports(null)).toEqual({
      showFirstThen: false,
      showVisualTimer: false,
    });
    expect(resolveRegulationSupports({ supports: ["Read aloud", "Smaller steps"] })).toEqual({
      showFirstThen: false,
      showVisualTimer: false,
    });
    expect(resolveRegulationSupports({ regulationSupports: ["first_then"] })).toEqual({
      showFirstThen: true,
      showVisualTimer: false,
    });
    expect(resolveRegulationSupports({ regulationSupports: ["visual_timer"] })).toEqual({
      showFirstThen: false,
      showVisualTimer: true,
    });
    expect(
      resolveRegulationSupports({ regulationSupports: ["First–then board", "Visual timer"] }),
    ).toEqual({
      showFirstThen: true,
      showVisualTimer: true,
    });
  });

  it("computes elapsed and remaining modes without failing when elapsed passes planned time", () => {
    expect(
      computeVisualTimerState({ elapsedSeconds: 65, plannedSeconds: 180, mode: "elapsed" }),
    ).toMatchObject({
      mode: "elapsed",
      clockText: "1:05",
      overPlanned: false,
    });
    expect(
      computeVisualTimerState({ elapsedSeconds: 200, plannedSeconds: 180, mode: "remaining" }),
    ).toMatchObject({
      mode: "remaining",
      displaySeconds: 0,
      clockText: "0:00",
      progressRatio: 0,
      overPlanned: true,
    });
  });
});

describe("LessonRegulationSupports web components (AG2-3)", () => {
  it("renders nothing when the learner profile does not ask for first_then or visual_timer", () => {
    act(() => {
      root.render(
        <LessonRegulationSupports
          source={{ supports: ["Read aloud"] }}
          firstLabel="Warm up"
          thenLabel="Try it"
          stepKey="step-1"
        />,
      );
    });
    expect(container.querySelector('[data-testid="lesson-regulation-supports"]')).toBeNull();
    expect(container.querySelector('[data-testid="lesson-first-then-strip"]')).toBeNull();
    expect(container.querySelector('[data-testid="lesson-visual-timer"]')).toBeNull();
  });

  it("renders FirstThenStrip and non-pressuring VisualTimer only when requested, and never fails when time runs out", () => {
    act(() => {
      root.render(
        <LessonRegulationSupports
          source={{ regulationSupports: ["first_then", "visual_timer"] }}
          firstLabel="Practice"
          thenLabel="Check in"
          stepKey="step-2"
          plannedSeconds={10}
        />,
      );
    });

    expect(container.querySelector('[data-testid="lesson-first-then-strip"]')?.textContent).toContain("Practice");
    expect(container.querySelector('[data-testid="lesson-first-then-strip"]')?.textContent).toContain("Check in");

    const clock = () => container.querySelector('[data-testid="lesson-visual-timer-clock"]')?.textContent;
    expect(clock()).toBe("0:00");

    // Advance 4 seconds in elapsed mode
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(clock()).toBe("0:04");

    // Switch to remaining mode (6 seconds left)
    const toggle = container.querySelector<HTMLButtonElement>('[data-testid="lesson-visual-timer-mode-toggle"]')!;
    act(() => toggle.click());
    expect(clock()).toBe("0:06");

    // Advance past plannedSeconds: stays calmly at 0:00 with a no-rush note, never fails or unmounts
    act(() => {
      vi.advanceTimersByTime(10000);
    });
    expect(clock()).toBe("0:00");
    expect(container.querySelector('[data-testid="lesson-visual-timer-no-rush"]')?.textContent).toContain(
      "Take your time",
    );

    // Advancing to a new step resets the elapsed clock cleanly
    act(() => {
      root.render(
        <LessonRegulationSupports
          source={{ regulationSupports: ["first_then", "visual_timer"] }}
          firstLabel="Check in"
          thenLabel={null}
          stepKey="step-3"
          plannedSeconds={10}
        />,
      );
    });
    expect(container.querySelector('[data-testid="lesson-first-then-strip-then"]')?.textContent).toContain(
      "Finish and celebrate",
    );
    // Verify the clock actually reset for the new step (remaining returns to 0:10, no-rush clears, elapsed is 0:00)
    expect(clock()).toBe("0:10");
    expect(container.querySelector('[data-testid="lesson-visual-timer-no-rush"]')).toBeNull();
    act(() => {
      container.querySelector<HTMLButtonElement>('[data-testid="lesson-visual-timer-mode-toggle"]')?.click();
    });
    expect(clock()).toBe("0:00");
  });

  it("never shows the same word for First and Then, and mirrors the arrow in RTL locales (F6)", () => {
    act(() => {
      root.render(
        <FirstThenStrip
          firstLabel="Practice"
          thenLabel="Practice"
          dir="rtl"
        />,
      );
    });
    expect(container.querySelector('[data-testid="lesson-first-then-strip-first"]')?.textContent).toContain("Practice");
    expect(container.querySelector('[data-testid="lesson-first-then-strip-then"]')?.textContent).toContain(
      "Finish and celebrate",
    );
    const arrow = container.querySelector<HTMLElement>('[data-testid="lesson-first-then-strip-arrow"]');
    expect(arrow).toBeTruthy();
    expect(arrow?.style.transform).toContain("scaleX(-1)");
    expect(arrow?.getAttribute("data-rtl-mirror")).toBe("true");
  });

  it("guards missing/unknown step stages and skips consecutive identical stages (F6 + cached-lesson guard)", async () => {
    const { findNextDistinctStage, normalizeLessonStage } = await import("./regulationSupportsModel.js");
    expect(normalizeLessonStage("practice")).toBe("practice");
    expect(normalizeLessonStage(undefined)).toBeNull();
    expect(normalizeLessonStage("unknown-legacy-stage")).toBeNull();
    expect(
      findNextDistinctStage(
        [{ stage: "practice" }, { stage: "practice" }, { stage: undefined }, { stage: "show" }],
        0,
        "practice",
      ),
    ).toBe("show");
    expect(
      findNextDistinctStage([{ stage: "reflect" }, { stage: "reflect" }], 0, "reflect"),
    ).toBeNull();
  });

  it("E3: never shows the same word twice in First-Then when a cached legacy lesson has an unknown stage", async () => {
    const { deriveFirstThenCopy, normalizeLessonStage } = await import("./regulationSupportsModel.js");
    const legacyStage = normalizeLessonStage("cached_legacy_stage");
    expect(legacyStage).toBeNull();
    const copy = deriveFirstThenCopy({
      currentLabel: legacyStage ?? "",
      nextLabel: null,
      fallbackThenLabel: "Finish and celebrate",
    });
    expect(copy.first.trim().length).toBeGreaterThan(0);
    expect(copy.then.trim().length).toBeGreaterThan(0);
    expect(copy.first.toLowerCase()).not.toBe(copy.then.toLowerCase());

    act(() => {
      root.render(<FirstThenStrip firstLabel="" thenLabel={null} />);
    });
    const firstText = container.querySelector('[data-testid="lesson-first-then-strip-first"]')?.textContent ?? "";
    const thenText = container.querySelector('[data-testid="lesson-first-then-strip-then"]')?.textContent ?? "";
    expect(firstText).not.toContain("Finish and celebrate");
    expect(thenText).toContain("Finish and celebrate");
  });

  it("renders standalone FirstThenStrip and VisualTimer cleanly when paused", () => {
    act(() => {
      root.render(
        <>
          <FirstThenStrip firstLabel="Read" thenLabel="Solve" />
          <VisualTimer stepKey="s1" paused />
        </>,
      );
    });
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(container.querySelector('[data-testid="lesson-visual-timer-clock"]')?.textContent).toBe("0:00");
  });
});
