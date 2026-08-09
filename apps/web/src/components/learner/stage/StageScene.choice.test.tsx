// @vitest-environment jsdom
/**
 * StageScene choice-answer rendering — choice answers surface as option
 * chips in the answer dock, and the REDUCED CHOICES RULE (design §5): with
 * the render profile's `reducedChoices` flag on AND the scene serving
 * `answer.reduced`, only that option-index subset renders — the contract
 * guarantees the correct option stays in it, so scoring never changes.
 * Picking a chip fills the entry; Check still decides correctness through
 * the deterministic engine (`checkAnswer` → `evaluateSceneAnswer`).
 *
 * Env note: apps/web's vitest runs in `node` by default; the pragma above
 * opts this file into jsdom so the DOM assertions are real.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { SceneSpec } from "@aivo/content-pack";
import type { Step, TutorShellIdentity } from "@aivo/lesson-shell";
import { StageScene } from "./StageScene";

// StageScene's own strings are chrome (labels, aria); echoing keys keeps
// the tests focused on choice behaviour, not catalogs.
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

const QUESTION = "How many altogether?";

function choiceScene(overrides: Partial<SceneSpec> = {}): SceneSpec {
  const base: SceneSpec = {
    sceneId: "nova-add-within-5",
    tutor: "nova",
    band: "k5",
    theme: "nova-world",
    skill: "Counting & cardinality · K",
    primitive: "manipulate",
    variant: "ring",
    prompt: "3 astronauts are on the Moon. 2 more just landed. How many astronauts altogether?",
    greet: "Tap an astronaut, then tap a cargo slot. Load them all!",
    win: "5 astronauts — counted like a captain!",
    sources: [
      { label: "🧑‍🚀", category: "a" },
      { label: "🧑‍🚀", category: "a" },
    ],
    zones: [{ accepts: "*" }, { accepts: "*" }],
    answer: { kind: "choice", options: [4, 5, 6], correct: 5, question: QUESTION, reduced: [1, 2] },
    scaffolds: [],
  };
  return { ...base, ...overrides };
}

const step: Step = {
  id: "step-practice",
  stage: "practice",
  kind: "manipulate",
  prompt: "Practice",
  hints: [],
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  // jsdom has neither; StageScene consults both on render/mount.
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
});

/** Renders the scene and walks it loading → instruction → working. */
function renderWorking(scene: SceneSpec, opts: { reducedChoices?: boolean; onSubmit?: ReturnType<typeof vi.fn> } = {}) {
  act(() =>
    root.render(
      <StageScene
        step={step}
        scene={scene}
        tutor={tutor}
        awaitingNext={false}
        sound={{ cue: () => {}, count: () => {} }}
        onSubmit={opts.onSubmit ?? vi.fn()}
        reducedChoices={opts.reducedChoices}
      />,
    ),
  );
  act(() => void vi.advanceTimersByTime(1100)); // load beat → instruction
  const letsGo = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find((b) =>
    b.textContent?.includes("letsGo"),
  )!;
  act(() => letsGo.click()); // instruction → working
}

function choiceChips(): HTMLButtonElement[] {
  return Array.from(
    container.querySelectorAll<HTMLButtonElement>(`[role="group"][aria-label="${QUESTION}"] button`),
  );
}

function chipByText(text: string): HTMLButtonElement {
  const chip = choiceChips().find((b) => b.textContent === text);
  if (!chip) throw new Error(`no choice chip "${text}"`);
  return chip;
}

describe("StageScene choice answers", () => {
  it("renders every option as a chip (with the scene question) when reducedChoices is off", () => {
    renderWorking(choiceScene());
    expect(choiceChips().map((b) => b.textContent)).toEqual(["4", "5", "6"]);
    expect(container.textContent).toContain(QUESTION);
  });

  it("renders ONLY the answer.reduced subset when the reducedChoices flag is on — correct option included", () => {
    renderWorking(choiceScene(), { reducedChoices: true });
    // reduced: [1, 2] → options 5 and 6; the correct option (5) stays.
    expect(choiceChips().map((b) => b.textContent)).toEqual(["5", "6"]);
  });

  it("keeps all options under the flag when the scene serves no answer.reduced", () => {
    renderWorking(
      choiceScene({ answer: { kind: "choice", options: [4, 5, 6], correct: 5, question: QUESTION } }),
      { reducedChoices: true },
    );
    expect(choiceChips().map((b) => b.textContent)).toEqual(["4", "5", "6"]);
  });

  it("picking a chip fills the entry; Check runs the deterministic engine and submits the value", () => {
    const onSubmit = vi.fn();
    renderWorking(choiceScene(), { reducedChoices: true, onSubmit });

    act(() => chipByText("5").click());
    expect(chipByText("5").getAttribute("aria-pressed")).toBe("true");
    expect(container.querySelector('span[role="status"]')?.textContent).toBe("5");

    const check = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find(
      (b) => b.textContent === "check",
    )!;
    act(() => check.click());

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith(
      { sceneResponse: { value: 5, placements: [-1, -1] } },
      { hintsUsed: 0 },
    );
  });

  it("a wrong pick keeps the work on the board — chips stay, no submit, retry allowed", () => {
    const onSubmit = vi.fn();
    renderWorking(choiceScene(), { onSubmit });

    act(() => chipByText("4").click());
    const check = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find(
      (b) => b.textContent === "check",
    )!;
    act(() => check.click());
    expect(onSubmit).not.toHaveBeenCalled();
    // The picked entry survives the wrong answer (GROUNDRULES) and the
    // learner can re-pick — chips are still there.
    expect(container.querySelector('span[role="status"]')?.textContent).toBe("4");
    expect(choiceChips()).toHaveLength(3);

    act(() => chipByText("5").click());
    act(() => check.click());
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});
