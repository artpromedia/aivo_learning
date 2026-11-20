// @vitest-environment jsdom
/**
 * StageScene host-verdict seam — D01 §1 fix 8 (verify-7 F1). The host
 * (`useLessonSession`) lands a verdict for an attempt it rebuilt from the
 * device record after a tab restore and resent itself (`restored: true`).
 * No Stage instance holds that snapshot, so the Stage applies such a verdict
 * to its fresh board: at once while working, else deferred until the learner
 * reaches the board (the load / instruction beats are never skipped). The
 * fix-1 rule is unchanged: an UNMARKED host verdict is applied only while
 * the Stage holds an unverified snapshot, once per attempt key.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { projectSceneForClient, type ClientSceneSpec } from "@aivo/content-pack/scene-client";
import { type SceneSpec } from "@aivo/content-pack/scene-spec";
import type { Step, TutorShellIdentity } from "@aivo/lesson-shell";
import { StageScene, type StageSceneProps } from "./StageScene";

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
const GREET = "Tap an astronaut, then tap a cargo slot. Load them all!";
const HINT = "Count the astronauts one by one.";
const WIN = "5 astronauts — counted like a captain!";

const stored: SceneSpec = {
  sceneId: "nova-add-within-5",
  tutor: "nova",
  band: "k5",
  theme: "nova-world",
  skill: "Counting & cardinality · K",
  primitive: "manipulate",
  variant: "ring",
  prompt: "3 astronauts are on the Moon. 2 more just landed. How many astronauts altogether?",
  greet: GREET,
  win: WIN,
  nudge: HINT,
  sources: [
    { label: "🧑‍🚀", category: "a" },
    { label: "🧑‍🚀", category: "a" },
  ],
  zones: [{ accepts: "*" }, { accepts: "*" }],
  answer: { kind: "choice", options: [4, 5, 6], correct: 5, question: QUESTION },
  scaffolds: [],
};
const scene: ClientSceneSpec = projectSceneForClient(stored, { reducedChoices: false });

const step: Step = { id: "step-practice", stage: "practice", kind: "manipulate", prompt: "Practice", hints: [] };

type HostVerdict = NonNullable<StageSceneProps["hostVerdict"]>;
const wrong = (attemptKey: string, restored?: boolean): HostVerdict => ({
  attemptKey,
  verdict: { result: "incorrect", reveal: null, feedback: "try again", revealHint: HINT, revealAnotherWay: null },
  ...(restored ? { restored: true } : {}),
});
const correct = (attemptKey: string, restored?: boolean): HostVerdict => ({
  attemptKey,
  verdict: { result: "correct", reveal: null, feedback: WIN, revealHint: null, revealAnotherWay: null },
  ...(restored ? { restored: true } : {}),
});

let container: HTMLDivElement;
let root: Root;
let onLearnerEvent: ReturnType<typeof vi.fn>;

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
  onLearnerEvent = vi.fn();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

function render(hostVerdict: HostVerdict | null) {
  act(() =>
    root.render(
      <StageScene
        step={step}
        scene={scene}
        tutor={tutor}
        awaitingNext={false}
        sound={{ cue: () => {}, count: () => {} }}
        onSubmit={vi.fn()}
        onLearnerEvent={onLearnerEvent}
        online
        hostVerdict={hostVerdict}
      />,
    ),
  );
}

const buttons = () => Array.from(container.querySelectorAll<HTMLButtonElement>("button"));
const letsGoButton = () => buttons().find((b) => b.textContent?.includes("letsGo"));
const chips = () => Array.from(container.querySelectorAll<HTMLButtonElement>(`[role="group"][aria-label="${QUESTION}"] button`));
const text = () => container.textContent ?? "";
const submitEvents = () => onLearnerEvent.mock.calls.filter((c) => c[0] === "stage_answer_submit").map((c) => c[1]);

/** load beat → instruction */
function toInstruction() {
  act(() => void vi.advanceTimersByTime(1100));
  expect(letsGoButton(), "instruction beat").toBeTruthy();
}
/** instruction → working */
function letsGo() {
  act(() => letsGoButton()!.click());
}

describe("StageScene — a RESTORED host verdict is applied to the fresh board (fix 8)", () => {
  it("present from mount: waits through loading and the instruction beat, then wrong #1 renders the nudge once the learner is working — once per key", () => {
    render(wrong("k-restored", true));
    // Loading: nothing applied, the beats are not skipped.
    expect(text()).not.toContain(HINT);
    expect(submitEvents()).toHaveLength(0);
    toInstruction();
    expect(text(), "the instruction beat is intact").not.toContain(HINT);
    expect(submitEvents()).toHaveLength(0);

    letsGo();
    expect(text(), "the wrong-#1 nudge is the verdict's revealHint").toContain(HINT);
    expect(submitEvents()).toEqual([expect.objectContaining({ verdict: "incorrect", attempts: 1 })]);
    expect(chips().length, "the board is answerable").toBeGreaterThan(0);
    expect(chips().every((c) => !c.disabled)).toBe(true);

    // The same key re-rendered (the host re-publishes the same object) is never applied twice.
    render(wrong("k-restored", true));
    render(wrong("k-restored", true));
    expect(submitEvents()).toHaveLength(1);
  });

  it("lands while the learner is already working: applied at once — a correct verdict celebrates with the verdict's feedback", () => {
    render(null);
    toInstruction();
    letsGo();
    expect(text()).not.toContain(WIN);

    render(correct("k-restored", true));
    expect(text(), "the celebration line is the verdict's feedback").toContain(WIN);
    expect(submitEvents()).toEqual([expect.objectContaining({ verdict: "correct", attempts: 1 })]);
  });

  it("control (fix-1 rule unchanged): an UNMARKED host verdict on a board holding no snapshot is not applied", () => {
    render(null);
    toInstruction();
    letsGo();
    render(wrong("k-live", false));
    expect(text()).not.toContain(HINT);
    expect(submitEvents()).toHaveLength(0);
    // …and a restored verdict under the SAME key afterwards is not applied either (once per key).
    render(wrong("k-live", true));
    expect(text()).not.toContain(HINT);
    expect(submitEvents()).toHaveLength(0);
  });

  it("cleared (advance / re-prepare) before the learner reaches the board: the deferred verdict is dropped, nothing renders after 'Let's go'", () => {
    render(wrong("k-restored", true));
    render(null);
    toInstruction();
    letsGo();
    expect(text()).not.toContain(HINT);
    expect(submitEvents()).toHaveLength(0);
  });
});
