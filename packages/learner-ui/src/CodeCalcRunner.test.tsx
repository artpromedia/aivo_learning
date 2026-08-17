// @vitest-environment jsdom
/**
 * Contract tests for CodeCalcRunner.
 * Design: AIVO Design Program Spec 3 §1, pattern 7 — code/calc runner:
 * stepped pausable run loop (injected step), text-first output, bug framing,
 * truthful resource-limited rest with static-trace alternate.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { CodeCalcRunner, type CodeCalcRunnerProps, type RunnerStepResult } from "./CodeCalcRunner.js";
import {
  createHarness,
  createScanSpy,
  installMatchMedia,
  buttonByText,
  click,
  flush,
  liveText,
  stateOf,
  type Harness,
} from "./test-utils.js";

let h: Harness;

beforeEach(() => {
  installMatchMedia(false);
  h = createHarness();
});

afterEach(() => {
  h.destroy();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

/** Waits until the async run loop settles (macrotask yields between steps). */
async function settleRun(ms = 40) {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
}

/**
 * Polls until `done` holds (bounded) — a fixed settleRun() races the loop's
 * per-step macrotask yields on loaded 2-core CI runners (seen as "spy called
 * 2 times, not 3"); polling on the component's OWN state cannot.
 */
async function settleUntil(done: () => boolean, deadlineMs = 5000) {
  const start = Date.now();
  while (!done() && Date.now() - start < deadlineMs) {
    await settleRun(20);
  }
}

function Controlled({
  step,
  initial = "add 2 + 2",
  ...rest
}: { step: CodeCalcRunnerProps["step"]; initial?: string } & Partial<CodeCalcRunnerProps>) {
  const [code, setCode] = React.useState(initial);
  return <CodeCalcRunner value={code} onChange={setCode} step={step} {...rest} />;
}

function scriptedStep(results: RunnerStepResult[]): CodeCalcRunnerProps["step"] {
  return ({ stepIndex }) => results[Math.min(stepIndex, results.length - 1)];
}

function outputLines(): string[] {
  return Array.from(h.container.querySelectorAll("[data-output] li")).map(
    (li) => li.textContent ?? "",
  );
}

