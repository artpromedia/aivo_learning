// @vitest-environment jsdom
/**
 * HW-AG1-2: When StageScene enters ink mode on pen-down (`pointerType === "pen"`),
 * the very first pen stroke starts on that same event and is NOT lost.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { projectSceneForClient } from "@aivo/content-pack/scene-client";
import type { SceneSpec } from "@aivo/content-pack/scene-spec";
import type { ClientStep, TutorShellIdentity } from "@aivo/lesson-shell";
import enMessages from "../../../../messages/en.json";
import { StageScene } from "./StageScene";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const stageStrings = enMessages.learner.lesson.stage as unknown as Record<string, string>;

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, string | number>) => {
    const template = stageStrings[key] ?? key;
    if (!values) return template;
    return template.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? `{${k}}`));
  },
}));

const emitEventSpy = vi.fn();
vi.mock("@/lib/analytics/events", () => ({
  emitEvent: (...args: unknown[]) => emitEventSpy(...args),
}));

const tutor: TutorShellIdentity = {
  slug: "nova",
  name: "Nova",
  emoji: "⭐",
  subject: "Math",
  color: "#7C3AED",
  tint: "#F5F3FF",
  border: "#DDD6FE",
  promise: "We count together",
  shell: "default",
};

function numericScene(): SceneSpec {
  return {
    sceneId: "nova-add-within-10",
    tutor: "nova",
    band: "k5",
    theme: "nova-world",
    skill: "Addition · K",
    primitive: "manipulate",
    variant: "ring",
    prompt: "3 plus 2 equals how many?",
    greet: "Count them up!",
    win: "5 — great work!",
    sources: [{ label: "⭐", category: "a" }],
    zones: [{ accepts: "*" }],
    answer: { kind: "count", target: 5 },
    scaffolds: [],
  };
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  emitEventSpy.mockClear();
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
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

function penEvent(type: "pointerdown" | "pointermove" | "pointerup", clientX: number, clientY: number) {
  const ev = new MouseEvent(type, {
    bubbles: true,
    clientX,
    clientY,
    buttons: type === "pointerup" ? 0 : 1,
  });
  Object.defineProperty(ev, "pointerId", { value: 7 });
  Object.defineProperty(ev, "pointerType", { value: "pen" });
  Object.defineProperty(ev, "pressure", { value: type === "pointerup" ? 0 : 0.6 });
  return ev;
}

describe("HW-AG1-2 StageScene pen-down auto-enter ink mode", () => {
  it("captures the first pen stroke on the same pointerdown event that enters ink mode", async () => {
    const clientScene = projectSceneForClient(numericScene());
    const step: ClientStep = {
      id: "step-pen-1",
      stage: "practice",
      kind: "manipulate",
      prompt: clientScene.prompt,
      scene: clientScene,
    };
    await act(async () => {
      root.render(
        <StageScene
          step={step}
          scene={clientScene}
          learnerAgeBand="prek2"
          prefersReducedMotion
          tutor={tutor}
          awaitingNext={false}
          sound={{ cue: () => {}, count: () => {} }}
          onLearnerEvent={emitEventSpy}
          onSubmit={vi.fn(async () => ({
            result: "correct" as const,
            reveal: null,
            feedback: "yes",
            revealHint: null,
            revealAnotherWay: null,
          }))}
        />,
      );
    });

    await act(async () => {
      vi.advanceTimersByTime(1100);
    });
    const startBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === stageStrings.letsGo,
    );
    if (startBtn) {
      await act(async () => {
        startBtn.click();
      });
    }

    const stageEl = container.querySelector('[tabindex="-1"]') as HTMLElement;
    expect(stageEl).toBeTruthy();
    const canvasEl = stageEl.querySelector("canvas") as HTMLCanvasElement;
    expect(canvasEl).toBeTruthy();

    vi.spyOn(stageEl, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 1280,
      height: 720,
      right: 1280,
      bottom: 720,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    vi.spyOn(canvasEl, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 1280,
      height: 720,
      right: 1280,
      bottom: 720,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    // Pen-down while ink mode is initially OFF, drag, and pen-up
    await act(async () => {
      stageEl.dispatchEvent(penEvent("pointerdown", 200, 200));
    });
    await act(async () => {
      stageEl.dispatchEvent(penEvent("pointermove", 320, 220));
      stageEl.dispatchEvent(penEvent("pointerup", 320, 220));
    });

    const strokeEvents = emitEventSpy.mock.calls.filter(([name]) => name === "stage_ink_strokes");
    expect(strokeEvents.length).toBeGreaterThanOrEqual(1);
    expect(strokeEvents[strokeEvents.length - 1][1]).toMatchObject({ strokeCount: 1 });
  });
});
