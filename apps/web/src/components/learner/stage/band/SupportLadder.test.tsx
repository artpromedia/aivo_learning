// @vitest-environment jsdom
/**
 * The band support ladder, exercised through the real host
 * (`BandActivity`) on the real 6–12 band scenes:
 *
 *   miss #1 → the scene's `nudge` auto-arrives as a hint, retry stays open
 *   miss #2 → "Let's do it together, {another}", together tone, activity
 *             completes so the learner moves on
 *   I'm stuck → hint → another → encouragement, each tap a
 *             `stage_help_request` on the learner-event stream
 *
 * Copy assertions run against the real `messages/en.json`, so a chrome
 * string that goes missing fails here rather than shipping "{another}".
 *
 * Env note: apps/web's vitest runs in `node` by default; the pragma above
 * opts this file into jsdom so the DOM assertions are real.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { BAND_SCENES, evaluateSceneAnswer, projectSceneForClient, sceneKeyPaths, type SceneResponse, type SceneSpec } from "@aivo/content-pack";
import type { TutorShellIdentity } from "@aivo/lesson-shell";
import { BandActivity, type BandSubmitResult } from "./index";

// The real English catalog with a minimal {var} interpolator, the point
// of these tests is that the learner sees finished sentences.
vi.mock("next-intl", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const messages = JSON.parse(fs.readFileSync(path.join(process.cwd(), "messages", "en.json"), "utf8"));
  return {
    useTranslations: (namespace: string) => (key: string, values?: Record<string, string | number>) => {
      let node: unknown = messages;
      for (const segment of `${namespace}.${key}`.split(".")) {
        node = node && typeof node === "object" ? (node as Record<string, unknown>)[segment] : undefined;
      }
      if (typeof node !== "string") return key;
      return node.replace(/\{(\w+)\}/g, (_match, name: string) => String(values?.[name] ?? `{${name}}`));
    },
  };
});

const tutor: TutorShellIdentity = {
  slug: "nova",
  name: "Nova",
  emoji: "🚀",
  subject: "Math",
  color: "#7C3AED",
  tint: "#F5F3FF",
  border: "#DDD6FE",
  promise: "We figure it out together",
  shell: "default",
};

function bandScene(sceneId: string): SceneSpec {
  const scene = BAND_SCENES.find((s) => s.sceneId === sceneId);
  if (!scene) throw new Error(`no band scene "${sceneId}"`);
  return scene;
}

function stageSound() {
  return { cue: vi.fn(), count: vi.fn(), note: vi.fn() };
}

/**
 * A fake SERVER (C03): grades the raw response against the STORED scene —
 * which the interface never sees, it renders `projectSceneForClient(scene)`
 * with no expected values / tolerance / missing corner — and answers with
 * the real ladder: wrong #1 → incorrect (retry), wrong #2 → support.
 */
function fakeServer(stored: SceneSpec) {
  let misses = 0;
  return vi.fn(async ({ sceneResponse }: { sceneResponse: SceneResponse }): Promise<BandSubmitResult> => {
    const verdict = evaluateSceneAnswer(stored, sceneResponse);
    if (verdict !== "incorrect") return { result: verdict, reveal: null, feedback: stored.win ?? "yes" };
    misses += 1;
    return misses >= 2 ? { result: "support", reveal: null, feedback: "together" } : { result: "incorrect", reveal: null, feedback: "again" };
  });
}

/** Let the awaited server verdict land and React re-render. */
const flush = () =>
  act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });

let container: HTMLDivElement;
let root: Root;

// React 18 wants this flag before it trusts act(); without it every render
// logs "not configured to support act(...)" and buries the real output.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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
});

function render(el: React.ReactElement) {
  act(() => root.render(el));
}

function buttonByText(text: string): HTMLButtonElement {
  const btn = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find((b) =>
    b.textContent?.includes(text),
  );
  if (!btn) throw new Error(`no button containing "${text}"`);
  return btn;
}