describe("CodeCalcRunner — stepped run loop", () => {
  it("runs injected steps to a passed verdict with text-first output", async () => {
    const step = vi.fn(
      scriptedStep([
        { output: "start: 2 + 2" },
        { output: "add: 4" },
        { output: "answer: 4", done: true, verdict: "passed" },
      ]),
    );
    h.render(<Controlled step={step} />);
    expect(stateOf(h.container)).toBe("idle");
    click(buttonByText(h.container, "Run"));
    await settleUntil(() => stateOf(h.container) === "passed");
    expect(step).toHaveBeenCalledTimes(3);
    expect(stateOf(h.container)).toBe("passed");
    expect(outputLines()).toEqual(["start: 2 + 2", "add: 4", "answer: 4"]);
    // Output region is a polite, labeled log — SR-readable text.
    const log = h.container.querySelector("[data-output]") as HTMLElement;
    expect(log.getAttribute("role")).toBe("log");
    expect(log.getAttribute("aria-live")).toBe("polite");
    expect(liveText(h.container)).toContain("It worked!");
    // Verdict is icon + words.
    expect(h.container.querySelector('[data-verdict="passed"]')?.textContent).toContain("It worked!");
  });

  it("step context carries code, params, and the step index", async () => {
    const seen: Array<{ stepIndex: number; code: string; params: Record<string, string> }> = [];
    const step: CodeCalcRunnerProps["step"] = (ctx) => {
      seen.push(ctx);
      return { done: true, verdict: "passed" };
    };
    h.render(
      <Controlled
        step={step}
        initial="draw(size)"
        params={[{ id: "size", label: "Size", value: "12" }]}
      />,
    );
    click(buttonByText(h.container, "Run"));
    await settleRun();
    expect(seen).toEqual([{ stepIndex: 0, code: "draw(size)", params: { size: "12" } }]);
  });

  it("Step once advances exactly one step and pauses", async () => {
    const step = vi.fn(scriptedStep([{ output: "one" }, { output: "two" }]));
    h.render(<Controlled step={step} />);
    click(buttonByText(h.container, "Step once"));
    await settleRun();
    expect(step).toHaveBeenCalledTimes(1);
    expect(stateOf(h.container)).toBe("paused");
    expect(outputLines()).toEqual(["one"]);
    click(buttonByText(h.container, "Step once"));
    await settleRun();
    expect(outputLines()).toEqual(["one", "two"]);
  });

  it("Pause takes effect between steps of an endless program", async () => {
    let release: (r: RunnerStepResult) => void = () => {};
    const step = vi.fn(
      () =>
        new Promise<RunnerStepResult>((resolve) => {
          release = resolve;
        }),
    );
    h.render(<Controlled step={step} maxAutoSteps={10000} />);
    click(buttonByText(h.container, "Run"));
    expect(stateOf(h.container)).toBe("running");
    expect(step).toHaveBeenCalledTimes(1);

    click(buttonByText(h.container, "Pause")); // pressed while a step is in flight
    expect(stateOf(h.container)).toBe("paused");

    // Let the in-flight step finish — the loop must NOT take another step.
    await act(async () => {
      release({ output: "tick 0" });
      await new Promise((r) => setTimeout(r, 15));
    });
    expect(step).toHaveBeenCalledTimes(1); // truly stopped
    expect(stateOf(h.container)).toBe("paused");
    expect(h.container.querySelector("[data-paused-note]")?.textContent).toContain(
      "Your work is right where you left it",
    );
  });

  it("the auto-run cap pauses honestly and says the work is saved", async () => {
    const step = vi.fn(() => ({ output: "spin" }));
    h.render(<Controlled step={step} maxAutoSteps={3} />);
    click(buttonByText(h.container, "Run"));
    await settleRun();
    expect(stateOf(h.container)).toBe("paused");
    expect(step).toHaveBeenCalledTimes(3);
    expect(h.container.querySelector("[data-paused-note]")?.textContent).toContain(
      "Your work is saved",
    );
  });

  it("editing state shows while the editor has focus", () => {
    h.render(<Controlled step={() => ({ done: true })} />);
    const editor = h.container.querySelector("textarea") as HTMLTextAreaElement;
    act(() => {
      editor.focus();
      editor.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    });
    expect(stateOf(h.container)).toBe("editing");
  });
});

