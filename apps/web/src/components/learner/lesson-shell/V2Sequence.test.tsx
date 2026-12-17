// @vitest-environment jsdom
import * as React from "react";
import { AACScanRoot, AACTargetProvider } from "@aivo/aac-bridge";
import type { ClientStep, LearnerWork } from "@aivo/lesson-shell/client";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { loadCatalog } from "@/i18n/catalog";
import { GeneratedActivityWorkspace } from "./GeneratedActivityWorkspace";

const cases = [
  ["run-the-steps", "Make a path with both commands.", "Right", "Up"],
  ["echo-the-rhythm", "Copy a new pattern.", "Clap", "Rest"],
  ["plan-a-route", "Connect both stops and reach the finish.", "Bridge", "Station"],
] as const;
type Sequence = (typeof cases)[number][0];

let messages: Awaited<ReturnType<typeof loadCatalog>>;
beforeAll(async () => { messages = await loadCatalog("en"); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

function mount(kind: Sequence, prompt: string, labels: string[], options: {
  scan?: boolean; restored?: string[]; locked?: boolean;
} = {}) {
  const placement = (objectIds: string[]) => ({
    id: "order", kind: "placement" as const, surfaceId: "s5",
    operations: [{ kind: "order" as const, objectIds }],
  });
  const step = {
    id: "s5", kind: "order", prompt, items: labels.map(t => ({ t })),
    activity: {
      contractVersion: "generated-activity/v1", template: { id: kind, version: 1 },
      starter: { parts: [placement(labels.map((_, i) => "item:" + i))] },
      responseBinding: {
        carrier: "order", surfaceId: "s5", modes: [options.scan ? "switch" : "tap"],
        partKinds: ["placement"], scoring: "keyed", keyboardOperable: true, skip: false,
      },
      accessibleEquivalent: { form: "choose_per_item", modes: [], prompt: null },
    },
  } as unknown as ClientStep;
  const work: LearnerWork | undefined = options.restored && {
    contractVersion: "learner-work/v1", disposition: "response", responseMode: "tap", stimulus: null,
    parts: [placement(options.restored)],
  };
  const saveDraft = vi.fn(async () => ({ kind: "saved" as const, revision: 5 }));
  const onAnswer = vi.fn(async () => null);
  const workspace = <GeneratedActivityWorkspace step={step} planVersion={3} revision={4} work={work}
    saveDraft={saveDraft} onAnswer={onAnswer} onExit={vi.fn()} awaitingNext={!!options.locked} />;
  render(
    <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>
      {options.scan
        ? <AACTargetProvider enabled inputMethod="switch_1" autoScan scanDelayMs={100}>
            <AACScanRoot>{workspace}</AACScanRoot>
          </AACTargetProvider>
        : workspace}
    </NextIntlClientProvider>,
  );
  return { saveDraft, onAnswer };
}

const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>("button", { name });
const slot = (n: number) => button(new RegExp("^Step " + n + " of "));

async function scan(target: HTMLElement) {
  for (let n = 0; n < 60 && document.activeElement !== target; n++) {
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
  }
  expect(document.activeElement).toBe(target);
  expect(target.dataset.aacHighlighted).toBe("true");
  await act(async () => { window.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true })); });
}