function buttonByLabel(label: string): HTMLButtonElement {
  const btn = container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  if (!btn) throw new Error(`no button labelled "${label}"`);
  return btn;
}

const text = () => container.textContent ?? "";

describe("FractionLine, miss #1 reveals the hint, miss #2 solves it together", () => {
  // 3/8 on an eighths line: nudge, another and win all authored.
  const scene = bandScene("band-fracline-eighths");

  function mountFracline(onSubmit = fakeServer(scene), onLearnerEvent = vi.fn()) {
    render(
      <BandActivity
        scene={projectSceneForClient(scene)}
        tutor={tutor}
        awaitingNext={false}
        sound={stageSound()}
        onSubmit={onSubmit}
        onLearnerEvent={onLearnerEvent}
      />,
    );
    return { onSubmit, onLearnerEvent };
  }

  it("auto-reveals the scene's nudge on the first wrong check and keeps the retry open", async () => {
    const { onSubmit } = mountFracline();

    act(() => buttonByLabel("Tick 5 of 8").click());
    await flush();
    act(() => buttonByText("Check").click());
    await flush();

    // The submit contract is unchanged: { sceneResponse } + hints spent.
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({ sceneResponse: { value: 5 } }, { hintsUsed: 0 });

    // The hint arrives without being asked for, and nothing is scolded.
    expect(text()).toContain(scene.nudge!);
    expect(text()).not.toContain("Let's do it together");
    // Retry stays open, the learner can pick again and check again.
    expect(buttonByText("Check").disabled).toBe(false);
    expect(buttonByLabel("Tick 3 of 8").disabled).toBe(false);
  });

  it("opens solve-together on the second wrong check, with the scene's another way", async () => {
    const { onSubmit } = mountFracline();

    act(() => buttonByLabel("Tick 5 of 8").click());
    await flush();
    act(() => buttonByText("Check").click());
    await flush();
    act(() => buttonByLabel("Tick 6 of 8").click());
    await flush();
    act(() => buttonByText("Check").click());
    await flush();

    expect(onSubmit).toHaveBeenCalledTimes(2);
    // Miss #1 auto-revealed the nudge, so the support submit carries it.
    expect(onSubmit).toHaveBeenLastCalledWith({ sceneResponse: { value: 6 } }, { hintsUsed: 1 });

    expect(text()).toContain(`Let's do it together, ${scene.another!}`);
    expect(text()).toContain("Together we got it");
    // The activity completed: the ladder hands off to the shell's Next.
    expect(buttonByText("Check").disabled).toBe(true);
    expect(buttonByText("I'm stuck").disabled).toBe(true);
  });

  it("lands the win outright when the first check is right", async () => {
    const { onSubmit } = mountFracline();

    act(() => buttonByLabel("Tick 3 of 8").click());
    await flush();
    act(() => buttonByText("Check").click());
    await flush();

    expect(onSubmit).toHaveBeenCalledWith({ sceneResponse: { value: 3 } }, { hintsUsed: 0 });
    expect(text()).toContain(scene.win!);
    expect(text()).not.toContain("Let's do it together");
    expect(text()).not.toContain(scene.nudge!);
  });

  it("walks hint → another → encouragement on I'm stuck, emitting stage_help_request", async () => {
    const { onLearnerEvent } = mountFracline();

    act(() => buttonByText("I'm stuck").click());
    await flush();
    expect(text()).toContain(scene.nudge!);
    expect(onLearnerEvent).toHaveBeenLastCalledWith("stage_help_request", { sceneId: scene.sceneId, rung: 0 });

    act(() => buttonByText("I'm stuck").click());
    await flush();
    expect(text()).toContain(scene.another!);
    expect(onLearnerEvent).toHaveBeenLastCalledWith("stage_help_request", { sceneId: scene.sceneId, rung: 1 });

    act(() => buttonByText("I'm stuck").click());
    await flush();
    expect(text()).toContain("Guessing is learning");
    expect(onLearnerEvent).toHaveBeenLastCalledWith("stage_help_request", { sceneId: scene.sceneId, rung: 2 });
  });

  it("no verdict (offline) → awaiting verification: not a miss, not a win, retry offered", async () => {
    const onSubmit = vi.fn(async () => null);
    mountFracline(onSubmit);
    act(() => buttonByLabel("Tick 3 of 8").click());
    act(() => buttonByText("Check").click());
    await flush();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(text()).toContain("Saved on this device");
    expect(text()).not.toContain(scene.win!);
    expect(text()).not.toContain(scene.nudge!);
    act(() => buttonByText("Send it again").click());
    expect(onSubmit).toHaveBeenCalledTimes(2);
    expect(onSubmit).toHaveBeenLastCalledWith({ sceneResponse: { value: 3 } }, { hintsUsed: 0 });
  });

  it("does not re-offer the hint the learner already has after a miss", async () => {
    const { onLearnerEvent } = mountFracline();

    act(() => buttonByLabel("Tick 5 of 8").click());
    await flush();
    act(() => buttonByText("Check").click());
    await flush();
    // The miss spent rung 0, so the next tap goes on to the another way.
    act(() => buttonByText("I'm stuck").click());
    await flush();

    expect(onLearnerEvent).toHaveBeenLastCalledWith("stage_help_request", { sceneId: scene.sceneId, rung: 1 });
    expect(text()).toContain(scene.another!);
  });
});