describe("CodeCalcRunner — needs-work is bug framing, never red-only", () => {
  it("shows the bug words and the step note", async () => {
    h.render(
      <Controlled
        step={scriptedStep([
          { output: "expected 4, got 5", done: true, verdict: "needs-work", note: "Check line 2 — the + became a -." },
        ])}
      />,
    );
    click(buttonByText(h.container, "Run"));
    await settleRun();
    expect(stateOf(h.container)).toBe("needs-work");
    const verdict = h.container.querySelector('[data-verdict="needs-work"]') as HTMLElement;
    expect(verdict.textContent).toContain("Found a bug to squash");
    expect(verdict.textContent).toContain("Check line 2");
    expect(verdict.querySelector('[aria-hidden="true"]')?.textContent).toBe("🐛");
    // No red-only signal.
    expect(verdict.style.color).not.toMatch(/red|#(f00|ff0000|dc2626|ef4444)/i);
    expect(liveText(h.container)).toContain("bug to squash");
  });
});

describe("CodeCalcRunner — resource-limited is a truthful rest", () => {
  it("keeps the work, composes UnavailableCard, alternate reveals the static trace", async () => {
    h.render(
      <Controlled
        step={scriptedStep([{ output: "step 1" }, { resourceLimited: true }])}
        initial="while true: draw()"
        staticTrace={{ title: "The steps so far", lines: ["draw()", "draw()", "…stopped here"] }}
      />,
    );
    click(buttonByText(h.container, "Run"));
    await settleRun();
    expect(stateOf(h.container)).toBe("resource-limited");
    expect(h.container.textContent).toContain("The runner needs a rest — your work is saved.");
    // Alternate-first: the FIRST button is the static-trace alternate.
    const first = h.container.querySelector("button") as HTMLButtonElement;
    expect(first.textContent).toBe("Read what happened step by step");
    click(first);
    const trace = h.container.querySelector("[data-static-trace]");
    expect(trace?.textContent).toContain("…stopped here");
    // The learner's code is still there, untouched.
    const editor = h.container.querySelector("textarea") as HTMLTextAreaElement;
    expect(editor.value).toBe("while true: draw()");
    expect(editor.readOnly).toBe(true);
  });
});

describe("CodeCalcRunner — params bench", () => {
  it("renders labeled inputs and reports changes", () => {
    const onParamChange = vi.fn();
    h.render(
      <Controlled
        step={() => ({ done: true })}
        params={[{ id: "speed", label: "Speed", value: "3" }]}
        onParamChange={onParamChange}
      />,
    );
    const input = h.container.querySelector("input") as HTMLInputElement;
    expect(h.container.textContent).toContain("Knobs to turn");
    act(() => {
      const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
      proto?.set?.call(input, "5");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(onParamChange).toHaveBeenCalledWith("speed", "5");
  });
});

describe("CodeCalcRunner — scan seam, unavailable, reduced motion", () => {
  it("registers run/step/editor; pause joins while running; reset once there is a run", async () => {
    const scan = createScanSpy();
    const step = vi.fn(() => ({ output: "tick" }));
    h.render(<Controlled step={step} registerScanTarget={scan.register} maxAutoSteps={10000} />);
    expect(scan.activeIds()).toEqual(
      expect.arrayContaining(["runner:run", "runner:step-once", "runner:editor"]),
    );
    expect(scan.activeIds()).not.toContain("runner:pause");
    click(buttonByText(h.container, "Run"));
    expect(scan.activeIds()).toContain("runner:pause");
    expect(scan.activeIds()).not.toContain("runner:run");
    scan.activate("runner:pause");
    await settleRun();
    expect(stateOf(h.container)).toBe("paused");
    expect(scan.activeIds()).toContain("runner:reset");
  });

  it("whole-bench unavailable composes UnavailableCard, alternate first", () => {
    h.render(
      <CodeCalcRunner
        value=""
        onChange={() => {}}
        step={() => ({ done: true })}
        unavailable={{
          toolName: "The code bench isn't ready right now",
          alternateLabel: "Write your steps on paper",
          onAlternate: () => {},
          icon: "🧮",
          announce: "The code bench isn't ready. Paper steps work too.",
        }}
      />,
    );
    const first = h.container.querySelector("button") as HTMLButtonElement;
    expect(first.textContent).toBe("Write your steps on paper");
    expect(h.container.querySelector("textarea")).toBeNull();
  });

  it("reduced motion stills the running dot; the words still show", async () => {
    const step = vi.fn(() => ({ output: "tick" }));
    h.render(<Controlled step={step} reducedMotion maxAutoSteps={10000} />);
    click(buttonByText(h.container, "Run"));
    const note = h.container.querySelector("[data-running-note]") as HTMLElement;
    const dot = note.querySelector('[aria-hidden="true"]') as HTMLElement;
    expect(dot.style.animation).toBe("none");
    expect(note.textContent).toContain("Running, step by step…");
    click(buttonByText(h.container, "Pause"));
    await settleRun();
  });

  it("run controls meet the learner hit target", () => {
    h.render(<Controlled step={() => ({ done: true })} />);
    for (const b of Array.from(h.container.querySelectorAll<HTMLButtonElement>("button"))) {
      expect(b.style.minHeight).toBe("var(--learner-hit-target, 48px)");
    }
  });
});
