// @vitest-environment jsdom
import * as React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AACScanRoot, AACTargetProvider } from "@aivo/aac-bridge";
import type { ClientStep, LearnerWork } from "@aivo/lesson-shell/client";
import { StepActivity, type StepActivityProps } from "./StepActivity";
import { GeneratedActivityWorkspace } from "./GeneratedActivityWorkspace";
import { GeneratedStudioWorkspace } from "./GeneratedStudioWorkspace";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

const modes = ["tap", "aac", "switch", "look", "partner"];
const communication = ["type", "aac", "switch", "look", "partner"];

function stepFor(kind: "order" | "manipulate" | "speak" | "ink" | "mcq", studio = false): ClientStep {
  const text = kind === "speak" || kind === "ink";
  const order = kind === "order";
  const choice = kind === "mcq";
  const id = "work-" + kind;
  const items = [{ t: "First label" }, { t: "Second label" }];
  const part = text ? { kind: "typed_step", id: "frame-1", text: kind === "ink" ? "" : "I think" } :
    choice ? { kind: "selection", id: "pick", surfaceId: id, ids: [] } :
    { kind: "placement", id: "place", surfaceId: id, operations: order ? [{ kind: "order", objectIds: ["item:0", "item:1"] }] : [] };
  return {
    id, kind, prompt: "Show your thinking",
    ...(order ? { items } : choice ? { choices: items } : {}),
    ...(kind === "manipulate" && { scene: { primitive: "manipulate", variant: "bin",
      sources: [{ label: "A" }, { label: "B" }], zones: [{ label: "Red" }, { label: "Blue" }] } }),
    activity: {
      starter: { parts: [part] },
      responseBinding: { carrier: kind, surfaceId: id, modes: text ? communication : modes,
        preferredMode: "switch", scoring: text ? "unscored" : "keyed", skip: text },
      accessibleEquivalent: { form: kind === "ink" ? "describe" : text ? "complete_frame" : "choose_per_item",
        modes: text ? communication : modes, prompt: kind === "ink" ? "Describe your picture" : null },
    },
    ...(studio && { studioTask: { contract: "aivo.studio-task.v1", taskId: id, version: 1,
      action: order ? "order" : kind === "manipulate" ? "board" : choice ? "mark" : kind === "ink" ? "sketch" : "compose",
      title: "Practice", subject: "math", gradeLabel: "K", goal: "Show your work", stimulus: [], prompt: "Show your thinking",
      feedbackCue: "Keep going", options: kind === "ink" ? [] : kind === "manipulate"
        ? [{ id: "piece:aabbccdd", label: "A" }, { id: "piece:11223344", label: "B" }]
        : items.map((item, index) => ({ id: (order ? "item:" : choice ? "option:" : "frame-") + index, label: item.t })),
      ...(kind === "manipulate" && { board: { rows: 2, cols: 2,
        groups: [{ id: "group:0", col: 0, label: "Red" }, { id: "group:1", col: 1, label: "Blue" }] } }),
    } }),
  } as unknown as ClientStep;
}

function mount(step: ClientStep, work?: LearnerWork) {
  const saveDraft = vi.fn(async () => ({ kind: "saved" as const, revision: 8 }));
  const onAnswer = vi.fn(async (..._args: unknown[]) => null);
  const props = { step, work, revision: 7, planVersion: 3, saveDraft, onAnswer, awaitingNext: false,
    onExit: vi.fn(), responseMethod: "switch" as const };
  render(<AACTargetProvider enabled inputMethod="switch_1" autoScan scanDelayMs={100}>
    <AACScanRoot>{step.studioTask
      ? <GeneratedStudioWorkspace {...props} task={step.studioTask} freshTransfer={false} />
      : <GeneratedActivityWorkspace {...props} />}
    </AACScanRoot>
  </AACTargetProvider>);
  return { onAnswer, saveDraft };
}

// Drive the real one-switch timer and Space key. A clickable but unregistered
// tile or send control will never receive focus and fails here.
async function activate(target: HTMLElement) {
  for (let i = 0; document.activeElement !== target && i < 120; i++) {
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
  }
  expect(document.activeElement).toBe(target);
  expect(target.getAttribute("data-aac-highlighted")).toBe("true");
  await act(async () => { window.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true })); });
}

const send = () => screen.getByRole("button", { name: "send" }) as HTMLButtonElement;
const group = (piece: string, label: string) =>
  within(screen.getByRole("radiogroup", { name: piece })).getByRole("radio", { name: label });

