// @vitest-environment jsdom
/**
 * AG1-6 (MI-09): On a 390px phone viewport, StageScene scales the 1280x800
 * stage by 390/1280 ≈ 0.305. Number pad keys rendered inside the scaled stage
 * at h-[46px] shrink to ~14px. They must stay >= 44px effective height at 390px
 * (either rendered outside the scaled stage or counter-scaled).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { projectSceneForClient } from "@aivo/content-pack/scene-client";
import { type SceneSpec } from "@aivo/content-pack/scene-spec";
import type { ClientStep, TutorShellIdentity } from "@aivo/lesson-shell";
import { StageScene } from "./StageScene";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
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

function ancestorScale(el: HTMLElement): number {
  let factor = 1;
  let cur: HTMLElement | null = el;
  while (cur) {
    const m = /scale\(([\d.]+)\)/.exec(cur.style.transform || "");
    if (m) factor *= Number(m[1]);
    cur = cur.parentElement;
  }
  return factor;
}

function declaredHeightPx(el: HTMLElement): number {
  const minH = parseFloat(el.style.minHeight);
  if (Number.isFinite(minH) && minH > 0) return minH;
  const h = parseFloat(el.style.height);
  if (Number.isFinite(h) && h > 0) return h;
  const cls = el.className || "";
  const arb = /\b(?:min-)?h-\[(\d+)px\]/.exec(cls);
  if (arb) return Number(arb[1]);
  if (/\b(?:min-)?h-12\b/.test(cls)) return 48;
  if (/\b(?:min-)?h-11\b/.test(cls)) return 44;
  return 0;
}

let container: HTMLDivElement;
let root: Root;
const origClientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");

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
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get: () => 390,
  });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  if (origClientWidth) {
    Object.defineProperty(HTMLElement.prototype, "clientWidth", origClientWidth);
  } else {
    delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
  }
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("AG1-6 StageScene number pad target size at 390px (MI-09)", () => {
  it("renders every pad key at >= 44px effective height on a 390px viewport and submits pad input", async () => {
    const onSubmit = vi.fn(async () => ({
      result: "correct" as const,
      reveal: null,
      feedback: "yes",
      revealHint: null,
      revealAnotherWay: null,
    }));
    const clientScene = projectSceneForClient(numericScene());
    const step: ClientStep = {
      id: "step-pad-1",
      stage: "practice",
      kind: "manipulate",
      prompt: clientScene.prompt,
      scene: clientScene,
    };
    act(() => {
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
    act(() => {
      vi.advanceTimersByTime(1100);
    });
    const letsGo = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find(
      (b) => b.textContent?.trim() === "letsGo",
    );
    expect(letsGo).toBeTruthy();
    act(() => letsGo!.click());

    const padLabels = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "a11yDelete"];
    for (const label of padLabels) {
      const btn = container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
      expect(btn, `pad button "${label}"`).toBeTruthy();
      const effectiveHeight = declaredHeightPx(btn!) * ancestorScale(btn!);
      expect(effectiveHeight, `pad button "${label}" effective height at 390px`).toBeGreaterThanOrEqual(44);
    }

    // Verify tapping "5" + Check still submits cleanly.
    const five = container.querySelector<HTMLButtonElement>('button[aria-label="5"]')!;
    const check = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find(
      (b) => b.textContent?.trim() === "check",
    )!;
    act(() => five.click());
    await act(async () => {
      check.click();
    });
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});
