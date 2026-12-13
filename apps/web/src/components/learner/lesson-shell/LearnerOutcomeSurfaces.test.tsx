// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import messages from "../../../../messages/en.json";
import { resolveLearnerOutcome, type LearnerOutcomeInput, type LearnerRegister } from "@/lib/lesson-shell/learnerOutcome";
import { expectButtonTarget, rule } from "@/components/primitives/primitiveStyles.test-utils";
import { LearnerNextStep } from "./LearnerNextStep";
import { LessonPhaseStrip } from "./LessonPhaseStrip";

const catalog = { learnerOutcome: messages.learnerOutcome };
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
let container: HTMLDivElement;
function render(node: React.ReactNode) {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root!.render(<NextIntlClientProvider locale="en" messages={catalog} timeZone="UTC">{node}</NextIntlClientProvider>));
  return container;
}
afterEach(() => { act(() => root?.unmount()); container?.remove(); root = null; });
const directory = path.resolve(process.cwd(), "../../docs/adaptive-learning/fixtures/learner-experience");
const fixtures: { case: string; input: LearnerOutcomeInput }[] = readdirSync(directory).filter((name) => name.endsWith(".json")).map((name) => JSON.parse(readFileSync(path.join(directory, name), "utf8")));

describe("LearnerNextStep", () => {
  for (const register of ["prek", "k2", "g38", "g912"] satisfies LearnerRegister[]) {
    it.each(fixtures)(`${register}: $case renders its real actions accessibly`, ({ input }) => {
      const outcome = resolveLearnerOutcome({ ...input, register });
      const onAction = vi.fn();
      const actions = [outcome.learner.primary, outcome.learner.secondary].filter((item) => item !== null);
      const el = render(<LearnerNextStep outcome={outcome} availableActions={actions.map((item) => item.action)} onAction={onAction} />);
      expect(el.querySelector("h2")?.id).toBe(el.querySelector("section")?.getAttribute("aria-labelledby"));
      expect(el.querySelector('[role="status"]')?.getAttribute("aria-live")).toBe("polite");
      expect(el.textContent).not.toMatch(/learnerOutcome\.|grade\s*\d/i);
      const buttons = [...el.querySelectorAll("button")];
      expect(buttons.length).toBe(actions.length);
      buttons.forEach((button, i) => {
        expectButtonTarget(button, "learner");
        expect(rule(button, "outline")).toContain("3px solid var(--access-focus)");
        expect(rule(button, "outline", "forced-colors: active")).toContain("3px solid Highlight");
        expect(rule(button, "animation", "prefers-reduced-motion: reduce")).toContain("none");
        expect(rule(button, "transition", "prefers-reduced-motion: reduce")).toContain("none");
        expect(button.className).toContain("motion-reduce:transform-none");
        if (register === "prek" || register === "k2") {
          expect(button.className).toContain("min-h-16");
          expect(button.style.minHeight).toBe("64px");
          expect(button.style.minWidth).toBe("64px");
        }
        act(() => button.click());
        expect(onAction).toHaveBeenLastCalledWith(actions[i]!.action);
      });
    });
  }
  it("omits unsupported actions instead of rendering dead buttons", () => {
    const el = render(<LearnerNextStep outcome={resolveLearnerOutcome({})} availableActions={[]} onAction={vi.fn()} />);
    expect(el.querySelector("button")).toBeNull();
  });
  it("reads the translated message only through the provided speech seam", () => {
    const speak = vi.fn();
    const el = render(<LearnerNextStep outcome={resolveLearnerOutcome({ prepareStatus: "ready", register: "k2" })} availableActions={[]} onAction={vi.fn()} onReadAloud={speak} />);
    act(() => el.querySelector("button")!.click());
    expect(speak).toHaveBeenCalledWith("Your lesson is ready.");
  });
  it("updates the polite live region when the outcome changes", () => {
    const el = render(<LearnerNextStep outcome={resolveLearnerOutcome({ prepareStatus: "ready" })} availableActions={[]} onAction={vi.fn()} />);
    act(() => root!.render(<NextIntlClientProvider locale="en" messages={catalog} timeZone="UTC"><LearnerNextStep outcome={resolveLearnerOutcome({ sync: "offline" })} availableActions={[]} onAction={vi.fn()} /></NextIntlClientProvider>));
    expect(el.querySelector('[role="status"]')?.textContent).toContain("Retry when connected");
  });
});

describe("LessonPhaseStrip", () => {
  it.each([
    [{ independence: "independent", validity: "valid", countsTowardMastery: true }, "This one counts toward your goal"],
    [{ independence: "guided", validity: "valid" }, "Practice with help — keep going"],
    [{ independence: "supported", validity: "valid" }, "Practice with help — keep going"],
    [{ validity: "access_barrier" }, "Your support isn't working"],
    [{ accessBarrier: { supportKeys: ["audio"] } }, "Your support isn't working"],
  ] satisfies [LearnerOutcomeInput["answer"], string][])("shows the service evidence %j", (answer, text) => {
    const el = render(<LessonPhaseStrip step={{ purpose: "independent_check" }} answer={answer} />);
    expect(el.querySelector("h2")?.textContent).toBe("Try it on your own");
    expect(el.querySelector('[data-testid="lesson-evidence-line"]')?.textContent).toContain(text);
  });
  it.each([undefined, { validity: "unscored" }, { independence: "independent", validity: "valid" }] satisfies LearnerOutcomeInput["answer"][])("does not invent counted evidence for %j", (answer) => {
    const el = render(<LessonPhaseStrip step={{ purpose: "teaching" }} answer={answer} />);
    expect(el.querySelector('[data-testid="lesson-evidence-line"]')).toBeNull();
  });
  it("does not render an empty strip", () => expect(render(<LessonPhaseStrip />).textContent).toBe(""));
  it("names the goal without a grade, and does not duplicate an existing bridge line", () => {
    const goal = { goal: "Energy transfer", role: "bridge", warmUp: null, supports: [] } as const;
    const el = render(<LessonPhaseStrip lessonGoal={{ ...goal, supports: [] }} />);
    expect(el.textContent).toContain("A quick warm-up, then back to Energy transfer");
    expect(el.textContent).not.toMatch(/grade/i);
    act(() => root!.render(<NextIntlClientProvider locale="en" messages={catalog} timeZone="UTC"><LessonPhaseStrip lessonGoal={{ ...goal, supports: [] }} bridgeShown /></NextIntlClientProvider>));
    expect(el.textContent).toBe("");
  });
  it("omits a producer's grade label from bridge copy", () => {
    const el = render(<LessonPhaseStrip lessonGoal={{ goal: "Grade 5 energy", role: "bridge", warmUp: null, supports: [] }} />);
    expect(el.textContent).not.toMatch(/grade/i);
  });
});
