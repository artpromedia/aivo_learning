// @vitest-environment jsdom
/**
 * WS5 — AAC switch-scanning wired into the REAL lesson DOM.
 *
 * These tests render the production `ChoiceGrid` (the same component the
 * learner lesson shell mounts) inside `AACTargetProvider`/`AACScanRoot`
 * from @aivo/aac-bridge — the exact composition `LessonShellClient` sets
 * up when the learner's canonical accessibility profile has
 * `aacEnabled: true` with a switch input method. They lock the four
 * behaviours a switch user depends on:
 *
 *   1. inert-by-default — no provider mounted ⇒ grid is a plain tap grid
 *   2. auto-scan walks choices in DOM order and moves REAL focus (so
 *      screen readers announce each choice as the scan lands on it)
 *   3. switch press (Space via AACScanRoot) activates the highlighted
 *      choice through the SAME onPick path a tap uses — including
 *      original-index submission under reducedChoices
 *   4. disabled choices leave the scan cycle (never burn scan passes on
 *      a control that would no-op) — e.g. while the shell awaits "Next"
 *
 * Env note: apps/web's vitest runs in `node` by default; the pragma above
 * opts this file into jsdom so the DOM/focus assertions are real.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { AACScanRoot, AACTargetProvider, useAACTarget } from "@aivo/aac-bridge";
import type { Step, TutorShellIdentity } from "@aivo/lesson-shell";
import { ChoiceGrid } from "./ChoiceGrid";

// ChoiceGrid only uses t("a11y.choiceCorrect") / t("a11y.choiceTryAgain");
// echoing keys keeps the test focused on AAC behaviour, not catalogs.
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

const tutor: TutorShellIdentity = {
  slug: "homework",
  name: "Astra",
  emoji: "🚀",
  subject: "Math",
  color: "#7C5CFC",
  tint: "#F3EFFF",
  border: "#E3D9FF",
  promise: "We solve together",
  shell: "default",
};

function mcqStep(overrides: Partial<Step> = {}): Step {
  return {
    id: "step-1",
    stage: "practice",
    kind: "mcq",
    prompt: "Which fraction is bigger?",
    hints: [],
    choices: [
      { t: "One half", correct: true },
      { t: "One third" },
      { t: "One quarter" },
    ],
    ...overrides,
  };
}

interface GridHarnessProps {
  onPick: (i: number) => void;
  aac?: { inputMethod: "switch_1" | "switch_2"; autoScan?: boolean };
  awaitingNext?: boolean;
  reducedOn?: boolean;
  step?: Step;
  onNext?: () => void;
}

/** Stand-in for the shell's ShellNextButton: a sibling AAC target that
 *  registers AFTER the choices, exactly like the real shell layout. */
function NextButton({ onNext }: { onNext: () => void }) {
  const aac = useAACTarget("lesson-next", "Next", onNext);
  return (
    <button ref={aac.ref} type="button" onClick={onNext} data-aac-highlighted={aac.isHighlighted || undefined}>
      Next
    </button>
  );
}

/** Mirrors LessonShellClient's composition: provider → scan root → grid. */
function Harness({ onPick, aac, awaitingNext = false, reducedOn = false, step = mcqStep(), onNext }: GridHarnessProps) {
  const grid = (
    <ChoiceGrid
      step={step}
      phase="idle"
      awaitingNext={awaitingNext}
      tutor={tutor}
      largeText={false}
      reducedOn={reducedOn}
      onPick={onPick}
    />
  );
  if (!aac) return grid;
  return (
    <AACTargetProvider
      enabled
      inputMethod={aac.inputMethod}
      scanDelayMs={100}
      autoScan={aac.autoScan ?? true}
    >
      <AACScanRoot>
        {grid}
        {onNext && <NextButton onNext={onNext} />}
      </AACScanRoot>
    </AACTargetProvider>
  );
}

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
});

function render(el: React.ReactElement) {
  act(() => root.render(el));
}

function choiceButtons(): HTMLButtonElement[] {
  return Array.from(container.querySelectorAll<HTMLButtonElement>('[role="group"] button'));
}

function highlighted(): HTMLElement | null {
  return container.querySelector<HTMLElement>("[data-aac-highlighted]");
}

function pressKey(key: string) {
  act(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  });
}

