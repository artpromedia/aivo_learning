// @vitest-environment jsdom
import * as React from "react";
import { AACScanRoot, AACTargetProvider } from "@aivo/aac-bridge";
import type { ClientStep, ClientStudioTask } from "@aivo/lesson-shell/client";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { loadCatalog } from "@/i18n/catalog";
import { GeneratedActivityWorkspace } from "./GeneratedActivityWorkspace";
import { GeneratedStudioWorkspace } from "./GeneratedStudioWorkspace";

let messages: Awaited<ReturnType<typeof loadCatalog>>;
beforeAll(async () => { messages = await loadCatalog("en"); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

const examples = [
  ["place-on-a-line", "Place the marker", "Half", "0", "½"],
  ["split-into-parts", "Cut the whole", "Cut", "¼", "½"],
  ["highlight-in-passage", "Highlight the evidence", "Evidence", "A blue sky.", "We saw a bird."],
  ["find-on-map", "Place the pin", "Gate", "A1", "A2"],
  ["fix-the-bug", "Replace a command", "Up", "Move down", "Move left"],
  ["test-and-improve", "Fit the support", "Beam", "Left mount", "Right mount"],
  ["share-out", "Share the pieces", "Piece", "Kai", "Mina"],
] as const;

function mount(example: (typeof examples)[number], opts: {
  scan?: boolean; studio?: ClientStudioTask; second?: string; locked?: boolean;
} = {}) {
  const [id, prompt, label, first, last] = example;
  const modes = [opts.scan ? "switch" : "tap"];
  const step = {
    id: "s5", kind: "manipulate", prompt,
    scene: {
      sources: [label, ...(opts.second ? [opts.second] : [])].map(label => ({ label })),
      zones: [{ label: first }, { label: last }],
    },
    activity: {
      contractVersion: "generated-activity/v1", template: { id, version: 1 },
      starter: { parts: [{ id: "pieces", kind: "placement", operations: [] }] },
      accessibleEquivalent: { form: "choose_per_item", modes },
      responseBinding: { carrier: "manipulate", surfaceId: "s5:scene", modes, scoring: "keyed" },
    },
    studioTask: opts.studio,
  } as unknown as ClientStep;
  const saveDraft = vi.fn(async () => ({ kind: "saved" as const, revision: 6 }));
  const onAnswer = vi.fn(async (..._args: unknown[]) => null);
  const props = { step, revision: 5, planVersion: 7, saveDraft, onAnswer, awaitingNext: !!opts.locked, onExit: vi.fn() };
  const node = opts.studio
    ? <GeneratedStudioWorkspace {...props} task={opts.studio} freshTransfer={false} />
    : <GeneratedActivityWorkspace {...props} />;
  render(<NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
    {opts.scan ? <AACTargetProvider enabled inputMethod="switch_1" autoScan scanDelayMs={100}>
      <AACScanRoot>{node}</AACScanRoot>
    </AACTargetProvider> : node}
  </NextIntlClientProvider>);
  return { onAnswer, saveDraft };
}

const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
async function scanTo(node: HTMLElement) {
  for (let i = 0; document.activeElement !== node && i < 60; i++) {
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
  }
  expect(node.getAttribute("data-aac-highlighted")).toBe("true");
  await act(async () => { window.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true })); });
}

describe.each(examples)("D7 %s", (id, prompt, label, first, last) => {
  const example = examples.find(row => row[0] === id)!;
  it("names both controls and sends the chosen destination and draft revision by keyboard", async () => {
    const user = userEvent.setup();
    const { onAnswer, saveDraft } = mount(example);
    expect(button("Send").disabled).toBe(true);
    expect(screen.getByRole("group", { name: prompt })).toBeTruthy();
    button(label).focus();
    await user.keyboard(" ");
    expect(document.activeElement).toBe(button(first));
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(button(last));
    await user.keyboard("{Enter}");
    expect(button(last).getAttribute("aria-pressed")).toBe("true");
    expect(onAnswer).not.toHaveBeenCalled();
    button("Send").focus();
    await user.keyboard("{Enter}");
    expect(saveDraft).toHaveBeenCalledWith(expect.objectContaining({ baseRevision: 5, stepId: "s5" }));
    expect(onAnswer).toHaveBeenCalledWith({ sceneResponse: { placements: [1] } }, "tap", {
      work: { binding: { planVersion: 7 }, baseRevision: 6, value: expect.objectContaining({
        parts: [{ kind: "placement", id: "pieces", surfaceId: "s5:scene",
          operations: [{ kind: "place", objectId: "source:0", targetId: "zone:1" }] }],
      }) },
    });
  });
  it("can revise and submit the exact same answer using a single switch", async () => {
    vi.useFakeTimers();
    const { onAnswer } = mount(example, { scan: true });
    await scanTo(button(label));
    await scanTo(button(first));
    await scanTo(button(last));
    await scanTo(button("Send"));
    expect(onAnswer).toHaveBeenCalledWith({ sceneResponse: { placements: [1] } }, "switch", expect.anything());
  });
  it("locks editing while the verdict is showing", () => {
    mount(example, { locked: true });
    expect(button(label).disabled).toBe(true);
    expect(button(last).disabled).toBe(true);
  });
});

