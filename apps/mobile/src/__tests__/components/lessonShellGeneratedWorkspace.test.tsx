import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ReactTestInstance } from "react-test-renderer";
import { View } from "react-native";
import {
  STUDIO_TASK_CONTRACT,
  type AnswerResponse,
  type ClientStep,
  type StudioAction,
  type StudioTaskV1,
} from "@aivo/lesson-shell/client";
import { afterEach } from "@jest/globals";
import { FIXTURE_STUDIO_TASK_BUILD_THE_MODEL, FIXTURE_STUDIO_TASK_SORT_INTO_GROUPS } from "@aivo/ui-state-contracts";
import { SwitchScanProvider } from "../../components/SwitchScan";
import { StepActivity, type StepActivityProps } from "../../components/lessonShell";
import { tutor } from "./band-native-test-utils";

afterEach(() => jest.useRealTimers());

jest.mock("@mobile/i18n", () => ({
  useTranslations: () => (key: string, values?: { total?: number }) => ({
    send: "Send",
    revise: "Change my answer",
    independent: "Completed independently",
    supported: "Completed with support",
    savedWork: "Saved in your work",
    noScore: "This step does not change your score",
    responseModes: "Response method",
    yourWork: "Your work",
    skip: "Skip",
    exit: "Exit",
    useSaved: "Use saved",
    useMyLatest: "Use my latest",
    draftConflict: "This draft changed. Choose which work to keep.",
    startFresh: "Start fresh",
    changedStep: "This step changed — start it fresh.",
    unsupported: "This activity needs another way. Your work is saved.",
    starterUnsupported: "This starter needs another way to edit.",
    saving: "Saving…",
    getHint: "Get a hint",
    "mode.tap": "Tap",
    "mode.type": "Type",
    "mode.aac": "Symbols",
    "mode.ink": "Pen",
    "scanning": `scanning:${values?.total ?? 0}`,
    "scanNextA11y": "Next scan target",
    "selectA11y": "Select scan target",
    next: "Next",
    select: "Select",
  }[key] ?? key),
}));

jest.mock("@mobile/learnerProfile", () => ({
  useLearnerProfile: () => ({ scanning: true, audioFirst: false, scanDelayMs: 60_000 }),
}));

const taskOptions: Record<StudioAction, Array<{ id: string; label: string }>> = {
  mark: [{ id: "option:0", label: "One" }, { id: "option:1", label: "Two" }],
  order: [{ id: "item:0", label: "First" }, { id: "item:1", label: "Second" }],
  compose: [{ id: "frame-1", label: "Frame one" }],
  sketch: [],
  model: [{ id: "count", label: "Count" }],
  board: [{ id: "piece", label: "Piece" }],
  observe: [],
};

function taskFor(action: StudioAction, overrides: Partial<StudioTaskV1> = {}): StudioTaskV1 {
  return {
    contract: STUDIO_TASK_CONTRACT,
    taskId: `generated-${action}`,
    version: 1,
    subject: "math",
    gradeLabel: "K",
    title: "Practice",
    goal: "Show one way to solve it.",
    stimulus: ["A short story"],
    action,
    prompt: `Show your ${action} work.`,
    options: taskOptions[action],
    feedbackCue: "Keep trying.",
    evidence: "review",
    transfer: { taskId: "fresh-check", prompt: "Try a new example." },
    ...(action === "model" ? { model: { count: { min: 1, max: 5, step: 1 } } } : {}),
    ...(action === "board" ? { board: { cols: 6, rows: 4 } } : {}),
    ...overrides,
  };
}

