// @vitest-environment jsdom
/**
 * D11-R4: StageScene CloudCoachStrip mount, phone reflow outside the scaled
 * scene, >= 64px learner action targets at 390x844, single initial hint with
 * additional rungs on demand, and draft preservation across orientation
 * changes and opening help.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { projectSceneForClient } from "@aivo/content-pack/scene-client";
import { type SceneSpec } from "@aivo/content-pack/scene-spec";
import type { ClientStep, TutorShellIdentity } from "@aivo/lesson-shell";
import { StageScene, type SceneSubmitResult } from "./StageScene";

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
  shellName: "Math workspace",
};

function sampleScene(overrides: Partial<SceneSpec> = {}): SceneSpec {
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
    answer: { kind: "choice", options: [4, 5, 6], correct: 5, question: "Pick the total" },
    scaffolds: [],
    ...overrides,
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
  if (/\b(?:min-)?h-16\b/.test(cls)) return 64;
  if (/\b(?:min-)?h-14\b/.test(cls)) return 56;
  if (/\b(?:min-)?h-12\b/.test(cls)) return 48;
  if (/\b(?:min-)?h-11\b/.test(cls)) return 44;
  return 0;
}

let container: HTMLDivElement;
let root: Root;
let mockWidth = 390;
let resizeCallbacks: Array<() => void> = [];
const origClientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");

beforeEach(() => {
  vi.useFakeTimers();
  mockWidth = 390;
  resizeCallbacks = [];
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
    private cb: () => void;
    constructor(cb: () => void) {
      this.cb = cb;
      resizeCallbacks.push(cb);
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get: () => mockWidth,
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

function mountWorking(
  stored: SceneSpec,
  opts: {
    learnerAgeBand?: "prek2" | "g35" | "g68" | "g912";
    prefersReducedMotion?: boolean;
    onSubmit?: () => Promise<SceneSubmitResult>;
    onStuck?: () => Promise<{ kind: string; text: string } | null>;
  } = {},
) {
  const clientScene = projectSceneForClient(stored);
  const step: ClientStep = {
    id: "step-r4",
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
        learnerAgeBand={opts.learnerAgeBand ?? "prek2"}
        prefersReducedMotion={opts.prefersReducedMotion ?? false}
        tutor={tutor}
        awaitingNext={false}
        sound={{ cue: () => {}, count: () => {} }}
        onSubmit={
          opts.onSubmit ??
          vi.fn(async () => ({
            result: "correct" as const,
            reveal: null,
            feedback: stored.win ?? "Nice!",
            revealHint: null,
            revealAnotherWay: null,
          }))
        }
        onStuck={opts.onStuck}
        speak={() => {}}
      />,
    );
  });
  act(() => void vi.advanceTimersByTime(1100));
  const letsGo = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find(
    (b) => b.textContent?.trim() === "letsGo",
  );
  expect(letsGo).toBeTruthy();
  act(() => letsGo!.click());
}

describe("D11-R4 StageScene CloudCoachStrip and phone reflow", () => {
  it("mounts CloudCoachStrip below the scaled artwork with no duplicate PNG or live region", () => {
    mountWorking(sampleScene());
    const strip = container.querySelector<HTMLElement>("[data-stage-coach]");
    expect(strip).toBeTruthy();
    expect(ancestorScale(strip!)).toBe(1);
    // Duplicate floating PNG is gone
    expect(container.querySelector('img[src="/assets/cloud-coach.png"]')).toBeNull();
    // CloudCoachStrip SVG artwork is rendered
    const coachImg = strip!.querySelector<HTMLImageElement>('img[src^="/assets/cloud-coach/"]');
    expect(coachImg).toBeTruthy();
    expect(coachImg!.getAttribute("src")).toBe("/assets/cloud-coach/listening.svg");
    // Only one aria-live="polite" message region for the coach
    expect(container.querySelectorAll('[aria-live="polite"]')).toHaveLength(1);
  });

  it("reflows phone prompt and response outside the scaled stage with >= 64px targets at 390px", () => {
    mountWorking(sampleScene());
    const promptCard = container.querySelector<HTMLElement>('[data-testid="stage-phone-prompt"]');
    expect(promptCard).toBeTruthy();
    expect(ancestorScale(promptCard!)).toBe(1);

    const responseDock = container.querySelector<HTMLElement>('[data-testid="stage-phone-response"]');
    expect(responseDock).toBeTruthy();
    expect(ancestorScale(responseDock!)).toBe(1);

    // Read-aloud, choice chips, Check, and Help controls are all >= 64px effective height
    const readAloud = promptCard!.querySelector<HTMLButtonElement>('button[aria-label="a11yReadAloud"]');
    expect(readAloud).toBeTruthy();
    expect(declaredHeightPx(readAloud!) * ancestorScale(readAloud!)).toBeGreaterThanOrEqual(64);

    const choices = Array.from(responseDock!.querySelectorAll<HTMLButtonElement>('[role="group"] button'));
    expect(choices.length).toBe(3);
    for (const btn of choices) {
      expect(declaredHeightPx(btn) * ancestorScale(btn)).toBeGreaterThanOrEqual(64);
    }

    const checkBtn = Array.from(responseDock!.querySelectorAll<HTMLButtonElement>("button")).find(
      (b) => b.textContent?.trim() === "check",
    );
    expect(checkBtn).toBeTruthy();
    expect(declaredHeightPx(checkBtn!) * ancestorScale(checkBtn!)).toBeGreaterThanOrEqual(64);

    const helpButtons = Array.from(container.querySelectorAll<HTMLButtonElement>('[role="group"][aria-label="a11yHelp"] button'));
    // Surfaces a single initial hint before help is opened
    expect(helpButtons).toHaveLength(1);
    expect(helpButtons[0].textContent?.trim()).toBe("ladderNudge");
    expect(declaredHeightPx(helpButtons[0]) * ancestorScale(helpButtons[0])).toBeGreaterThanOrEqual(64);
  });

  it("reveals additional help rungs on demand, updates pose, and preserves learner draft across help and orientation changes", async () => {
    const onStuck = vi.fn(async () => ({ kind: "hint", text: "Try counting on from 3." }));
    mountWorking(sampleScene({ answer: { kind: "count", target: 5 } }), { onStuck });

    // Enter a draft digit "5" on phone
    const five = container.querySelector<HTMLButtonElement>('button[aria-label="5"]')!;
    expect(declaredHeightPx(five) * ancestorScale(five)).toBeGreaterThanOrEqual(64);
    act(() => five.click());
    expect(container.querySelector('span[role="status"]')?.textContent).toBe("5");

    // Click initial hint -> transitions pose to hint and reveals other rungs on demand
    const initialHelp = container.querySelector<HTMLButtonElement>('[role="group"][aria-label="a11yHelp"] button')!;
    act(() => initialHelp.click());
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(onStuck).toHaveBeenCalledTimes(1);
    const allHelp = Array.from(container.querySelectorAll<HTMLButtonElement>('[role="group"][aria-label="a11yHelp"] button'));
    expect(allHelp.map((b) => b.textContent?.trim())).toEqual(["ladderNudge", "ladderStrategy", "ladderShowMe"]);
    expect(allHelp[2].disabled).toBe(true); // rung 2 still locked until rung 1 used
    expect(container.querySelector('[data-stage-coach] img')?.getAttribute("src")).toBe("/assets/cloud-coach/hint.svg");
    // Draft survived opening help
    expect(container.querySelector('span[role="status"]')?.textContent).toBe("5");

    // Simulate orientation change: 390 -> 844 -> 390
    mockWidth = 844;
    act(() => resizeCallbacks.forEach((cb) => cb()));
    expect(container.querySelector('span[role="status"]')?.textContent).toBe("5");

    mockWidth = 390;
    act(() => resizeCallbacks.forEach((cb) => cb()));
    expect(container.querySelector('span[role="status"]')?.textContent).toBe("5");
  });

  it("uses well-done pose ONLY after a verified correct verdict, and never on support reveal", async () => {
    const onSubmit = vi.fn(async (): Promise<SceneSubmitResult> => ({
      result: "correct",
      reveal: null,
      feedback: "Great job!",
      revealHint: null,
      revealAnotherWay: null,
    }));
    mountWorking(sampleScene(), { onSubmit });

    const chip5 = Array.from(container.querySelectorAll<HTMLButtonElement>('[role="group"] button')).find(
      (b) => b.textContent?.trim() === "5",
    )!;
    act(() => chip5.click());
    const check = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find(
      (b) => b.textContent?.trim() === "check",
    )!;
    act(() => check.click());
    await act(async () => {
      await Promise.resolve();
    });
    expect(container.querySelector('[data-stage-coach] img')?.getAttribute("src")).toBe("/assets/cloud-coach/well-done.svg");
  });

  it("does NOT use well-done after a solve-together support reveal, and uses reading pose during read-aloud", async () => {
    const onSubmit = vi.fn(async (): Promise<SceneSubmitResult> => ({
      result: "support",
      reveal: { sceneResponse: { value: 5 } },
      feedback: "Let's look together!",
      revealHint: null,
      revealAnotherWay: null,
    }));
    mountWorking(sampleScene(), { onSubmit });

    // Read-aloud playback sets pose to reading during word sweep
    const readAloud = container.querySelector<HTMLButtonElement>('button[aria-label="a11yReadAloud"]')!;
    act(() => readAloud.click());
    act(() => void vi.advanceTimersToNextTimer());
    expect(container.querySelector('[data-stage-coach] img')?.getAttribute("src")).toBe("/assets/cloud-coach/reading.svg");
    act(() => void vi.advanceTimersByTime(5000));

    // Support verdict must NOT trigger well-done
    const chip4 = Array.from(container.querySelectorAll<HTMLButtonElement>('[role="group"] button')).find(
      (b) => b.textContent?.trim() === "4",
    )!;
    act(() => chip4.click());
    const check = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find(
      (b) => b.textContent?.trim() === "check",
    )!;
    act(() => check.click());
    await act(async () => {
      await Promise.resolve();
    });
    expect(container.querySelector('[data-stage-coach] img')?.getAttribute("src")).not.toBe("/assets/cloud-coach/well-done.svg");
  });

  it("M7: accepts physical keyboard -, ., / on fraction range scenes, blocks Enter on unfinished fractions, and omits unsupported keys on count scenes", async () => {
    const onSubmit = vi.fn(async (): Promise<SceneSubmitResult> => ({
      result: "correct",
      reveal: null,
      feedback: "Great!",
      revealHint: null,
      revealAnotherWay: null,
    }));
    const fracRange = sampleScene({
      sceneId: "nova-frac-range-m7",
      answer: {
        kind: "range",
        target: -2.4,
        tolerance: 0.001,
        numericGrammar: { version: "numeric/v1", decimal: ".", fraction: true },
      },
    });
    mountWorking(fracRange, { onSubmit });

    // Brackets are never accepted by interpretNumeric and must not be offered
    expect(container.querySelector('[data-testid="stage-math-keypad"] button[data-key="("]')).toBeNull();
    expect(container.querySelector('[data-testid="stage-math-keypad"] button[data-key=")"]')).toBeNull();
    expect(container.querySelector('[data-testid="stage-math-keypad"] button[data-key="/"]')).toBeTruthy();

    // Type -12/ via physical keyboard; Enter on unfinished "-12/" must NOT submit
    for (const key of ["-", "1", "2", "/"]) {
      act(() => {
        window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
      });
    }
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    expect(onSubmit).not.toHaveBeenCalled();

    // Complete denominator and submit via Enter
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "5", bubbles: true }));
    });
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ sceneResponse: expect.objectContaining({ value: "-12/5" }) }),
      expect.anything(),
    );
  });

  it("M7: omits unsupported fraction, decimal, negative, and bracket keys on count StageScenes", () => {
    mountWorking(sampleScene({ sceneId: "nova-count-m7", answer: { kind: "count", target: 5 } }));
    expect(container.querySelector('[data-testid="stage-math-keypad"] button[data-key="/"]')).toBeNull();
    expect(container.querySelector('[data-testid="stage-math-keypad"] button[data-key="fraction"]')).toBeNull();
    expect(container.querySelector('[data-testid="stage-math-keypad"] button[data-key="."]')).toBeNull();
    expect(container.querySelector('[data-testid="stage-math-keypad"] button[data-key="("]')).toBeNull();
    expect(container.querySelector('[data-testid="stage-math-keypad"] button[data-key="1"]')).toBeTruthy();
  });

  it("omits fraction keys and ignores physical / on range StageScenes when numericGrammar.fraction is not enabled", () => {
    const plainRange = sampleScene({
      sceneId: "nova-plain-range-no-frac",
      answer: { kind: "range", target: 90, tolerance: 2 },
    });
    mountWorking(plainRange);
    expect(container.querySelector('[data-testid="stage-math-keypad"] button[data-key="/"]')).toBeNull();
    expect(container.querySelector('[data-testid="stage-math-keypad"] button[data-key="fraction"]')).toBeNull();
    expect(container.querySelector('[data-testid="stage-math-keypad"] button[data-key="."]')).toBeTruthy();
    expect(container.querySelector('[data-testid="stage-math-keypad"] button[data-key="−"]')).toBeTruthy();

    for (const key of ["3", "/", "4"]) {
      act(() => {
        window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
      });
    }
    const entryEl = container.querySelector("[aria-live='polite']");
    expect(entryEl?.textContent).not.toContain("/");
  });

  it("E2: calls preventDefault on accepted physical math keys including / while ignoring unrelated keys", () => {
    const fracRange = sampleScene({
      sceneId: "nova-range-e2-prevent-default",
      answer: {
        kind: "range",
        target: 0.75,
        tolerance: 0.001,
        numericGrammar: { version: "numeric/v1", decimal: ".", fraction: true },
      },
    });
    mountWorking(fracRange);

    const dispatchKey = (key: string) => {
      const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
      act(() => {
        window.dispatchEvent(event);
      });
      return event.defaultPrevented;
    };

    expect(dispatchKey("3")).toBe(true);
    expect(dispatchKey("/")).toBe(true);
    expect(dispatchKey("4")).toBe(true);
    expect(dispatchKey("Backspace")).toBe(true);
    expect(dispatchKey("a")).toBe(false);
  });

  it("E2 follow-up: skips physical keyboard handler when focus is on a button or link so Enter presses that control instead of submitting", () => {
    const onSubmit = vi.fn(async (): Promise<SceneSubmitResult> => null);
    const fracRange = sampleScene({
      sceneId: "nova-range-e2-focus-control",
      answer: {
        kind: "range",
        target: 3,
        tolerance: 0.001,
        numericGrammar: { version: "numeric/v1", decimal: ".", fraction: true },
      },
    });
    mountWorking(fracRange, { onSubmit });

    // Type an answer first so check would otherwise be eligible on Enter
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "3", bubbles: true, cancelable: true }));
    });

    // Focus an interactive button (e.g. a help/break/coach button) and press Enter
    const externalButton = document.createElement("button");
    externalButton.type = "button";
    externalButton.textContent = "Help";
    container.appendChild(externalButton);
    externalButton.focus();

    const buttonEnter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    act(() => {
      externalButton.dispatchEvent(buttonEnter);
    });
    expect(buttonEnter.defaultPrevented).toBe(false);
    expect(onSubmit).not.toHaveBeenCalled();

    // Focus an anchor link and press Enter
    const externalLink = document.createElement("a");
    externalLink.href = "#break";
    externalLink.textContent = "Take a break";
    container.appendChild(externalLink);
    externalLink.focus();

    const linkEnter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    act(() => {
      externalLink.dispatchEvent(linkEnter);
    });
    expect(linkEnter.defaultPrevented).toBe(false);
    expect(onSubmit).not.toHaveBeenCalled();

    // Even when focus is on a keypad button itself, Enter must activate that button, not call runCheck
    const padButton = container.querySelector<HTMLButtonElement>('[data-testid="stage-math-keypad"] button[data-key="1"]')!;
    padButton.focus();
    const padEnter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    act(() => {
      padButton.dispatchEvent(padEnter);
    });
    expect(padEnter.defaultPrevented).toBe(false);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
