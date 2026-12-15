// @vitest-environment jsdom
/**
 * AG1-4 (MI-01): The Stage ink layer is scratch work only.
 * - Check must never route through StubInkAssessor.
 * - Drawing ink strokes without entering a pad/choice answer keeps Check disabled.
 * - Rendered copy and all ten locale catalogues must never claim the tutor reads handwriting.
 * - Mobile's honest "Finger input only" copy stays intact.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { readFileSync } from "node:fs";
import path from "node:path";
import { projectSceneForClient } from "@aivo/content-pack/scene-client";
import { type SceneSpec } from "@aivo/content-pack/scene-spec";
import type { ClientStep, TutorShellIdentity } from "@aivo/lesson-shell";
import { StubInkAssessor } from "@aivo/stage-engine";
import enMessages from "../../../../messages/en.json";
import { StageScene } from "./StageScene";

const stageStrings = enMessages.learner.lesson.stage as unknown as Record<string, string>;

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, string | number>) => {
    const template = stageStrings[key] ?? key;
    if (!values) return template;
    return template.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? `{${k}}`));
  },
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

async function renderWorkingNumericScene(onSubmit = vi.fn(async () => ({ result: "correct" as const, reveal: null, feedback: "yes", revealHint: null, revealAnotherWay: null }))) {
  const clientScene = projectSceneForClient(numericScene());
  const step: ClientStep = {
    id: "step-ink-1",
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
        onSubmit={onSubmit}
        speak={() => {}}
      />,
    );
  });
  await act(async () => {
    vi.advanceTimersByTime(1100);
  });
  const letsGo = Array.from(container.querySelectorAll("button")).find(
    (b) => b.textContent?.trim() === stageStrings.letsGo,
  );
  if (letsGo) {
    await act(async () => {
      letsGo.click();
    });
  }
}

describe("AG1-4 StageScene ink honesty (MI-01)", () => {
  it("never calls StubInkAssessor on Check and treats ink strokes as scratch work only", async () => {
    const assessSpy = vi.spyOn(StubInkAssessor.prototype, "assess");
    const onSubmit = vi.fn(async () => ({
      result: "correct" as const,
      reveal: null,
      feedback: "yes",
      revealHint: null,
      revealAnotherWay: null,
    }));
    await renderWorkingNumericScene(onSubmit);

    // Open ink mode
    const inkToggle = container.querySelector(`button[aria-label="${stageStrings.a11yInkOpen}"]`) as HTMLButtonElement | null;
    expect(inkToggle).toBeTruthy();
    await act(async () => {
      inkToggle!.click();
    });

    // Rendered scratch-box copy must never claim the tutor reads handwriting.
    expect(container.textContent).not.toMatch(/reads it|read your writing/i);

    // Draw a stroke on the ink canvas.
    const canvas = container.querySelector("canvas") as HTMLCanvasElement;
    expect(canvas).toBeTruthy();
    canvas.setPointerCapture = vi.fn();
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1280, height: 800, right: 1280, bottom: 800, x: 0, y: 0, toJSON: () => ({}) });
    await act(async () => {
      canvas.dispatchEvent(new PointerEvent("pointerdown", { clientX: 100, clientY: 100, pointerId: 1, bubbles: true }));
      canvas.dispatchEvent(new PointerEvent("pointermove", { clientX: 200, clientY: 150, pointerId: 1, bubbles: true }));
      canvas.dispatchEvent(new PointerEvent("pointerup", { clientX: 200, clientY: 150, pointerId: 1, bubbles: true }));
    });

    // Check stays disabled when only scratch ink has been drawn (no pad entry yet).
    const checkBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === stageStrings.check,
    ) as HTMLButtonElement | undefined;
    expect(checkBtn).toBeTruthy();
    expect(checkBtn!.disabled).toBe(true);

    await act(async () => {
      checkBtn!.click();
    });
    expect(assessSpy).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(container.textContent).not.toMatch(/couldn't quite read your writing/i);
  });

  it("updates inkBox and inkFallback across all 10 locales so none claim handwriting reading, while keeping mobile Finger input only", () => {
    const messagesDir = path.resolve(__dirname, "../../../../messages");
    const locales = ["en", "es", "fr", "de", "pt", "ar", "hi", "ja", "ko", "zh"];
    for (const locale of locales) {
      const json = JSON.parse(readFileSync(path.join(messagesDir, `${locale}.json`), "utf8"));
      const stage = json.learner.lesson.stage as Record<string, string>;
      expect(stage.inkBox, `${locale}.inkBox`).toBeTruthy();
      expect(stage.inkBox, `${locale}.inkBox must not reference {tutor} reading ink`).not.toContain("{tutor}");
      expect(stage.inkBox, `${locale}.inkBox must not contain an em-dash`).not.toContain("—");
      expect(stage.inkFallback, `${locale}.inkFallback`).toBeTruthy();
    }
    expect(stageStrings.inkBox).not.toMatch(/reads it|read your writing/i);
    expect(stageStrings.inkFallback).not.toMatch(/read your writing|couldn't quite read/i);

    const mobileEnPath = path.resolve(__dirname, "../../../../../mobile/src/messages/en.json");
    const mobileEn = JSON.parse(readFileSync(mobileEnPath, "utf8"));
    expect(JSON.stringify(mobileEn)).toContain("Finger input only");
  });
});