function stepFor(action: StudioAction, id = `step-${action}`, taskOverrides: Partial<StudioTaskV1> = {}): ClientStep {
  const task = taskFor(action, taskOverrides);
  const mode = action === "compose" || action === "sketch" ? "type" : "tap";
  return {
    id,
    kind: "reflect",
    prompt: task.prompt,
    objectiveRole: "target",
    studioTask: task,
    activity: {
      accessibleEquivalent: { form: "same_controls", modes: [mode], preferredMode: null, prompt: null },
      starter: { contractVersion: "learner-work/v1", parts: [] },
      responseBinding: {
        surfaceId: `${id}:work`,
        carrier: "reflect",
        partKinds: ["typed_step"],
        modes: [mode],
        preferredMode: mode,
        keyboardOperable: true,
        scoring: "keyed",
        skip: false,
      },
    },
  } as unknown as ClientStep;
}

function activityStep(
  id: string,
  { skip = false, scoring = "keyed", starterText = "Start here." }: {
    skip?: boolean;
    scoring?: "keyed" | "unscored";
    starterText?: string;
  } = {},
): ClientStep {
  return {
    id,
    kind: "reflect",
    prompt: "Explain your thinking.",
    objectiveId: "objective-shared",
    objectiveRole: "target",
    activity: {
      accessibleEquivalent: { form: "same_controls", modes: ["type", "tap"], preferredMode: "type", prompt: null },
      starter: { contractVersion: "learner-work/v1", parts: [{ kind: "typed_step", id: "starter-line", text: starterText }] },
      responseBinding: {
        surfaceId: `${id}:work`,
        carrier: "reflect",
        partKinds: ["typed_step"],
        modes: ["type", "tap"],
        preferredMode: "type",
        keyboardOperable: true,
        scoring,
        skip,
      },
    },
  } as unknown as ClientStep;
}

function baseProps(step: ClientStep, overrides: Partial<StepActivityProps> = {}): StepActivityProps {
  const saveDraft = jest.fn(async () => ({ kind: "saved" as const, revision: 2 }));
  return {
    step,
    lesson: { id: "lesson-1", steps: [step] } as unknown as StepActivityProps["lesson"],
    renderProfile: null,
    tutor,
    phase: "practice",
    awaitingNext: false,
    onAnswer: jest.fn(async () => null),
    onNext: jest.fn(),
    onExit: jest.fn(),
    onVoiceUnsupported: jest.fn(),
    generatedTask: { planVersion: 7, revision: 1, saveDraft },
    ...overrides,
  } as StepActivityProps;
}

function saveDraftMock(props: StepActivityProps) {
  return props.generatedTask!.saveDraft as unknown as jest.Mock;
}

function answerMock(props: StepActivityProps) {
  return props.onAnswer as jest.Mock;
}

function keysDeep(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(keysDeep);
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, child]) => [key, ...keysDeep(child)]);
}

function activate(target: ReactTestInstance) {
  fireEvent(target, "accessibilityAction", { nativeEvent: { actionName: "activate" } });
}