describe("EvidenceHighlighter, the same ladder on a reading interface", () => {
  // "Which sentence is DIRECT evidence?", correct option index 1.
  const scene = bandScene("band-evidence-octopus");
  const sentences = scene.bandActivity?.kind === "evidence" ? scene.bandActivity.sentences : [];

  function mountEvidence(onSubmit = fakeServer(scene)) {
    render(
      <BandActivity
        scene={projectSceneForClient(scene)}
        tutor={tutor}
        awaitingNext={false}
        sound={stageSound()}
        onSubmit={onSubmit}
        onLearnerEvent={vi.fn()}
      />,
    );
    return onSubmit;
  }

  it("auto-reveals the nudge on the first wrong sentence, retry open", async () => {
    const onSubmit = mountEvidence();

    act(() => buttonByText(sentences[0]).click());
    await flush();
    act(() => buttonByText("This is my evidence").click());
    await flush();

    expect(onSubmit).toHaveBeenCalledWith({ sceneResponse: { value: 0 } }, { hintsUsed: 0 });
    expect(text()).toContain(scene.nudge!);
    expect(text()).not.toContain("Let's do it together");
    expect(buttonByText(sentences[1]).disabled).toBe(false);
  });

  it("opens solve-together on the second wrong sentence and completes", async () => {
    const onSubmit = mountEvidence();

    act(() => buttonByText(sentences[0]).click());
    await flush();
    act(() => buttonByText("This is my evidence").click());
    await flush();
    act(() => buttonByText(sentences[2]).click());
    await flush();
    act(() => buttonByText("This is my evidence").click());
    await flush();

    expect(onSubmit).toHaveBeenCalledTimes(2);
    expect(onSubmit).toHaveBeenLastCalledWith({ sceneResponse: { value: 2 } }, { hintsUsed: 1 });
    expect(text()).toContain(`Let's do it together, ${scene.another!}`);
    expect(text()).toContain("Together we got it");
    expect(buttonByText("This is my evidence").disabled).toBe(true);
  });
});

