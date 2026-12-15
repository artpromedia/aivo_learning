// @vitest-environment jsdom
/**
 * StageScene choice-answer rendering — choice answers surface as option
 * chips in the answer dock, and the REDUCED CHOICES RULE (design §5): with
 * the render profile's `reducedChoices` flag on AND the scene serving
 * `answer.reduced`, only that option-index subset renders — the contract
 * guarantees the correct option stays in it, so scoring never changes.
 * Picking a chip fills the entry; Check submits the RAW snapshot and the
 * SERVER's verdict is what renders (C03): the Stage receives a
 * `ClientSceneSpec` with no `answer.correct`, so it cannot judge locally.
 *
 * Env note: apps/web's vitest runs in `node` by default; the pragma above
 * opts this file into jsdom so the DOM assertions are real.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { evaluateSceneAnswer, type SceneResponse } from "@aivo/content-pack/scene-answer";
import { projectSceneForClient, type ClientSceneSpec } from "@aivo/content-pack/scene-client";
import { type SceneSpec } from "@aivo/content-pack/scene-spec";
import type { Step, TutorShellIdentity } from "@aivo/lesson-shell";
import { answerNotSent } from "@/lib/lesson-shell/answerOutcome";
import { StageScene, type SceneSubmitResult } from "./StageScene";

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

/**
 * A fake SERVER: grades the raw snapshot against the STORED scene (which
 * the Stage never sees) and answers with the ladder verdict, like the real
 * answer route. `null` simulates no verdict landing (offline).
 */
function fakeServer(stored: SceneSpec) {
  let attempts = 0;
  return vi.fn(async ({ sceneResponse }: { sceneResponse: SceneResponse }): Promise<SceneSubmitResult> => {
    const verdict = evaluateSceneAnswer(stored, sceneResponse);
    // A right answer's `feedback` is the stored scene's win (fix-3: the wire
    // scene no longer carries it); wrong #1 reveals the stored nudge.
    if (verdict !== "incorrect") return { result: verdict, reveal: null, feedback: stored.win ?? "yes", revealHint: null, revealAnotherWay: null };
    attempts += 1;
    return attempts >= 2
      ? { result: "support", reveal: { sceneResponse: { value: (stored.answer as { correct: number }).correct } }, feedback: "together", revealHint: null, revealAnotherWay: stored.another ?? null }
      : { result: "incorrect", reveal: null, feedback: "try again", revealHint: stored.nudge ?? null, revealAnotherWay: null };
  });
}

