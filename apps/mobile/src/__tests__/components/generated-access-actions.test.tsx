import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ClientStep, LearnerWork, ResponseMethod } from "@aivo/lesson-shell/client";
import { StepActivity, type StepActivityProps } from "../../components/lessonShell";
import { SwitchScanProvider } from "../../components/SwitchScan";
import { tutor } from "./band-native-test-utils";

jest.mock("@mobile/learnerProfile", () => ({
  useLearnerProfile: () => ({ scanning: true, audioFirst: false, scanDelayMs: 60_000 }),
}));

type Kind = "order" | "manipulate" | "ink" | "speak" | "mcq";

function activity(kind: Kind, studio = false, variant = "bin"): ClientStep {
  const isText = kind === "ink" || kind === "speak";
  const form = kind === "ink" ? "describe" : kind === "speak" ? "complete_frame" :
    kind === "mcq" ? "same_controls" : "choose_per_item";
  const id = `step-${kind}`;
  const surfaceId = `${id}:surface`;
  const starter = isText
    ? { kind: "typed_step", id: kind === "ink" ? "caption" : "frame-1", text: kind === "ink" ? "" : "I chose" }
    : kind === "mcq" ? { kind: "selection", id: "pick", surfaceId, ids: [] }
    : { kind: "placement", id: kind === "order" ? "order" : "place", surfaceId,
        operations: kind === "order" ? [{ kind: "order", objectIds: ["item:0", "item:1"] }] : [] };
  const action = kind === "ink" ? "sketch" : kind === "speak" ? "compose" : kind === "order" ? "order" : "board";
  return {
    id, kind, objectiveRole: "target", prompt: "Show your thinking",
    ...(kind === "order" ? { items: [{ t: "Rain" }, { t: "Cloud" }] } : {}),
    ...(kind === "mcq" ? { choices: [{ t: "Rain" }, { t: "Cloud" }] } : {}),
    ...(kind === "manipulate" ? { scene: {
      primitive: "manipulate", variant, answer: { kind: "placement" },
      sources: [{ label: "Rain" }, { label: "Cloud" }], zones: [{ label: "Sky" }, { label: "Ground" }],
    } } : {}),
    activity: {
      task: { maxResponseChars: isText ? 200 : 0 },
      accessibleEquivalent: { form, modes: [isText ? "type" : "tap", "aac", "switch", "partner", "look"], preferredMode: null,
        prompt: kind === "ink" ? "Tell us what it would look like." : null },
      starter: { contractVersion: "learner-work/v1", parts: [starter] },
      responseBinding: { surfaceId, carrier: kind, partKinds: [starter.kind],
        modes: kind === "ink" ? ["draw", "pen"] : kind === "speak" ? ["voice", "type", "tap"] : ["tap"],
        preferredMode: null, scoring: isText ? "unscored" : "keyed", skip: isText },
    },
    ...(studio ? { studioTask: {
      contract: "aivo.studio-task.v2", taskId: `task-${kind}`, version: 1, subject: "science",
      title: "Clouds", goal: "Explore weather", stimulus: [], action, prompt: "Show your thinking",
      feedbackCue: "Try again", evidence: "review",
      options: kind === "ink" ? [] : kind === "speak" ? [{ id: "frame-1", label: "I chose" }] :
        ["Rain", "Cloud"].map((label, index) => ({ label, id: kind === "order" ? `item:${index}` : `piece:${index}` })),
      ...(kind === "manipulate" ? { board: { cols: 2, rows: 2, groups: [
        { id: "sky", col: 0, label: "Sky" }, { id: "ground", col: 1, label: "Ground" },
      ] } } : {}),
    } } : {}),
  } as unknown as ClientStep;
}

function setup(step: ClientStep, method: ResponseMethod, work?: LearnerWork) {
  const onAnswer = jest.fn(async (..._args: unknown[]) => null);
  const saveDraft = jest.fn(async (..._args: unknown[]) => ({ kind: "saved" as const, revision: 8 }));
  const props = { step, lesson: { id: "lesson", steps: [step] }, tutor, renderProfile: null, phase: "practice",
    responseMethod: method, awaitingNext: false, onAnswer, onNext: jest.fn(), onExit: jest.fn(), onVoiceUnsupported: jest.fn(),
    generatedTask: { planVersion: 4, revision: 7, saveDraft, work },
  } as unknown as StepActivityProps;
  const page = render(<SwitchScanProvider><StepActivity {...props} /></SwitchScanProvider>);
  return { page, props, onAnswer, saveDraft };
}