describe("generated lesson workspaces mounted through native StepActivity", () => {
  it.each([
    ["mark", { action: "mark", selectedIds: ["option:0"] }, () => fireEvent.press(screen.getByRole("button", { name: "One" }))],
    ["order", { action: "order", orderedIds: ["item:0"] }, () => fireEvent.press(screen.getByRole("button", { name: "First" }))],
    ["compose", { action: "compose", fields: { "frame-1": "My answer" }, inputMode: "typed" }, () => fireEvent.changeText(screen.getByLabelText("Frame one"), "My answer")],
    ["sketch", { action: "sketch", strokeCount: 0, placements: [], description: "A line" }, () => fireEvent.changeText(screen.getByLabelText("Describe what you made, or direct the work in words"), "A line")],
  ] as const)("sends the exact %s draft then answer without display-only metadata", async (action, expected, edit) => {
    const step = stepFor(action);
    const props = baseProps(step);
    const screen = render(<StepActivity {...props} />);
    edit();
    await waitFor(() => expect(saveDraftMock(props)).toHaveBeenCalled());
    expect(saveDraftMock(props).mock.calls[0]?.[0]).toEqual({
      stepId: step.id,
      binding: { planVersion: 7 },
      baseRevision: 1,
      draft: {},
      studio: {
        contract: "aivo.studio-response.v1",
        taskId: `generated-${action}`,
        version: 1,
        response: expected,
        inputMode: action === "mark" || action === "order" ? "tap" : "type",
      },
    });
    activate(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(answerMock(props)).toHaveBeenCalledTimes(1));
    expect(answerMock(props)).toHaveBeenCalledWith({}, action === "mark" || action === "order" ? "tap" : "type", {
      studio: {
        contract: "aivo.studio-response.v1",
        taskId: `generated-${action}`,
        version: 1,
        baseRevision: 2,
        response: expected,
      },
    });
    const answer = {
      response: answerMock(props).mock.calls[0]?.[0],
      opts: answerMock(props).mock.calls[0]?.[2],
    };
    for (const body of [saveDraftMock(props).mock.calls[0]?.[0], answer]) {
      const keys = keysDeep(body);
      expect(keys).not.toContain("transfer");
      expect(keys).not.toContain("hintLevel");
      expect(keys).not.toContain("revisions");
      expect(keys.some((key) => key.startsWith("__"))).toBe(false);
    }
    screen.unmount();
  });

  it("retains the learner's work and offers both choices after draft_conflict", async () => {
    const step = stepFor("mark");
    const props = baseProps(step);
    props.generatedTask!.saveDraft = jest.fn(async () => ({ kind: "conflict" as const }));
    const screen = render(<StepActivity {...props} />);
    fireEvent.press(screen.getByRole("button", { name: "One" }));
    await waitFor(() => expect(screen.getByText("This draft changed. Choose which work to keep.")).toBeTruthy());
    expect(screen.getByRole("button", { name: "One" }).props.accessibilityState.selected).toBe(true);
    expect(screen.getByRole("button", { name: "Use my latest" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Use saved" })).toBeTruthy();
  });

  it("keeps activity work after draft_conflict and offers both choices", async () => {
    const props = baseProps(activityStep("activity-conflict"));
    props.generatedTask!.saveDraft = jest.fn(async () => ({ kind: "conflict" as const }));
    const screen = render(<StepActivity {...props} />);
    await waitFor(() => expect(screen.getByText("This draft changed. Choose which work to keep.")).toBeTruthy());
    expect(screen.getByLabelText("Your work").props.value).toBe("Start here.");
    expect(screen.getByRole("button", { name: "Use my latest" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Use saved" })).toBeTruthy();
  });

  it("resumes studio work and shows a changed-step conflict without discarding the work", () => {
    const step = stepFor("mark");
    const response = { action: "mark", selectedIds: ["option:1"] };
    const savedProps = baseProps(step, {
      generatedTask: {
        ...baseProps(step).generatedTask!,
        savedStudio: { taskId: "generated-mark", version: 1, revision: 4, response: response as never },
      },
    });
    const resumed = render(<StepActivity {...savedProps} />);
    expect(resumed.getByRole("button", { name: "Two" }).props.accessibilityState.selected).toBe(true);
    resumed.unmount();

    const changedProps = baseProps(step, {
      generatedTask: {
        ...baseProps(step).generatedTask!,
        conflict: true,
        work: {
          contractVersion: "learner-work/v1",
          disposition: "response",
          parts: [{ kind: "typed_step", id: "kept", text: "My saved work" }],
          stimulus: null,
        } as never,
      },
    });
    const changed = render(<StepActivity {...changedProps} />);
    expect(changed.getByText(/My saved work/)).toBeTruthy();
    expect(changed.getByRole("button", { name: "Exit" })).toBeTruthy();
    expect(changed.getByRole("button", { name: "Start fresh" }).props.accessibilityActions).toEqual([{ name: "activate" }]);
  });

  it("keeps not-yet feedback beside retained work and offers revision", async () => {
    const step = stepFor("mark");
    const props = baseProps(step, {
      generatedTask: {
        ...baseProps(step).generatedTask!,
        savedStudio: {
          taskId: "generated-mark",
          version: 1,
          revision: 3,
          response: { action: "mark", selectedIds: ["option:0"] } as never,
        },
      },
      hostVerdict: { attemptKey: "attempt-1", verdict: { feedback: "Not yet. Keep trying." } as AnswerResponse },
    });
    const screen = render(<StepActivity {...props} />);
    expect(screen.getByText("Not yet. Keep trying.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "One" }).props.accessibilityState.selected).toBe(true);
    activate(screen.getByRole("button", { name: "Change my answer" }));
    fireEvent.press(screen.getByRole("button", { name: "Two" }));
    expect(screen.getByRole("button", { name: "Two" }).props.accessibilityState.selected).toBe(true);
  });

  it("starts a transfer step with clean work", () => {
    const step = stepFor("mark");
    const prior = {
      ...stepFor("mark", "prior"),
      studioTask: taskFor("mark", { taskId: "prior-task", transfer: { taskId: "generated-mark", prompt: "New example." } }),
    } as ClientStep;
    const props = baseProps(step, {
      lesson: { id: "lesson-1", steps: [prior, step] } as unknown as StepActivityProps["lesson"],
      generatedTask: {
        ...baseProps(step).generatedTask!,
        savedStudio: {
          taskId: "generated-mark",
          version: 1,
          revision: 5,
          response: { action: "mark", selectedIds: ["option:0"] } as never,
        },
      },
    });
    const screen = render(<StepActivity {...props} />);
    expect(screen.getByRole("button", { name: "One" }).props.accessibilityState.selected).toBe(false);
  });

  it("distinguishes independent from supported work receipts", () => {
    const step = stepFor("mark");
    const independent = baseProps(step, {
      generatedTask: { ...baseProps(step).generatedTask!, workReceipt: { status: "independent" } },
    });
    const first = render(<StepActivity {...independent} />);
    expect(first.getByText("Completed independently")).toBeTruthy();
    first.unmount();

    const supported = baseProps(step, {
      generatedTask: { ...baseProps(step).generatedTask!, workReceipt: { status: "supported" } },
    });
    const second = render(<StepActivity {...supported} />);
    expect(second.getByText("Completed with support")).toBeTruthy();
  });

  it.each([
    ["model", { model: { count: { min: 1, max: 5 } }, response: { action: "model", values: { count: 3 } } }],
    ["board", { board: { cols: 3, rows: 2 }, response: { action: "board", placements: [] } }],
  ] as const)("keeps saved %s work and offers exit from the fallback", (_action, extra) => {
    const action = _action as StudioAction;
    const step = stepFor(action, `step-${action}`, extra);
    const props = baseProps(step, {
      generatedTask: {
        ...baseProps(step).generatedTask!,
        savedStudio: {
          taskId: `generated-${action}`,
          version: 1,
          revision: 2,
          response: extra.response as never,
        },
      },
    });
    const screen = render(<StepActivity {...props} />);
    expect(screen.getByText("This activity needs another way. Your work is saved.")).toBeTruthy();
    expect(screen.getByText("Saved in your work")).toBeTruthy();
    const exit = screen.getByRole("button", { name: "Exit" });
    expect(exit.props.accessibilityActions).toEqual([{ name: "activate" }]);
    activate(exit);
    expect(props.onExit).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["sort-into-groups", FIXTURE_STUDIO_TASK_SORT_INTO_GROUPS],
    ["build-the-model", FIXTURE_STUDIO_TASK_BUILD_THE_MODEL],
  ] as const)("places every %s piece in a named group and sends the board", async (_name, fixture) => {
    const step = stepFor("board", "step-grouped", fixture as unknown as Partial<StudioTaskV1>);
    const props = baseProps(step);
    const screen = render(<StepActivity {...props} />);
    expect(screen.queryByText("This activity needs another way. Your work is saved.")).toBeNull();
    expect(screen.getByTestId("generated-grouped-board-native")).toBeTruthy();
    const first = fixture.board.groups[0]!;
    const last = fixture.board.groups[fixture.board.groups.length - 1]!;
    const lastPiece = fixture.options[fixture.options.length - 1]!;
    for (const piece of fixture.options) {
      const group = piece.id === lastPiece.id ? last : first;
      fireEvent.press(screen.getByTestId(`grouped-board-${piece.id}-${group.id}`));
    }
    expect(screen.getByTestId(`grouped-board-${lastPiece.id}-${last.id}`).props.accessibilityState).toEqual(expect.objectContaining({ checked: true }));
    await waitFor(() => expect(saveDraftMock(props)).toHaveBeenCalled());
    activate(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(answerMock(props)).toHaveBeenCalledTimes(1));
    const response = (answerMock(props).mock.calls[0]?.[2] as { studio: { response: { action: string; placements: Array<{ pieceId: string; col: number; row: number }> } } }).studio.response;
    expect(response.action).toBe("board");
    expect(response.placements).toHaveLength(fixture.options.length);
    for (const placement of response.placements) {
      expect(placement.col).toBe(placement.pieceId === lastPiece.id ? last.col : first.col);
      expect(placement.row).toBeLessThan(fixture.board.rows);
    }
    screen.unmount();
  });

  it("opens a Kindergarten studio task in the studio, not the fallback", () => {
    const screen = render(<StepActivity {...baseProps(stepFor("mark", "step-k", { gradeLabel: "Kindergarten" }))} />);
    expect(screen.queryByText("This activity needs another way. Your work is saved.")).toBeNull();
    expect(screen.getByTestId("generated-studio-workspace-native")).toBeTruthy();
  });

  it("keeps activity starters editable, limits modes, and shows skip only when served", () => {
    const allowedStep = activityStep("activity-allowed", { skip: true, scoring: "unscored" });
    const allowedProps = baseProps(allowedStep);
    const allowed = render(<StepActivity {...allowedProps} />);
    const starter = allowed.getByLabelText("Your work");
    expect(starter.props.value).toBe("Start here.");
    fireEvent.changeText(starter, "Revised work");
    expect(allowed.getByLabelText("Your work").props.value).toBe("Revised work");
    expect(allowed.getByRole("button", { name: "Type" })).toBeTruthy();
    expect(allowed.getByRole("button", { name: "Tap" })).toBeTruthy();
    expect(allowed.queryByRole("button", { name: "Pen" })).toBeNull();
    expect(allowed.getByRole("button", { name: "Skip" })).toBeTruthy();
    expect(allowed.getByText("Saved in your work. This step does not change your score")).toBeTruthy();
    allowed.unmount();

    const noSkip = render(<StepActivity {...baseProps(activityStep("activity-no-skip", { skip: false }))} />);
    expect(noSkip.queryByRole("button", { name: "Skip" })).toBeNull();
  });

  it("edits supported starter parts and keeps unsupported parts read-only with fallback copy", () => {
    const step = activityStep("starter-parts");
    const parts = [
      { kind: "typed_step", id: "typed", text: "Typed work" },
      { kind: "edit", id: "edit", text: "Editable work" },
      { kind: "placement", id: "placement", surfaceId: "surface", operations: [] },
      { kind: "selection", id: "selection", surfaceId: "surface", ids: [] },
      { kind: "artifact", id: "artifact", artifact: { kind: "ink", scratchPadSessionId: "scratch", artifactId: "artifact", artifactRevision: 1 }, interpretation: { status: "unconfirmed", text: null } },
      { kind: "capture_denied", id: "denied", mode: "voice", reason: "permission_denied" },
      { kind: "observation", id: "observation", observerRole: "adult", status: "observed" },
    ];
    const props = baseProps(step, {
      generatedTask: {
        ...baseProps(step).generatedTask!,
        work: { contractVersion: "learner-work/v1", disposition: "response", parts, stimulus: null } as never,
      },
    });
    const screen = render(<StepActivity {...props} />);
    expect(screen.getAllByLabelText("Your work")).toHaveLength(2);
    expect(screen.getAllByText("This starter needs another way to edit.")).toHaveLength(5);
  });

  it("renders two presentations of the same objective and a reserve step", () => {
    const firstStep = activityStep("presentation-one");
    const secondStep = { ...activityStep("presentation-two"), prompt: "A second presentation." } as ClientStep;
    const firstProps = baseProps(firstStep);
    const secondProps = baseProps(secondStep);
    firstProps.lesson = { id: "lesson-1", steps: [firstStep, secondStep] } as unknown as StepActivityProps["lesson"];
    secondProps.lesson = firstProps.lesson;
    const both = render(<><StepActivity {...firstProps} /><StepActivity {...secondProps} /></>);
    expect(both.getByText("Explain your thinking.")).toBeTruthy();
    expect(both.getByText("A second presentation.")).toBeTruthy();
    expect(both.getAllByTestId("generated-activity-workspace-native")).toHaveLength(2);
    both.unmount();

    const reserve = { ...stepFor("mark"), serveState: "reserve" } as ClientStep;
    expect(render(<StepActivity {...baseProps(reserve)} />).getByTestId("generated-studio-workspace-native")).toBeTruthy();
  });

  it("sends only one answer on a double tap", async () => {
    const step = stepFor("mark");
    const props = baseProps(step);
    const screen = render(<StepActivity {...props} />);
    fireEvent.press(screen.getByRole("button", { name: "One" }));
    await waitFor(() => expect(saveDraftMock(props)).toHaveBeenCalled());
    const send = screen.getByRole("button", { name: "Send" });
    activate(send);
    activate(send);
    await waitFor(() => expect(answerMock(props)).toHaveBeenCalledTimes(1));
  });

  it("drops a late answer after the learner switches", async () => {
    const oldStep = stepFor("mark");
    let resolveAnswer!: (value: AnswerResponse) => void;
    const oldProps = baseProps(oldStep, {
      onAnswer: jest.fn(() => new Promise<AnswerResponse>((resolve) => { resolveAnswer = resolve; })),
    });
    const screen = render(<View><StepActivity key="learner-1" {...oldProps} /></View>);
    fireEvent.press(screen.getByRole("button", { name: "One" }));
    await waitFor(() => expect(saveDraftMock(oldProps)).toHaveBeenCalled());
    activate(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(answerMock(oldProps)).toHaveBeenCalledTimes(1));

    const nextProps = baseProps(stepFor("compose", "other-learner-step"));
    screen.rerender(<View><StepActivity key="learner-2" {...nextProps} /></View>);
    await React.act(async () => {
      resolveAnswer({ feedback: "Late answer from the previous learner." } as AnswerResponse);
    });
    expect(screen.queryByText("Late answer from the previous learner.")).toBeNull();
    expect(screen.getByTestId("generated-studio-workspace-native")).toBeTruthy();
  });

  it("makes every activity action reachable through ScanTarget", async () => {
    const step = activityStep("scanned-actions", { skip: true });
    const props = baseProps(step);
    const screen = render(<SwitchScanProvider><StepActivity {...props} /></SwitchScanProvider>);
    await waitFor(() => expect(screen.getByText("scanning:5")).toBeTruthy());
    for (const label of ["Type", "Tap", "Send", "Skip", "Exit"]) {
      expect(screen.getByRole("button", { name: label }).props.accessibilityActions).toEqual([{ name: "activate" }]);
    }
    activate(screen.getByRole("button", { name: "Type" }));
    activate(screen.getByRole("button", { name: "Tap" }));
    activate(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(answerMock(props)).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByRole("button", { name: "Send" })).toBeTruthy());
    activate(screen.getByRole("button", { name: "Skip" }));
    await waitFor(() => expect(answerMock(props)).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByRole("button", { name: "Skip" })).toBeTruthy());
    activate(screen.getByRole("button", { name: "Exit" }));
    expect(answerMock(props)).toHaveBeenCalledTimes(2);
    expect(props.onExit).toHaveBeenCalledTimes(1);
  });

  it("registers studio actions with ScanTarget and keeps surface actions switch-accessible", async () => {
    const step = { ...stepFor("mark"), hintCount: 1 } as ClientStep;
    const props = baseProps(step, {
      hostVerdict: { attemptKey: "attempt-1", verdict: { feedback: "Not yet." } as AnswerResponse },
      onStuck: jest.fn(async () => null),
    });
    props.generatedTask!.saveDraft = jest.fn(async () => ({ kind: "conflict" as const }));
    const screen = render(<SwitchScanProvider><StepActivity {...props} /></SwitchScanProvider>);
    fireEvent.press(screen.getByRole("button", { name: "One" }));
    await waitFor(() => expect(screen.getByText("This draft changed. Choose which work to keep.")).toBeTruthy());
    await waitFor(() => expect(screen.getByText("scanning:7")).toBeTruthy());

    for (const label of ["Get a hint", "Use saved", "Use my latest", "Change my answer", "Send"]) {
      expect(screen.getByRole("button", { name: label }).props.accessibilityActions).toEqual([{ name: "activate" }]);
    }
    const surfaceAction = screen.getByRole("button", { name: "One" });
    expect(surfaceAction.props.accessibilityRole).toBe("button");
    expect(surfaceAction.props.accessibilityLabel).toBe("One");
    expect(surfaceAction.props.accessibilityActions).toEqual([{ name: "activate" }]);
    activate(screen.getByRole("button", { name: "Two" }));
    expect(screen.getByRole("button", { name: "Two" }).props.accessibilityState.selected).toBe(true);
    screen.unmount();

    const board = render(<SwitchScanProvider><StepActivity {...baseProps(stepFor("board"))} /></SwitchScanProvider>);
    await waitFor(() => expect(board.getByText(/^scanning:/)).toBeTruthy());
    const firstCell = board.getByTestId("cell-A1");
    expect(firstCell.props.accessibilityActions).toEqual([{ name: "activate" }]);
    activate(firstCell);
    expect(board.getByTestId("cell-A1").props.accessibilityLabel).toBe("A1, Piece");
  });

  it("serializes activity autosaves using each acknowledged baseRevision", async () => {
    jest.useFakeTimers();
    const pending: Array<{
      input: { baseRevision: number; work?: { parts: Array<{ kind: string; text?: string }> } };
      resolve: (value: { kind: "saved"; revision: number }) => void;
    }> = [];
    const step = activityStep("serialized", { starterText: "" });
    const props = baseProps(step);
    props.generatedTask!.saveDraft = jest.fn((input: never) => new Promise((resolve) => {
      pending.push({
        input: input as { baseRevision: number; work?: { parts: Array<{ kind: string; text?: string }> } },
        resolve: resolve as (value: { kind: "saved"; revision: number }) => void,
      });
    })) as never;
    const screen = render(<StepActivity {...props} />);

    fireEvent.changeText(screen.getByLabelText("Your work"), "First edit");
    await React.act(async () => {
      jest.advanceTimersByTime(350);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(pending).toHaveLength(1);
    expect(pending[0]?.input.baseRevision).toBe(1);

    fireEvent.changeText(screen.getByLabelText("Your work"), "Second edit");
    await React.act(async () => {
      jest.advanceTimersByTime(350);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(pending).toHaveLength(1);

    await React.act(async () => {
      pending[0]!.resolve({ kind: "saved", revision: 5 });
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(pending).toHaveLength(2);
    expect(pending[1]?.input.baseRevision).toBe(5);
    expect(pending[1]?.input.work?.parts[0]?.text).toBe("Second edit");

    await React.act(async () => {
      pending[1]!.resolve({ kind: "saved", revision: 6 });
      await Promise.resolve();
      await Promise.resolve();
    });
    screen.unmount();
    jest.useRealTimers();
  });
});