/** Renders the WIRE scene (projected, keyless) and walks it loading → instruction → working. */
function renderWorking(stored: SceneSpec, opts: { reducedChoices?: boolean; learnerAgeBand?: "prek2" | "g35" | "g68" | "g912" | null; onSubmit?: ReturnType<typeof vi.fn>; onStuck?: ReturnType<typeof vi.fn> } = {}) {
  // The wire scene is projected per learner: the `reduced` subset travels
  // only under the reducedChoices render flag (C03), so the test projects
  // exactly as the server would for this learner.
  const scene: ClientSceneSpec = projectSceneForClient(stored, { reducedChoices: Boolean(opts.reducedChoices) });
  expect("correct" in scene.answer).toBe(false);
  expect("win" in scene || "nudge" in scene || "another" in scene).toBe(false);
  if (!opts.reducedChoices) expect("reduced" in scene.answer).toBe(false);
  act(() =>
    root.render(
      <StageScene
        step={step}
        scene={scene}
        learnerAgeBand={opts.learnerAgeBand}
        tutor={tutor}
        awaitingNext={false}
        sound={{ cue: () => {}, count: () => {} }}
        onSubmit={opts.onSubmit ?? vi.fn()}
        onStuck={opts.onStuck}
        reducedChoices={opts.reducedChoices}
      />,
    ),
  );
  act(() => void vi.advanceTimersByTime(1100)); // load beat → instruction
  const letsGo = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find((b) =>
    b.textContent?.includes("letsGo"),
  )!;
  act(() => letsGo.click()); // instruction → working
  return scene;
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
  it("uses the learner register without changing the k5 scene content", () => {
    const stored = choiceScene();
    const scene = renderWorking(stored, { learnerAgeBand: "g912" });
    const stage = container.querySelector<HTMLElement>("[data-register]");
    const coachStrip = container.querySelector<HTMLElement>("[data-stage-coach]");
    const coachImg = coachStrip?.querySelector<HTMLImageElement>('img[src="/assets/cloud-coach/teen.svg"]');

    expect(stage?.dataset.register).toBe("g912");
    expect(stage?.dataset.contentBand).toBe("k5");
    expect(container.querySelector('img[src="/assets/cloud-coach.png"]')).toBeNull();
    expect(coachImg).toBeTruthy();
    expect(coachImg?.getAttribute("width")).toBe("58");
    expect(coachStrip?.className).not.toContain("animate-floaty");
    expect(coachImg?.className).not.toContain("animate-floaty");
    expect(scene.band).toBe(stored.band);
    expect(scene.prompt).toBe(stored.prompt);
    expect(scene.sources).toEqual(stored.sources);
    expect(scene.answer).toMatchObject({ kind: "choice", options: [4, 5, 6] });
    expect(choiceChips().map((button) => button.textContent)).toEqual(["4", "5", "6"]);
    expect(container.textContent).toContain(stored.prompt);
  });

  it("uses the content band when the learner age is unknown", () => {
    renderWorking(choiceScene({ band: "9-12" }), { learnerAgeBand: null });
    const stage = container.querySelector<HTMLElement>("[data-register]");
    expect(stage?.dataset.register).toBe("g912");
    expect(stage?.dataset.contentBand).toBe("9-12");
  });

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

  it("picking a chip fills the entry; Check submits the raw snapshot and celebrates ONLY on the server's verdict", async () => {
    const onSubmit = fakeServer(choiceScene());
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
    // Awaiting the server: no celebration yet, the dock is locked.
    expect(container.querySelector('[data-testid="stage-awaiting"]')?.textContent).toContain("checking");
    expect(container.textContent).not.toContain(choiceScene().win!);
    await act(async () => {
      await Promise.resolve();
    });
    // The server said correct → the win copy renders.
    expect(container.querySelector('[data-testid="stage-awaiting"]')).toBeNull();
    expect(container.textContent).toContain(choiceScene().win!);
  });

  it("clears keypad pending when a contract-shaped numeric interpretation verdict lands", async () => {
    const numeric = choiceScene({ answer: { kind: "count", target: 5 } });
    const onSubmit = vi.fn(async (): Promise<SceneSubmitResult> => ({
      result: "incorrect",
      reveal: null,
      feedback: "Incorrect answer",
      revealHint: "Let's revisit this",
      revealAnotherWay: null,
      responseInterpretation: {
        version: "numeric-interpretation/v1",
        raw: "4/0",
        grammar: { version: "numeric/v1", decimal: "." },
        status: "invalid",
        reason: "zero_denominator",
        value: null,
        unit: null,
      },
    }));
    renderWorking(numeric, { onSubmit });

    act(() => container.querySelector<HTMLButtonElement>('button[aria-label="4"]')!.click());
    const check = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find(
      (button) => button.textContent === "check",
    )!;
    act(() => check.click());

    expect(onSubmit).toHaveBeenCalledWith(
      { sceneResponse: { value: 4, placements: [-1, -1] } },
      { hintsUsed: 0 },
    );
    expect(container.querySelector('[data-testid="stage-awaiting"]')?.textContent).toContain("checking");
    await act(async () => {
      await Promise.resolve();
    });

    expect(container.querySelector('[data-testid="stage-awaiting"]')).toBeNull();
    expect(container.textContent).toContain("responseInterpretation.invalid");
    expect(container.textContent).not.toContain("Incorrect answer");
    expect(container.textContent).not.toContain("Let's revisit this");
    expect(container.querySelector('span[role="status"]')?.textContent).toBe("4");
  });

  it("a wrong pick is SUBMITTED (the Stage cannot judge it); the server's incorrect keeps the work on the board and reopens the retry", async () => {
    const onSubmit = fakeServer(choiceScene());
    renderWorking(choiceScene(), { onSubmit });

    act(() => chipByText("4").click());
    const check = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find(
      (b) => b.textContent === "check",
    )!;
    act(() => check.click());
    // Every check goes up: the raw wrong value, never a local verdict.
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({ sceneResponse: { value: 4, placements: [-1, -1] } }, { hintsUsed: 0 });
    await act(async () => {
      await Promise.resolve();
    });
    // Server: incorrect → the nudge, the picked entry survives (GROUNDRULES),
    // no celebration, and the learner can re-pick and check again.
    expect(container.textContent).not.toContain(choiceScene().win!);
    expect(container.querySelector('span[role="status"]')?.textContent).toBe("4");
    expect(choiceChips()).toHaveLength(3);

    act(() => chipByText("5").click());
    const check2 = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find(
      (b) => b.textContent === "check",
    )!;
    act(() => check2.click());
    expect(onSubmit).toHaveBeenCalledTimes(2);
    await act(async () => {
      await Promise.resolve();
    });
    expect(container.textContent).toContain(choiceScene().win!);
  });

  it("solve-together renders the SERVER's revealed value, not a local one", async () => {
    const onSubmit = fakeServer(choiceScene());
    renderWorking(choiceScene(), { onSubmit });
    const check = () =>
      Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find((b) => b.textContent === "check")!;
    act(() => chipByText("4").click());
    act(() => check().click());
    await act(async () => {
      await Promise.resolve();
    });
    act(() => chipByText("6").click());
    act(() => check().click());
    await act(async () => {
      await Promise.resolve();
    });
    // Wrong #2 → support: the celebration shows the value the server revealed (5), not the learner's 6.
    expect(container.textContent).toContain("revealedAnswer");
    const big = container.querySelector(".text-\\[110px\\]");
    expect(big?.textContent).toBe("5");
  });

  it("a submission the host refused (not sent) goes back to working: no awaiting overlay, no offline copy", async () => {
    const onSubmit = vi.fn(async () => answerNotSent("busy"));
    renderWorking(choiceScene(), { onSubmit });
    act(() => chipByText("5").click());
    const check = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find(
      (b) => b.textContent === "check",
    )!;
    act(() => check.click());
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-testid="stage-awaiting"]')).toBeNull();
    expect(container.textContent).not.toContain("unverified");
    expect(container.textContent).not.toContain(choiceScene().win!);
    // The board is back in `working`: the same check can be sent again.
    const checkAgain = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find(
      (b) => b.textContent === "check",
    )!;
    expect(checkAgain.disabled).toBe(false);
    act(() => checkAgain.click());
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });

  it("the help ladder asks the SERVER first: rung 0 speaks the served nudge (the wire scene has none); offline it speaks the theme's generic nudge", async () => {
    const stored = choiceScene({ nudge: "Server nudge: count the astronauts one by one." });
    const onStuck = vi.fn(async () => ({ kind: "hint", text: stored.nudge! }));
    renderWorking(stored, { onStuck });
    expect(container.textContent).not.toContain(stored.nudge!);
    const rung0 = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find((b) => b.textContent?.includes("ladderNudge"))!;
    act(() => rung0.click());
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(onStuck).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain(stored.nudge!);

    // Offline: nothing served → the theme pack's generic nudge, never the authored line.
    act(() => root.unmount());
    root = createRoot(container);
    const offline = vi.fn(async () => null);
    renderWorking(stored, { onStuck: offline });
    const rung0b = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find((b) => b.textContent?.includes("ladderNudge"))!;
    act(() => rung0b.click());
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(offline).toHaveBeenCalledTimes(1);
    expect(container.textContent).not.toContain(stored.nudge!);
  });

  it("no verdict (offline) → awaiting verification: no celebration, the same snapshot can be resent", async () => {
    const onSubmit = vi.fn(async () => null);
    renderWorking(choiceScene(), { onSubmit });
    act(() => chipByText("5").click());
    const check = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find(
      (b) => b.textContent === "check",
    )!;
    act(() => check.click());
    await act(async () => {
      await Promise.resolve();
    });
    const awaiting = container.querySelector('[data-testid="stage-awaiting"]');
    expect(awaiting?.textContent).toContain("unverified");
    expect(container.textContent).not.toContain(choiceScene().win!);
    // Retry resends the SAME snapshot.
    const retry = Array.from(awaiting!.querySelectorAll<HTMLButtonElement>("button")).find((b) => b.textContent === "retrySend")!;
    act(() => retry.click());
    expect(onSubmit).toHaveBeenCalledTimes(2);
    expect(onSubmit).toHaveBeenLastCalledWith({ sceneResponse: { value: 5, placements: [-1, -1] } }, { hintsUsed: 0 });
  });
});