function activate(id: string) {
  const target = screen.getByTestId(id);
  expect(target.props.accessibilityActions).toEqual([{ name: "activate" }]);
  fireEvent(target, "accessibilityAction", { nativeEvent: { actionName: "activate" } });
}

it.each(["bin", "tile"])("assigns every %s source through scan controls in served source order", async (variant) => {
  const { onAnswer, saveDraft } = setup(activity("manipulate", false, variant), "switch");
  expect(screen.getByTestId("activity-send")).toBeDisabled();
  activate("activity-place-1-0");
  expect(screen.getByTestId("activity-send")).toBeDisabled();
  activate("activity-place-0-1");
  activate("activity-send");
  await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
  const operations = [
    { kind: "place", objectId: "source:0", targetId: "zone:1" },
    { kind: "place", objectId: "source:1", targetId: "zone:0" },
  ];
  expect(saveDraft.mock.calls[0][0]).toMatchObject({ work: { responseMode: "switch", parts: [{ operations }] } });
  expect(onAnswer.mock.calls[0]).toMatchObject([{ sceneResponse: { placements: [1, 0] } }, "switch",
    { work: { baseRevision: 8, value: { parts: [{ operations }] } } }]);
});

it("never auto-submits the starter order and supports an AAC sequence without dragging", async () => {
  const { onAnswer } = setup(activity("order"), "aac");
  expect(screen.getByTestId("activity-send")).toBeDisabled();
  activate("activity-order-1");
  expect(screen.getByTestId("activity-send")).toBeDisabled();
  activate("activity-order-0");
  activate("activity-send");
  await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
  expect(onAnswer.mock.calls[0]).toMatchObject([{ order: [1, 0] }, "aac",
    { work: { value: { parts: [{ operations: [{ kind: "order", objectIds: ["item:1", "item:0"] }] }] } } }]);
});

it("restores a partial placement before completing it with a partner", async () => {
  const { onAnswer } = setup(activity("manipulate"), "partner", {
    contractVersion: "learner-work/v1", responseMode: "partner", disposition: "response", stimulus: null,
    parts: [{ kind: "placement", surfaceId: "step-manipulate:surface", id: "place",
      operations: [{ kind: "place", objectId: "source:0", targetId: "zone:1" }] }],
  });
  expect(screen.getByTestId("activity-place-0-1").props.accessibilityState.selected).toBe(true);
  activate("activity-place-1-0");
  activate("activity-send");
  await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
  expect(onAnswer.mock.calls[0].slice(0, 2)).toEqual([{ sceneResponse: { placements: [1, 0] } }, "partner"]);
});

it("submits the selected option index alongside its saved work through eye gaze", async () => {
  const { onAnswer } = setup(activity("mcq"), "look");
  activate("activity-choice-1");
  activate("activity-send");
  await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
  expect(onAnswer.mock.calls[0]).toMatchObject([{ choiceIndex: 1 }, "look",
    { work: { value: { parts: [{ ids: ["option:1"] }] } } }]);
});

it.each(["speak", "ink"] as const)("completes the %s equivalent without typing, voice or ink", async (kind) => {
  const { onAnswer } = setup(activity(kind), "switch");
  expect(screen.getByTestId("activity-send")).toBeDisabled();
  activate("studio-symbol-want");
  activate("activity-send");
  await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
  expect(onAnswer.mock.calls[0]).toMatchObject([{}, "switch",
    { work: { value: { responseMode: "switch", parts: [{ kind: "typed_step", text: expect.stringMatching(/want/i) }] } } }]);
});

it.each(["speak", "ink"] as const)("allows symbol-only Studio %s work to reach the existing answer contract", async (kind) => {
  const { onAnswer } = setup(activity(kind, true), "aac");
  activate("studio-symbol-want");
  activate("studio-send");
  await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
  const response = kind === "ink" ? { action: "sketch", strokeCount: 0, description: expect.stringMatching(/want/i) }
    : { action: "compose", inputMode: "aac", fields: { "frame-1": expect.stringMatching(/want/i) } };
  expect(onAnswer.mock.calls[0]).toMatchObject([{}, "aac", { studio: { response, baseRevision: 8 } }]);
});

it("keeps grouped Studio piece identifiers and the switch method in the saved draft", async () => {
  const { onAnswer, saveDraft } = setup(activity("manipulate", true), "switch");
  expect(screen.getByLabelText("Rain: Ground")).toBeTruthy();
  activate("grouped-board-piece:1-sky");
  activate("grouped-board-piece:0-ground");
  activate("studio-send");
  await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
  expect(saveDraft.mock.calls[0][0]).toMatchObject({ studio: { inputMode: "switch" } });
  expect(onAnswer.mock.calls[0]).toMatchObject([{}, "switch", { studio: { response: { action: "board",
    placements: [{ pieceId: "piece:0", col: 1, row: 0 }, { pieceId: "piece:1", col: 0, row: 0 }] } } }]);
});