for (const studio of [false, true]) {
  const path = studio ? "Studio" : "learner-work";
  it.each([
    ["prek2", 48, 72],
    ["g35", null, 64],
    ["g68", 48, 64],
    ["g912", 44, 64],
    ["g912", 96, 96],
    [null, null, 72],
  ] as const)(path + " sizes controls for register %s and personal minimum %s", (learnerAgeBand, minTargetPx, expected) => {
    const step = stepFor("mcq", studio);
    const props = {
      step,
      lesson: { steps: [step] },
      learnerAgeBand,
      minTargetPx,
      generatedTask: { planVersion: 1, revision: 0, saveDraft: vi.fn() },
      awaitingNext: false,
      onAnswer: vi.fn(),
      onExit: vi.fn(),
    } as unknown as StepActivityProps;
    // Vitest does not load side-effect CSS. Apply the shipping selectors to
    // the real controls here. L2-6 measures their resolved boxes in Chromium.
    const css = readFileSync(resolve(__dirname, "GeneratedAccessControls.css"), "utf8");
    render(<><style>{css}</style><StepActivity {...props} /></>);
    const root = screen.getByTestId(studio ? "generated-studio-workspace" : "generated-activity-workspace");
    expect(root.style.getPropertyValue("--generated-target")).toBe(expected + "px");
    const choice = within(root).getByRole(studio ? "checkbox" : "button", { name: "First label" });
    const hitArea = studio ? choice.closest("label")! : choice;
    for (const control of [hitArea, send()]) {
      const style = getComputedStyle(control);
      expect(style.minBlockSize).toBe("var(--generated-control-size)");
      expect(style.minInlineSize).toBe("var(--generated-control-size)");
    }
    expect(getComputedStyle(root).getPropertyValue("--generated-control-size")).toContain("var(--generated-target)");
    expect(props.onAnswer).not.toHaveBeenCalled();
  });

  it(path + " requires an actual sequence and keeps the served item order on the wire", async () => {
    const { onAnswer } = mount(stepFor("order", studio));
    expect(send().disabled).toBe(true);
    await activate(screen.getByRole("button", { name: "Second label" }));
    expect(send().disabled).toBe(true);
    await activate(screen.getByRole("button", { name: "First label" }));
    await activate(send());
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledWith(studio ? {} : { order: [1, 0] }, "switch", studio
      ? expect.objectContaining({ studio: expect.objectContaining({ response: { action: "order", orderedIds: ["item:1", "item:0"] } }) })
      : expect.objectContaining({ work: expect.objectContaining({ value: expect.objectContaining({
          parts: [expect.objectContaining({ operations: [{ kind: "order", objectIds: ["item:1", "item:0"] }] })],
        }) }) }));
  });

  it(path + " assigns every source, including revisions, without revealing matches", async () => {
    const { onAnswer } = mount(stepFor("manipulate", studio));
    await activate(group("A", "Red"));
    expect(send().disabled).toBe(true);
    await activate(group("A", "Blue"));
    await activate(group("B", "Red"));
    await activate(send());
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledWith(studio ? {} : { sceneResponse: { placements: [1, 0] } }, "switch",
      studio ? expect.objectContaining({ studio: expect.objectContaining({ response: { action: "board", placements: [
        { pieceId: "piece:aabbccdd", col: 1, row: 0 }, { pieceId: "piece:11223344", col: 0, row: 0 },
      ] } }) }) : expect.objectContaining({ work: expect.objectContaining({ value: expect.objectContaining({
        parts: [expect.objectContaining({ operations: [
          { kind: "place", objectId: "source:0", targetId: "zone:1" },
          { kind: "place", objectId: "source:1", targetId: "zone:0" },
        ] })],
      }) }) }));
  });

  it.each(["speak", "ink"] as const)(path + " supports a %s response using only symbols and one switch", async kind => {
    const { onAnswer } = mount(stepFor(kind, studio));
    expect(send().disabled).toBe(true);
    const board = screen.getAllByRole("group", { name: "Communication symbols" })[0]!;
    const tiles = board.querySelectorAll<HTMLButtonElement>("[data-aac-symbol-id]");
    expect(tiles.length).toBeGreaterThan(1);
    await activate(tiles[0]!);
    await activate(tiles[1]!);
    await activate(send());
    expect(onAnswer).toHaveBeenCalledTimes(1);
    const [response, mode, opts] = onAnswer.mock.calls[0]!;
    expect(response).toEqual({});
    expect(mode).toBe("switch");
    for (const tile of [tiles[0]!, tiles[1]!]) expect(JSON.stringify(opts)).toContain(tile.getAttribute("data-aac-spoken-label"));
  });
}

it("preserves ordinary pointer controls and maps choice and restored work to the served positions", async () => {
  const { onAnswer } = mount(stepFor("mcq"));
  fireEvent.click(screen.getByRole("button", { name: "Second label" }));
  await act(async () => { fireEvent.click(send()); });
  expect(onAnswer).toHaveBeenCalledWith({ choiceIndex: 1 }, "switch", expect.objectContaining({
    work: expect.objectContaining({ value: expect.objectContaining({ parts: [expect.objectContaining({ ids: ["option:1"] })] }) }),
  }));
});
