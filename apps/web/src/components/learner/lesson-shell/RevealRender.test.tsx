// @vitest-environment jsdom
/**
 * A06 — the renderer half of the server-authorized reveal.
 *
 * The wire step carries no answer key (`projectLessonForClient`), so the
 * ONLY thing that may highlight a right answer in solve-together is the
 * verdict's `reveal`. These tests render the production `ChoiceGrid` and
 * `OrderList` with a projected (key-less) step and prove: support highlights
 * exactly `reveal.choiceIndexes` and dims the rest; no reveal ⇒ nothing
 * highlighted, nothing dimmed; the right-order list comes from
 * `reveal.order` alone; and a reveal handed to a non-support phase is inert.
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { AnswerReveal, Step, TutorShellIdentity } from "@aivo/lesson-shell";
import type { StepPhase } from "@/lib/lesson-shell/useLessonSession";
import { ChoiceGrid } from "./ChoiceGrid";
import { OrderList } from "./OrderList";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const tutor: TutorShellIdentity = {
  slug: "nova",
  name: "Nova",
  emoji: "🌟",
  subject: "Math",
  color: "#7C5CFC",
  tint: "#F3EFFF",
  border: "#E3D9FF",
  promise: "We solve together",
  shell: "default",
};

/** A projected mcq step: exactly what the client receives — no `correct`. */
const mcq: Step = {
  id: "p-1",
  stage: "practice",
  kind: "mcq",
  prompt: "Which fraction is bigger?",
  hints: [],
  choices: [{ t: "One third" }, { t: "One half" }, { t: "One quarter" }],
};

/** A projected order step: no `answer`. */
const order: Step = {
  id: "o-1",
  stage: "practice",
  kind: "order",
  prompt: "Put the morning in order",
  hints: [],
  items: [{ t: "stretch" }, { t: "wake up" }, { t: "meow" }],
};

let root: Root | null = null;
let host: HTMLDivElement | null = null;

function render(ui: React.ReactElement) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(ui));
  return host;
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
});

function grid(phase: StepPhase, reveal: AnswerReveal | null | undefined) {
  return render(
    <ChoiceGrid
      step={mcq}
      phase={phase}
      awaitingNext={phase !== "idle"}
      reveal={reveal}
      tutor={tutor}
      largeText={false}
      reducedOn={false}
      onPick={() => {}}
    />,
  );
}

const buttons = (el: HTMLElement) => Array.from(el.querySelectorAll("button"));
const isHighlighted = (b: HTMLButtonElement) => b.className.includes("border-emerald-500");
const isDimmed = (b: HTMLButtonElement) => b.className.includes("opacity-50");

describe("ChoiceGrid — solve-together highlight comes from the server reveal only", () => {
  it("support + reveal: exactly the revealed indexes highlight, everything else dims", () => {
    const el = grid("support", { choiceIndexes: [1] });
    const [a, b, c] = buttons(el) as HTMLButtonElement[];
    expect([a, b, c].map(isHighlighted)).toEqual([false, true, false]);
    expect([a, b, c].map(isDimmed)).toEqual([true, false, true]);
    expect(b.textContent).toContain("One half");
    expect(b.textContent).toContain("a11y.choiceCorrect");
  });

  it("support with no reveal: nothing highlights and nothing dims (no key to fall back on)", () => {
    for (const reveal of [null, undefined, {}] as const) {
      const el = grid("support", reveal as AnswerReveal | null | undefined);
      const bs = buttons(el) as HTMLButtonElement[];
      expect(bs.some(isHighlighted)).toBe(false);
      expect(bs.some(isDimmed)).toBe(false);
      act(() => root?.unmount());
      host?.remove();
    }
  });

  it("a reveal outside the support phase is inert", () => {
    for (const phase of ["idle", "wrong", "right"] as StepPhase[]) {
      const el = grid(phase, { choiceIndexes: [1] });
      const bs = buttons(el) as HTMLButtonElement[];
      // Nothing was picked in this render, so "right" has nothing to mark either.
      expect(bs.some(isHighlighted)).toBe(false);
      expect(bs.some(isDimmed)).toBe(false);
      act(() => root?.unmount());
      host?.remove();
    }
  });
});

describe("OrderList — the right-order list comes from the server reveal only", () => {
  function list(phase: StepPhase, reveal: AnswerReveal | null) {
    return render(
      <OrderList
        step={order}
        phase={phase}
        awaitingNext={phase !== "idle"}
        reveal={reveal}
        tutor={tutor}
        largeText={false}
        onSubmit={() => {}}
      />,
    );
  }

  it("support + reveal.order renders that sequence, in that order", () => {
    const el = list("support", { order: [1, 0, 2] });
    const items = Array.from(el.querySelectorAll("ol li")).map((li) => li.textContent?.trim());
    expect(items).toEqual(["1. wake up", "2. stretch", "3. meow"]);
    expect(el.textContent).toContain("orderReveal");
  });

  it("support without a reveal shows no order (the step carries none)", () => {
    const el = list("support", null);
    expect(el.querySelector("ol")).toBeNull();
    expect(el.textContent).not.toContain("orderReveal");
  });

  it("a reveal outside the support phase is inert", () => {
    const el = list("wrong", { order: [1, 0, 2] });
    expect(el.querySelector("ol")).toBeNull();
  });
});