describe.each(cases)("%s", (kind, prompt, first, second) => {
  it("offers named slots and submits the learner's permutation from keyboard input", async () => {
    const user = userEvent.setup();
    const { onAnswer } = mount(kind, prompt, [first, second]);
    expect(screen.getByRole("group", { name: prompt })).toBeTruthy();
    expect(button("Send").disabled).toBe(true);
    button(first).focus();
    await user.keyboard("{ArrowRight}[Space]{ArrowDown}");
    expect(document.activeElement).toBe(slot(1));
    await user.keyboard("{Enter}");
    expect(slot(1).textContent).toContain(second);
    expect(button("Send").disabled).toBe(true);
    button(first).focus();
    await user.keyboard("[Space]{ArrowDown}{ArrowRight}{Enter}");
    expect(slot(2).textContent).toContain(first);
    button("Send").focus();
    await user.keyboard("{Enter}");
    expect(onAnswer).toHaveBeenCalledWith({ order: [1, 0] }, "tap", expect.objectContaining({
      work: expect.objectContaining({ baseRevision: 5, value: expect.objectContaining({
        parts: [expect.objectContaining({ operations: [{ kind: "order", objectIds: ["item:1", "item:0"] }] })],
      }) }),
    }));
  });

  it("supports a complete one-switch answer and undo using actual scan targets", async () => {
    vi.useFakeTimers();
    const { onAnswer } = mount(kind, prompt, [first, second], { scan: true });
    await scan(button(first));
    await scan(slot(1));
    await scan(button("Undo last step"));
    expect(slot(1).textContent).not.toContain(first);
    await scan(button(second));
    await scan(slot(1));
    await scan(button(first));
    await scan(slot(2));
    await scan(button("Send"));
    expect(onAnswer).toHaveBeenCalledWith({ order: [1, 0] }, "switch", expect.anything());
  });

  it("previews restored labels, permits revision and never grades or changes a draft on playback", async () => {
    vi.useFakeTimers();
    const { onAnswer, saveDraft } = mount(kind, prompt, [first, second], { restored: ["item:1", "item:0"] });
    fireEvent.click(button("Step"));
    expect(slot(1).getAttribute("aria-current")).toBe("step");
    expect(screen.getByRole("status").textContent).toContain(second);
    fireEvent.click(button("Replay"));
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(slot(2).getAttribute("aria-current")).toBe("step");
    expect(screen.getByRole("status").textContent).toContain(first);
    expect(onAnswer).not.toHaveBeenCalled();
    expect(saveDraft).not.toHaveBeenCalled();
    fireEvent.click(button(first));
    fireEvent.click(slot(1));
    expect(slot(1).textContent).toContain(first);
    expect(slot(2).textContent).toContain(second);
    expect(slot(2).hasAttribute("aria-current")).toBe(false);
    fireEvent.keyDown(slot(2), { key: "Backspace" });
    expect(button("Send").disabled).toBe(true);
  });

  it("locks edits and playback while awaiting the next step", () => {
    const { onAnswer, saveDraft } = mount(kind, prompt, [first, second], {
      restored: ["item:1", "item:0"], locked: true,
    });
    for (const b of [button(first), button(second), slot(1), slot(2), button("Replay"), button("Undo last step")]) {
      expect(b.disabled).toBe(true);
      fireEvent.click(b);
    }
    expect(onAnswer).not.toHaveBeenCalled();
    expect(saveDraft).not.toHaveBeenCalled();
  });
});

it("gives repeated beat labels unique names and keeps their distinct served IDs", async () => {
  const { onAnswer } = mount("echo-the-rhythm", "Copy a pattern.", ["Clap", "Rest", "Clap"]);
  for (const [index, name] of ["Clap (2)", "Clap (1)", "Rest"].entries()) {
    fireEvent.click(button(name));
    fireEvent.click(slot(index + 1));
  }
  await act(async () => { fireEvent.click(button("Send")); });
  expect(onAnswer).toHaveBeenCalledWith({ order: [2, 0, 1] }, "tap", expect.anything());
});

it("prevents a stale submission while a command is lifted and lets Escape cancel the edit", async () => {
  const user = userEvent.setup();
  const { onAnswer } = mount("run-the-steps", "Reorder commands", ["Turn", "Move"], {
    restored: ["item:1", "item:0"],
  });
  expect(button("Send").disabled).toBe(false);
  button("Turn").focus();
  await user.keyboard("[Space]");
  expect(button("Send").disabled).toBe(true);
  await user.keyboard("{Escape}");
  expect(button("Send").disabled).toBe(false);
  expect(onAnswer).not.toHaveBeenCalled();
});

it("keeps focus on an active control when Backspace removes the final stop", async () => {
  const user = userEvent.setup();
  mount("plan-a-route", "Choose stops", ["Bridge", "Lighthouse"], { restored: ["item:1", "item:0"] });
  slot(2).focus();
  await user.keyboard("{Backspace}");
  expect(document.activeElement).toBe(slot(1));
  await user.keyboard("{Backspace}");
  expect(document.activeElement).toBe(button("Lighthouse"));
});