describe("CoordinatePlane, a mis-tapped corner counts, but never completes the activity", () => {
  // Rectangle (1,1) (5,1) (1,4): missing corner (5,4), area 12.
  const scene = bandScene("band-coordplot-area");

  function gridPoint(x: number, y: number): Element {
    const point = container.querySelector(`[role="button"][aria-label="Point (${x}, ${y})"]`);
    if (!point) throw new Error(`no grid point (${x}, ${y})`);
    return point;
  }
  const clickEl = (el: Element) =>
    act(() => {
      el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

  it("reveals the nudge on a wrong intersection, then solves the area together", async () => {
    const onSubmit = fakeServer(scene);
    const wire = projectSceneForClient(scene);
    // The interface never learns the missing corner from the wire.
    expect(sceneKeyPaths({ scene: wire })).toEqual([]);
    expect("missing" in (wire.bandActivity ?? {})).toBe(false);
    render(
      <BandActivity
        scene={wire}
        tutor={tutor}
        awaitingNext={false}
        sound={stageSound()}
        onSubmit={onSubmit}
        onLearnerEvent={vi.fn()}
      />,
    );

    // Half an answer: the miss counts and the hint arrives, but nothing is
    // submitted, completion only ever goes through a judged response. The
    // corner feedback is derived from the three GIVEN corners (stimulus).
    clickEl(gridPoint(3, 3));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(text()).toContain(scene.nudge!);

    clickEl(gridPoint(5, 4));
    const input = container.querySelector<HTMLInputElement>("#coord-area")!;
    const setValue = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
    act(() => {
      setValue.call(input, "10");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => {
      container.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });

    await flush();
    // The SERVER's ladder decides: its first miss is wrong #1 (retry stays
    // open), whatever the local corner tap counted.
    expect(onSubmit).toHaveBeenCalledWith({ sceneResponse: { values: { x: 5, y: 4, area: 10 } } }, { hintsUsed: 1 });
    expect(text()).not.toContain("Let's do it together");
    act(() => {
      setValue.call(input, "11");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => {
      container.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    await flush();
    // Wrong #2 on the server → solve-together.
    expect(onSubmit).toHaveBeenLastCalledWith({ sceneResponse: { values: { x: 5, y: 4, area: 11 } } }, { hintsUsed: 1 });
    expect(text()).toContain(`Let's do it together, ${scene.another!}`);
  });
});

describe("FunctionGrapher, the ladder on the 9–12 studio interface", () => {
  // y = 2x through (1,2) and (3,6): expected { m: 2, b: 0 }; starts at m=1,b=0.
  const scene = bandScene("band-funcgraph-origin");

  function mountGrapher(onSubmit = fakeServer(scene)) {
    render(
      <BandActivity
        scene={projectSceneForClient(scene)}
        tutor={tutor}
        awaitingNext={false}
        sound={stageSound()}
        onSubmit={onSubmit}
        onLearnerEvent={vi.fn()}
      />,
    );
    return onSubmit;
  }

  it("reveals the nudge on the first wrong line, then solves it together on the second", async () => {
    const onSubmit = mountGrapher();

    act(() => buttonByText("Check").click());
    await flush();
    expect(onSubmit).toHaveBeenLastCalledWith({ sceneResponse: { values: { m: 1, b: 0 } } }, { hintsUsed: 0 });
    expect(text()).toContain(scene.nudge!);
    expect(buttonByText("Check").disabled).toBe(false);

    act(() => buttonByLabel("Increase intercept").click());
    await flush();
    act(() => buttonByText("Check").click());
    await flush();

    expect(onSubmit).toHaveBeenLastCalledWith({ sceneResponse: { values: { m: 1, b: 1 } } }, { hintsUsed: 1 });
    expect(text()).toContain(`Let's do it together, ${scene.another!}`);
    expect(buttonByText("Check").disabled).toBe(true);
  });

  it("celebrates the scene's win when the line lands first time", async () => {
    const onSubmit = mountGrapher();

    act(() => buttonByLabel("Increase slope").click());
    await flush();
    act(() => buttonByText("Check").click());
    await flush();

    expect(onSubmit).toHaveBeenCalledWith({ sceneResponse: { values: { m: 2, b: 0 } } }, { hintsUsed: 0 });
    expect(text()).toContain(scene.win!);
  });
});
