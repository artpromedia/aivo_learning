// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AnswerResponse, Step } from "@aivo/lesson-shell";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";
import { answerNotSent } from "@/lib/lesson-shell/answerOutcome";
import { DomainTaskPanel } from "./index";
import { evidenceTierForAnswer } from "./honesty";

let r: IntlRender | null = null;
afterEach(() => {
  r?.unmount();
  r = null;
});

const step = (schema: string, payload: Record<string, unknown> = {}, id = "s1") =>
  ({ id, domainTask: { schema, construct: "c1", scored: true, payload } }) as unknown as Step;

const setInput = (el: Element, value: string) => {
  act(() => {
    const input = el as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

const setArea = (el: Element, value: string) => {
  act(() => {
    const area = el as HTMLTextAreaElement;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, value);
    area.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

const click = async (el: Element) => {
  await act(async () => {
    (el as HTMLButtonElement).click();
    await Promise.resolve();
    await Promise.resolve();
  });
};

describe("Redteam D02 domain honesty", () => {
  it.each([
    ["CAD-BEAT@v1", { beats: 2 }, "cadenceTapTiming", "Aivo checks when you tap. It doesn't listen to sound or pitch."],
    ["CAD-NOTE@v1", { notes: ["A"] }, "cadenceNoteNames", "You choose note names. Aivo doesn't hear you play."],
    ["MUSE-PROC@v1", { prompt: "Make art" }, "museTypedOnly", "Feedback is about what you write about your art. Aivo doesn't look at pictures."],
    ["VIG-HLTH@v1", { topic: "Move" }, "vigorProposed", "This is a plan to try. Aivo can't see you move. You can do it sitting down or with a grown-up."],
    ["FRG-OUT@v1", { sections: ["Build"] }, "forgeReported", "Write what happened when you tested it. Aivo doesn't run real tests on what you build."],
    ["FRG-PROC@v1", { steps: ["Build"] }, "forgeReported", "Write what happened when you tested it. Aivo doesn't run real tests on what you build."],
    ["SPARK-POE@v1", {}, "sparkObsInference", "What you saw and what you think it means are kept separate."],
  ])("shows capability note for %s", async (schema, payload, capability, copy) => {
    r = await renderWithIntl(<DomainTaskPanel step={step(schema, payload)} onRespond={vi.fn()} />);
    const note = r.container.querySelector('[data-testid="d02-capability-note"]');
    expect(note?.getAttribute("data-capability")).toBe(capability);
    expect(note?.textContent).toBe(copy);
  });

  it("labels Spark observations and explanation, and identifies lesson-provided rows", async () => {
    r = await renderWithIntl(
      <DomainTaskPanel step={step("SPARK-POE@v1", { observationRows: [{ trial: "1" }] })} onRespond={vi.fn()} />,
    );
    expect(r.container.textContent).toContain("What I saw");
    expect(r.container.textContent).toContain("What I think it means");
    expect(r.container.textContent).toContain("These details came with the lesson. They aren't measurements you made.");
  });

  it.each([
    ["ok", "It ran"],
    ["error", "It hit an error"],
    ["timeout", "It stopped: it took too long"],
  ])("labels Pixel %s execution", async (status, copy) => {
    r = await renderWithIntl(
      <DomainTaskPanel
        step={step("PIXEL-CODE@v1", { program: "print(1)", execution: { status, stdout: "from the payload" } })}
        onRespond={vi.fn()}
      />,
    );
    expect(r.container.querySelector('[data-testid="pixel-run-state"]')?.textContent).toBe(copy);
    expect(r.container.querySelector('[data-testid="pixel-run-result"]')?.textContent).toBe("from the payload");
  });

  it("does not display an execution result without its served program", async () => {
    r = await renderWithIntl(
      <DomainTaskPanel
        step={step("PIXEL-CODE@v1", { execution: { status: "ok", stdout: "1" } })}
        onRespond={vi.fn()}
      />,
    );
    expect(r.container.querySelector('[data-testid="pixel-run-result"]')).toBeNull();
  });

  it("identifies the served program and marks its output stale after edits", async () => {
    r = await renderWithIntl(
      <DomainTaskPanel
        step={step("PIXEL-CODE@v1", { program: "print(1)", execution: { status: "ok", stdout: "1" } })}
        onRespond={vi.fn()}
      />,
    );
    const stale = r.container.querySelector('[data-testid="pixel-run-stale"]');
    expect(stale).not.toBeNull();
    expect(stale?.textContent).toBe("");
    setArea(r.container.querySelector('[data-testid="pixel-editor"]')!, "print(2)");
    expect(r.container.querySelector('[data-testid="pixel-example-program"]')?.textContent).toBe("print(1)");
    expect(stale?.textContent).toBe("This output is from the earlier version of the program.");
  });

  it("keeps the existing Pixel unavailable message when execution is absent", async () => {
    r = await renderWithIntl(<DomainTaskPanel step={step("PIXEL-CODE@v1")} onRespond={vi.fn()} />);
    expect(r.container.querySelector('[data-testid="pixel-run-unavailable"]')?.textContent).toBe(
      "Run isn't available here — your code is still saved.",
    );
    expect(r.container.querySelector('[data-testid="pixel-run-state"]')).toBeNull();
  });

  it("limits Pixel output and announces truncation", async () => {
    const output = "x".repeat(4_100);
    r = await renderWithIntl(
      <DomainTaskPanel step={step("PIXEL-CODE@v1", { program: "print(1)", execution: { status: "ok", stdout: output } })} onRespond={vi.fn()} />,
    );
    expect(r.container.querySelector('[data-testid="pixel-run-result"]')?.textContent).toHaveLength(4_000);
    expect(r.container.querySelector('[data-testid="pixel-output-truncated"]')?.textContent).toBe("Output was cut short");
  });

  it("shows unavailable sources and offers no Chrono Check when sources are empty", async () => {
    const onRespond = vi.fn();
    r = await renderWithIntl(<DomainTaskPanel step={step("CHR-SRC@v1", { sources: [] })} onRespond={onRespond} />);
    expect(r.container.querySelector('[data-testid="chrono-src-unavailable"]')?.textContent).toBe(
      "The sources for this task aren't available right now. You can come back later or ask a grown-up.",
    );
    const check = [...r.container.querySelectorAll("button")].find((button) => button.textContent === "Check");
    expect(check).toBeUndefined();
    expect(onRespond).not.toHaveBeenCalled();
  });

  it("labels a Chrono source without a snippet", async () => {
    r = await renderWithIntl(
      <DomainTaskPanel step={step("CHR-SRC@v1", { sources: [{ id: "s1", title: "Source" }] })} onRespond={vi.fn()} />,
    );
    expect(r.container.textContent).toContain("Excerpt not available");
  });

  it("sends typed Echo text as the existing message response", async () => {
    const onRespond = vi.fn();
    r = await renderWithIntl(
      <DomainTaskPanel step={step("ECHO-COMM@v1", { aacBoard: ["help"] })} onRespond={onRespond} />,
    );
    setInput(r.container.querySelector('[data-testid="echo-typed-message"]')!, "I need a break");
    await click([...r.container.querySelectorAll("button")].at(-1)!);
    expect(onRespond).toHaveBeenCalledWith({ message: "I need a break" });
  });

  it("shows an unconfirmed outcome after null and preserves input for retry", async () => {
    let resolve: ((value: null) => void) | undefined;
    const onRespond = vi.fn(
      () =>
        new Promise<null>((done) => {
          resolve = done;
        }),
    );
    r = await renderWithIntl(
      <DomainTaskPanel step={step("ECHO-COMM@v1", { aacBoard: ["help"] })} onRespond={onRespond} />,
    );
    const input = r.container.querySelector('[data-testid="echo-typed-message"]') as HTMLInputElement;
    setInput(input, "Please help");
    const send = [...r.container.querySelectorAll("button")].at(-1)!;
    await click(send);
    expect(r.container.querySelector('[data-testid="d02-submit-pending"]')?.textContent).toBe("Sending…");
    expect(send.closest("fieldset")?.disabled).toBe(true);
    expect(onRespond).toHaveBeenCalledWith({ message: "Please help" });

    await act(async () => {
      resolve?.(null);
      await Promise.resolve();
    });
    expect(r.container.querySelector('[data-testid="d02-submit-unconfirmed"]')?.textContent).toBe(
      "We sent this but haven't heard back yet, so it isn't counted yet. Your work is kept — you can try again.",
    );
    expect(input.value).toBe("Please help");
    expect(send.closest("fieldset")?.disabled).toBe(false);

    await click(send);
    expect(onRespond).toHaveBeenNthCalledWith(2, { message: "Please help" });
    expect(input.value).toBe("Please help");
    await act(async () => resolve?.(null));
  });

  it("does not show a message when the hook declines a busy submission", async () => {
    const onRespond = vi.fn().mockResolvedValue(answerNotSent("busy"));
    r = await renderWithIntl(
      <DomainTaskPanel step={step("ECHO-COMM@v1", { aacBoard: ["help"] })} onRespond={onRespond} />,
    );
    const input = r.container.querySelector('[data-testid="echo-typed-message"]') as HTMLInputElement;
    setInput(input, "Please help");
    const send = [...r.container.querySelectorAll("button")].at(-1)!;
    await click(send);
    expect(r.container.querySelector('[data-testid="d02-submit-unconfirmed"]')).toBeNull();
    expect(r.container.querySelector('[data-testid="d02-submit-pending"]')).toBeNull();
    expect(send.closest("fieldset")?.disabled).toBe(false);
    expect(input.value).toBe("Please help");
  });

  it("shows an unconfirmed outcome when sending throws", async () => {
    const onRespond = vi.fn().mockRejectedValue(new Error("offline"));
    r = await renderWithIntl(
      <DomainTaskPanel step={step("ECHO-COMM@v1", { aacBoard: ["help"] })} onRespond={onRespond} />,
    );
    const input = r.container.querySelector('[data-testid="echo-typed-message"]') as HTMLInputElement;
    setInput(input, "Please help");
    await click([...r.container.querySelectorAll("button")].at(-1)!);
    expect(r.container.querySelector('[data-testid="d02-submit-unconfirmed"]')?.textContent).toBe(
      "We sent this but haven't heard back yet, so it isn't counted yet. Your work is kept — you can try again.",
    );
    expect(input.value).toBe("Please help");
  });

  it.each([
    [{ result: "correct", validity: "unscored" }, "participation"],
    [{ result: "recorded" }, "participation"],
    [{ result: "accepted" }, "participation"],
    [{ result: "incorrect", validity: "inconclusive" }, "insufficient_evidence"],
    [{ result: "incorrect", validity: "access_barrier" }, "access_barrier"],
    [{ result: "correct", independence: "guided" }, "supported"],
    [{ result: "correct", independence: "supported" }, "supported"],
    [{ result: "correct", independence: "independent", countsTowardMastery: true }, "independent"],
    [{ result: "correct", countsTowardMastery: false }, "practice"],
    [{ result: "incorrect" }, null],
    [{ result: "support" }, null],
  ])("maps only server answer fields %# to %s", (response, tier) => {
    expect(evidenceTierForAnswer(response as AnswerResponse)).toBe(tier);
  });

  it("renders server evidence without saying mastered", async () => {
    const onRespond = vi.fn().mockResolvedValue({
      result: "correct",
      validity: "valid",
      independence: "guided",
      countsTowardMastery: false,
    });
    r = await renderWithIntl(<DomainTaskPanel step={step("VIG-HLTH@v1")} onRespond={onRespond} />);
    await click([...r.container.querySelectorAll("button")].at(-1)!);
    await act(async () => {
      await Promise.resolve();
    });
    const line = r.container.querySelector('[data-testid="d02-evidence-tier"]');
    expect(line?.getAttribute("data-tier")).toBe("supported");
    expect(line?.textContent).toBe("You did this with help.");
    expect(r.container.textContent?.toLowerCase()).not.toContain("mastered");
  });

  it("clears evidence when the task identity changes after a verdict", async () => {
    const onRespond = vi.fn().mockResolvedValue({
      result: "correct",
      validity: "valid",
      independence: "supported",
      countsTowardMastery: false,
    });
    r = await renderWithIntl(<DomainTaskPanel step={step("VIG-HLTH@v1", {}, "A")} onRespond={onRespond} />);
    await click([...r.container.querySelectorAll("button")].at(-1)!);
    expect(r.container.querySelector('[data-testid="d02-evidence-tier"]')?.getAttribute("data-tier")).toBe("supported");
    await r.rerender(<DomainTaskPanel step={step("VIG-HLTH@v1", {}, "B")} onRespond={onRespond} />);
    expect(r.container.querySelector('[data-testid="d02-evidence-tier"]')).toBeNull();
    expect(r.container.querySelector('[data-testid="d02-submit-unconfirmed"]')).toBeNull();
  });

  it("drops a late result from the previous task identity", async () => {
    let resolve: ((value: unknown) => void) | undefined;
    const onRespond = vi.fn(() => new Promise((done) => { resolve = done; }));
    r = await renderWithIntl(<DomainTaskPanel step={step("VIG-HLTH@v1", {}, "A")} onRespond={onRespond} />);
    await click([...r.container.querySelectorAll("button")].at(-1)!);
    await r.rerender(<DomainTaskPanel step={step("VIG-HLTH@v1", {}, "B")} onRespond={onRespond} />);
    await act(async () => {
      resolve?.({ result: "correct", validity: "valid", independence: "independent", countsTowardMastery: true });
      await Promise.resolve();
    });
    expect(r.container.querySelector('[data-testid="d02-evidence-tier"]')).toBeNull();
    expect(r.container.querySelector('[data-testid="d02-submit-unconfirmed"]')).toBeNull();
  });
});
