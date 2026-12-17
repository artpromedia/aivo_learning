// @vitest-environment jsdom
import * as React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, it, vi } from "vitest";
import { AACTargetProvider, AACScanRoot } from "@aivo/aac-bridge";
import type { ClientStep, ClientStudioTask } from "@aivo/lesson-shell/client";
import { loadCatalog } from "@/i18n/catalog";
import { GeneratedStudioWorkspace } from "./GeneratedStudioWorkspace";

// Gate 3, Sage s2. The server sees option IDs, never the answer key in the browser.
const prompt = "Mark the sentence that gives the main idea.";
const passage = ["Our class", "cares for a garden.", "Mina waters", "the beans.", "Jules pulls weeds", "near the carrots."];
const ids = ["p-z", "p-a", "p-e", "p-b", "p-x", "p-f"];

async function mount({ scan = false, saved, disabled = false, labels = passage }: {
  scan?: boolean; saved?: string[]; disabled?: boolean; labels?: string[];
} = {}) {
  const messages = await loadCatalog("en");
  const task: ClientStudioTask = {
    contract: "aivo.studio-task.v2", taskId: "highlight-in-passage.s2.test", version: 1, action: "mark",
    subject: "reading", stimulus: [], title: "Reading", prompt, goal: prompt, feedbackCue: prompt,
    options: labels.map((label, i) => ({ id: ids[i]!, label })), evidence: "review",
  };
  const step = {
    id: "s2", kind: "manipulate", prompt, studioTask: task,
    activity: {
      template: { id: "highlight-in-passage", version: 1 },
      responseBinding: { carrier: "manipulate", modes: ["tap", "switch"], scoring: "keyed" },
      accessibleEquivalent: { modes: ["tap", "switch"] },
    },
  } as unknown as ClientStep;
  const saveDraft = vi.fn(async () => ({ kind: "saved" as const, revision: 4 }));
  const onAnswer = vi.fn(async () => null);
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <AACTargetProvider enabled={scan} inputMethod="switch_1" autoScan scanDelayMs={100}>
        <AACScanRoot>
          <GeneratedStudioWorkspace
            step={step} task={task} planVersion={2} revision={3}
            responseMethod={scan ? "switch" : "tap"} saveDraft={saveDraft} onAnswer={onAnswer}
            freshTransfer={false} awaitingNext={disabled} onExit={vi.fn()}
            saved={saved && {
              contract: "aivo.studio-response.v1", taskId: task.taskId, version: task.version, revision: 3,
              response: { action: "mark", selectedIds: saved },
            }}
          />
        </AACScanRoot>
      </AACTargetProvider>
    </NextIntlClientProvider>,
  );
  return { saveDraft, onAnswer };
}

afterEach(() => { cleanup(); vi.useRealTimers(); });

const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const phrase = (i: number) => button(passage[i]!);

it("answers with the original phrase IDs in reading order after a keyboard start and end", async () => {
  const user = userEvent.setup();
  const { onAnswer, saveDraft } = await mount();
  const group = screen.getByRole("group", { name: prompt });
  expect(group.dir).toBe("auto");
  expect(within(group).getAllByRole("button").map(b => b.textContent)).toEqual(passage);
  expect(button("Send").disabled).toBe(true);
  phrase(0).focus();
  await user.keyboard(" ");
  expect(phrase(0).getAttribute("aria-current")).toBe("step");
  expect(button("Send").disabled).toBe(true);
  await user.keyboard("{ArrowRight}");
  expect(document.activeElement).toBe(phrase(1));
  await user.keyboard("{Enter}");
  expect(phrase(0).getAttribute("aria-pressed")).toBe("true");
  expect(phrase(1).getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByRole("status").textContent).toContain("Marked 2 of 6");
  await user.click(button("Send"));
  const response = { action: "mark", selectedIds: ["p-z", "p-a"] };
  expect(saveDraft).toHaveBeenCalledWith(expect.objectContaining({ studio: expect.objectContaining({ response }) }));
  expect(onAnswer).toHaveBeenCalledWith({}, "tap", expect.objectContaining({
    studio: expect.objectContaining({ response, baseRevision: 4 }),
  }));
});

it("cancels an unfinished range, replaces overlapping highlights and undoes a range", async () => {
  const { onAnswer } = await mount();
  fireEvent.click(phrase(2));
  fireEvent.click(phrase(2));
  expect(button("Send").disabled).toBe(true);
  fireEvent.click(phrase(4));
  fireEvent.click(phrase(2));
  expect(phrase(3).getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(phrase(0));
  expect(button("Send").disabled).toBe(true);
  fireEvent.click(button("Cancel"));
  expect(button("Send").disabled).toBe(false);
  fireEvent.click(phrase(3));
  fireEvent.click(phrase(5));
  expect(phrase(2).getAttribute("aria-pressed")).toBe("false");
  fireEvent.click(phrase(0));
  fireEvent.click(phrase(1));
  fireEvent.click(button("Undo"));
  expect(phrase(0).getAttribute("aria-pressed")).toBe("false");
  await act(async () => { fireEvent.click(button("Send")); });
  expect(onAnswer).toHaveBeenCalledWith({}, "tap", expect.objectContaining({
    studio: expect.objectContaining({ response: { action: "mark", selectedIds: ["p-b", "p-x", "p-f"] } }),
  }));
});

it("scans both ends, undo and send with the real one-switch scanner", async () => {
  vi.useFakeTimers();
  const { onAnswer } = await mount({ scan: true });
  async function activate(target: HTMLElement) {
    for (let i = 0; document.activeElement !== target && i < 40; i++) {
      await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    }
    expect(document.activeElement).toBe(target);
    expect(target.getAttribute("data-aac-highlighted")).toBe("true");
    await act(async () => { fireEvent.keyDown(window, { key: " " }); });
  }
  await activate(phrase(3));
  await activate(phrase(5));
  await activate(button("Undo"));
  expect(button("Send").disabled).toBe(true);
  await activate(phrase(0));
  await activate(phrase(1));
  await activate(button("Send"));
  expect(onAnswer).toHaveBeenCalledWith({}, "switch", expect.objectContaining({
    studio: expect.objectContaining({ response: { action: "mark", selectedIds: ["p-z", "p-a"] } }),
  }));
});

it("restores saved ranges without committing a pending edit on Escape", async () => {
  const { onAnswer, saveDraft } = await mount({ saved: ["p-z", "p-a", "p-x", "p-f"] });
  expect(phrase(1).getAttribute("aria-pressed")).toBe("true");
  expect(phrase(3).getAttribute("aria-pressed")).toBe("false");
  fireEvent.click(phrase(2));
  fireEvent.keyDown(phrase(2), { key: "Escape" });
  fireEvent.click(button("Undo"));
  expect(phrase(5).getAttribute("aria-pressed")).toBe("false");
  expect(phrase(0).getAttribute("aria-pressed")).toBe("true");
  expect(onAnswer).not.toHaveBeenCalled();
  expect(saveDraft).not.toHaveBeenCalled();
});

it("keeps repeated phrases distinguishable and all buttons locked after Send", async () => {
  const { onAnswer } = await mount({ saved: ["p-z", "p-a"], disabled: true, labels: ["echo", "echo", "again"] });
  expect(button("1. echo").disabled).toBe(true);
  expect(button("2. echo").disabled).toBe(true);
  expect(button("Undo").disabled).toBe(true);
  fireEvent.click(button("1. echo"));
  expect(onAnswer).not.toHaveBeenCalled();
});