it("lets switch users build a complete Studio order before sending", async () => {
  const { onAnswer, saveDraft } = setup(activity("order", true), "switch");
  activate("studio-tile-1");
  expect(screen.getByTestId("studio-send")).toBeDisabled();
  activate("studio-tile-0");
  activate("studio-send");
  await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
  expect(saveDraft.mock.calls[0][0]).toMatchObject({ studio: { inputMode: "switch" } });
  expect(onAnswer.mock.calls[0]).toMatchObject([{}, "switch",
    { studio: { response: { action: "order", orderedIds: ["item:1", "item:0"] } } }]);
});

it("can place and send using only the timed scan cycle and the single Select control", async () => {
  jest.useFakeTimers();
  try {
    const { onAnswer } = setup(activity("manipulate"), "switch");
    const select = (label: string) => {
      for (let i = 0; i < 16 && screen.getByTestId("switch-scan-current").props.accessibilityLabel !== label; i++) {
        React.act(() => { jest.advanceTimersByTime(60_000); });
      }
      expect(screen.getByTestId("switch-scan-current").props.accessibilityLabel).toBe(label);
      fireEvent.press(screen.getByTestId("switch-scan-select"));
    };
    select("Rain: Ground");
    select("Cloud: Sky");
    select("Send");
    await React.act(async () => { await Promise.resolve(); });
    expect(onAnswer.mock.calls[0].slice(0, 2)).toEqual([{ sceneResponse: { placements: [1, 0] } }, "switch"]);
  } finally {
    jest.useRealTimers();
  }
});

it("keeps an explicitly selected method identical on the draft and answer", async () => {
  const { saveDraft, onAnswer } = setup(activity("mcq"), "switch");
  fireEvent.press(screen.getByTestId("activity-mode-tap"));
  fireEvent.press(screen.getByTestId("activity-choice-1"));
  fireEvent.press(screen.getByTestId("activity-send"));
  await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
  expect(saveDraft.mock.calls[0][0]).toMatchObject({ work: { responseMode: "tap" } });
  expect(onAnswer.mock.calls[0][1]).toBe("tap");
});

it("cannot submit a placement from a previous step after a late save", async () => {
  const { props, page, onAnswer, saveDraft } = setup(activity("manipulate"), "switch");
  let resolve!: (result: { kind: "saved"; revision: number }) => void;
  saveDraft.mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
  activate("activity-place-0-1");
  activate("activity-place-1-0");
  activate("activity-send");
  await waitFor(() => expect(saveDraft).toHaveBeenCalled());
  page.rerender(<SwitchScanProvider><StepActivity {...props} step={activity("order")} /></SwitchScanProvider>);
  await React.act(async () => { resolve({ kind: "saved", revision: 8 }); });
  expect(onAnswer).not.toHaveBeenCalled();
  expect(screen.getByTestId("activity-send")).toBeDisabled();
});

it("uses a saved symbol phrase as editable work without including board history", async () => {
  const { onAnswer } = setup(activity("ink"), "aac", {
    contractVersion: "learner-work/v1", responseMode: "aac", disposition: "response", stimulus: null,
    parts: [{ kind: "typed_step", id: "caption", text: "I" }],
  });
  activate("studio-symbol-want");
  activate("activity-send");
  await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
  expect(onAnswer.mock.calls[0]).toMatchObject([{}, "aac", { work: { value: {
    parts: [{ kind: "typed_step", id: "caption", text: "I want" }],
  } } }]);
  expect(JSON.stringify(onAnswer.mock.calls[0])).not.toContain("aacSymbols");
});

it("preserves a long sentence frame when it is too long for optional symbol metadata", async () => {
  const step = activity("speak", true);
  const label = "Long frame ".repeat(12).trim();
  step.studioTask!.options[0]!.label = label;
  const { onAnswer } = setup(step, "aac");
  activate("studio-symbol-frame-1");
  activate("studio-symbol-want");
  activate("studio-send");
  await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
  expect(onAnswer.mock.calls[0][2]).toMatchObject({
    studio: { response: { action: "compose", fields: { "frame-1": label + " want" }, inputMode: "aac" } },
  });
  expect(JSON.stringify(onAnswer.mock.calls[0])).not.toContain("aacSymbols");
});