it("allows shared ticks and requires an explicit placement for every marker", async () => {
  const user = userEvent.setup();
  const { onAnswer } = mount(examples[0], { second: "Two fourths" });
  await user.click(button("Half"));
  await user.click(button("½"));
  expect(button("Send").disabled).toBe(true);
  await user.click(button("Two fourths"));
  await user.click(button("½"));
  await user.click(button("Send"));
  expect(onAnswer).toHaveBeenCalledWith({ sceneResponse: { placements: [1, 1] } }, "tap", expect.anything());
});

it("keeps named Studio groups and opaque piece IDs in their original column order", async () => {
  const user = userEvent.setup();
  const { onAnswer } = mount(examples[6], { studio: {
    contract: "aivo.studio-task.v2", taskId: "share-out.s5.abcd", version: 1, action: "board",
    subject: "math", title: "Work", goal: "Share", stimulus: ["One whole"], prompt: "Share the pieces",
    options: [{ id: "piece:9", label: "Slice" }], feedbackCue: "Share", evidence: "review",
    board: { rows: 1, cols: 2, groups: [{ id: "a", label: "Mina", col: 1 }, { id: "b", label: "Kai", col: 0 }] },
  } });
  expect(screen.getByText("One whole")).toBeTruthy();
  await user.click(button("Slice"));
  await user.click(button("Mina"));
  await user.click(button("Send"));
  expect(onAnswer).toHaveBeenCalledWith({}, "tap", expect.objectContaining({
    studio: expect.objectContaining({ baseRevision: 6, response: { action: "board", placements: [{ pieceId: "piece:9", col: 1, row: 0 }] } }),
  }));
});

it("preserves row and column for a non-default map grid and never wraps on arrow keys", async () => {
  const user = userEvent.setup();
  const { onAnswer } = mount(examples[3], { studio: {
    contract: "aivo.studio-task.v2", taskId: "find-on-map.s5.abc", version: 1, action: "board",
    subject: "geography", title: "Map", goal: "Find", stimulus: [], prompt: "Place the pin",
    options: [{ id: "piece:z", label: "Station" }], feedbackCue: "Find", evidence: "review",
    board: { rows: 3, cols: 3 },
  } });
  await user.click(button("Station"));
  await user.keyboard("{ArrowLeft}{ArrowUp}{ArrowDown}{ArrowRight}{ArrowRight}{ArrowRight}");
  expect(document.activeElement).toBe(button("C2"));
  await user.keyboard("{Enter}");
  await user.click(button("Send"));
  expect(onAnswer).toHaveBeenCalledWith({}, "tap", expect.objectContaining({
    studio: expect.objectContaining({ response: { action: "board", placements: [{ pieceId: "piece:z", col: 2, row: 1 }] } }),
  }));
});

it("can remove a cut and does not count one boundary twice", async () => {
  const user = userEvent.setup();
  mount(examples[1], { second: "Next cut" });
  await user.click(button("Cut"));
  await user.click(button("¼"));
  await user.click(button("Next cut"));
  await user.click(button("½"));
  expect(button("Send").disabled).toBe(false);
  await user.click(button("½"));
  expect(button("Send").disabled).toBe(true);
  await user.click(button("¼"));
  expect(button("Send").disabled).toBe(true);
});

it("compares the learner's two builds without inventing a test result", async () => {
  const user = userEvent.setup();
  const { onAnswer } = mount(examples[5]);
  await user.click(button("Beam"));
  await user.click(button("Left mount"));
  await user.click(button("Test"));
  await user.click(button("Right mount"));
  await user.click(button("Test"));
  expect(screen.getByRole("status").textContent).toContain("Left mount");
  expect(screen.getByRole("status").textContent).toContain("Right mount");
  expect(onAnswer).not.toHaveBeenCalled();
});

it("keeps both ends of a physical scale reachable and fully focused in RTL", async () => {
  const user = userEvent.setup();
  mount(examples[0]);
  const first = button("0");
  const last = button("½");
  const frame = first.parentElement!.parentElement!;
  frame.parentElement!.dir = "rtl";
  expect(frame.dir).toBe("ltr");
  expect(first.disabled).toBe(true);
  frame.getBoundingClientRect = () => new DOMRect(24, 24, 342, 120);
  first.getBoundingClientRect = () => new DOMRect(32 - frame.scrollLeft, 40, 72, 72);
  last.getBoundingClientRect = () => new DOMRect(356 - frame.scrollLeft, 40, 72, 72);
  await user.click(button("Half"));
  await user.tab();
  expect(document.activeElement).toBe(last);
  expect(last.getBoundingClientRect().right + 6).toBeLessThanOrEqual(frame.getBoundingClientRect().right);
  await user.keyboard("{Home}");
  expect(first.getBoundingClientRect().left - 6).toBeGreaterThanOrEqual(frame.getBoundingClientRect().left);
});