describe("ChoiceGrid without an AAC provider (default learners)", () => {
  it("renders plain tap targets — no highlight attribute, taps submit the choice index", () => {
    const onPick = vi.fn();
    render(<Harness onPick={onPick} />);

    const buttons = choiceButtons();
    expect(buttons).toHaveLength(3);
    expect(buttons.map((b) => b.textContent)).toEqual(["One half", "One third", "One quarter"]);
    expect(highlighted()).toBeNull();

    act(() => buttons[1].click());
    expect(onPick).toHaveBeenCalledWith(1);
  });

  it("keeps the accessible name equal to the choice text (emoji stays aria-hidden)", () => {
    render(<Harness onPick={vi.fn()} step={mcqStep({ choices: [{ t: "One half", e: "🍰", correct: true }] })} />);
    const [btn] = choiceButtons();
    const emoji = btn.querySelector("[aria-hidden]");
    expect(emoji?.textContent).toBe("🍰");
    // The visible label is the accessible name source; emoji is decorative.
    expect(btn.textContent).toContain("One half");
  });
});

describe("ChoiceGrid inside AACTargetProvider (switch_1 auto-scan)", () => {
  it("highlights choices in DOM order and moves REAL focus with the scan", () => {
    render(<Harness onPick={vi.fn()} aac={{ inputMethod: "switch_1" }} />);

    const buttons = choiceButtons();
    // Initial highlight is seeded on the first registered target.
    expect(highlighted()).toBe(buttons[0]);
    expect(document.activeElement).toBe(buttons[0]);

    act(() => void vi.advanceTimersByTime(100));
    expect(highlighted()).toBe(buttons[1]);
    expect(document.activeElement).toBe(buttons[1]);

    act(() => void vi.advanceTimersByTime(100));
    expect(highlighted()).toBe(buttons[2]);

    // Wraps — a 1-switch learner can always cycle back.
    act(() => void vi.advanceTimersByTime(100));
    expect(highlighted()).toBe(buttons[0]);
  });

  it("Space activates the highlighted choice through the SAME onPick path a tap uses", () => {
    const onPick = vi.fn();
    render(<Harness onPick={onPick} aac={{ inputMethod: "switch_1" }} />);

    act(() => void vi.advanceTimersByTime(100)); // highlight → choice 1
    pressKey(" ");
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onPick).toHaveBeenCalledWith(1);
  });

  it("submits ORIGINAL indexes under reducedChoices — scan walks the subset, scoring stays aligned", () => {
    const onPick = vi.fn();
    render(
      <Harness
        onPick={onPick}
        aac={{ inputMethod: "switch_1" }}
        reducedOn
        step={mcqStep({ reduced: [0, 2] })}
      />,
    );

    const buttons = choiceButtons();
    expect(buttons).toHaveLength(2); // subset renders
    expect(buttons.map((b) => b.textContent)).toEqual(["One half", "One quarter"]);

    act(() => void vi.advanceTimersByTime(100)); // highlight → second rendered choice
    pressKey(" ");
    // Second rendered choice is ORIGINAL index 2, not 1.
    expect(onPick).toHaveBeenCalledWith(2);
  });

  it("drops disabled choices from the scan cycle; a sibling Next target still scans", () => {
    const onPick = vi.fn();
    const onNext = vi.fn();
    render(<Harness onPick={onPick} aac={{ inputMethod: "switch_1" }} awaitingNext onNext={onNext} />);

    // Choices are disabled (awaiting Next) → they never register, so the
    // ONLY scannable target is the Next button. No scan pass is burned.
    const next = container.querySelector<HTMLButtonElement>("[data-aac-highlighted]");
    expect(next?.textContent).toBe("Next");

    act(() => void vi.advanceTimersByTime(100)); // wraps onto itself
    expect(highlighted()?.textContent).toBe("Next");

    pressKey(" ");
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(onPick).not.toHaveBeenCalled();
  });
});

describe("ChoiceGrid inside AACTargetProvider (switch_2 step scan)", () => {
  it("never drifts on the timer; ArrowRight advances, Space selects", () => {
    const onPick = vi.fn();
    render(<Harness onPick={onPick} aac={{ inputMethod: "switch_2", autoScan: false }} />);

    const buttons = choiceButtons();
    expect(highlighted()).toBe(buttons[0]);

    // Time passes — the highlight must NOT move out from under the learner.
    act(() => void vi.advanceTimersByTime(1000));
    expect(highlighted()).toBe(buttons[0]);

    pressKey("ArrowRight");
    expect(highlighted()).toBe(buttons[1]);
    expect(document.activeElement).toBe(buttons[1]);

    pressKey("ArrowRight");
    expect(highlighted()).toBe(buttons[2]);

    pressKey(" ");
    expect(onPick).toHaveBeenCalledWith(2);
  });

  it("does not hijack Space while a text field has focus", () => {
    const onPick = vi.fn();
    render(
      <>
        <Harness onPick={onPick} aac={{ inputMethod: "switch_2", autoScan: false }} />
      </>,
    );
    const input = document.createElement("input");
    document.body.appendChild(input);
    input.focus();

    act(() => {
      input.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
    });
    expect(onPick).not.toHaveBeenCalled();
    input.remove();
  });
});
