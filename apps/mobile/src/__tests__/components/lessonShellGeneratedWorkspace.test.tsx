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

type HostJson = { type: string; children: Array<HostJson | string> | null };

/**
 * Strings rendered outside a host Text. React Native throws "Text strings must
 * be rendered within a <Text> component" for each one on a device, but the test
 * renderer accepts them, so a test has to look. Mobile E2E run 47551349475 hit
 * one: the Studio hint control rendered its label straight inside ScanTarget's
 * View, and a lesson with a hint opened on the error boundary after Start.
 */
function bareStrings(node: HostJson | HostJson[] | string | null, parent = "root"): string[] {
  if (node === null) return [];
  if (typeof node === "string") return parent === "Text" ? [] : [`${parent}: ${node}`];
  if (Array.isArray(node)) return node.flatMap((child) => bareStrings(child, parent));
  return (node.children ?? []).flatMap((child) => bareStrings(child, node.type));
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

  it("retains the learner's work and offers exit until a newer draft is available", async () => {
    const step = stepFor("mark");
    const props = baseProps(step);
    props.generatedTask!.saveDraft = jest.fn(async () => ({ kind: "conflict" as const }));
    const screen = render(<StepActivity {...props} />);
    fireEvent.press(screen.getByRole("button", { name: "One" }));
    await waitFor(() => expect(screen.getByText("This draft changed. Choose which work to keep.")).toBeTruthy());
    expect(screen.getByRole("button", { name: "One" }).props.accessibilityState.selected).toBe(true);
    expect(screen.queryByRole("button", { name: "Use my latest" })).toBeNull();
    activate(screen.getByRole("button", { name: "Exit" }));
    expect(props.onExit).toHaveBeenCalledTimes(1);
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
    const savedStudio = { taskId: "generated-mark", version: 1, revision: 7,
      response: { action: "mark" as const, selectedIds: ["option:1"] } };
    screen.rerender(<SwitchScanProvider><StepActivity {...props} generatedTask={{ ...props.generatedTask!, revision: 7, savedStudio }} /></SwitchScanProvider>);
    await waitFor(() => expect(screen.getByText("scanning:7")).toBeTruthy());

    for (const label of ["Get a hint", "Use saved", "Use my latest", "Change my answer", "Exit"]) {
      expect(screen.getByRole("button", { name: label }).props.accessibilityActions).toEqual([{ name: "activate" }]);
    }
    expect(bareStrings(screen.toJSON() as HostJson | HostJson[] | null)).toEqual([]);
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

  // fireEvent.press is a finger: it reaches only a touch handler, never the
  // accessibility action. Mobile E2E run 47560151551 stalled on a generated
  // "mark" step because Send was a ScanTarget around Text, which answered
  // scanning and screen readers but not a tap.
  it("answers a finger on every Studio control, by contract id", async () => {
    const step = { ...stepFor("mark"), hintCount: 1 } as ClientStep;
    const props = baseProps(step, { onStuck: jest.fn(async () => null) });
    const screen = render(<StepActivity {...props} />);
    fireEvent.press(screen.getByTestId("studio-send"));
    expect(answerMock(props)).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId("studio-hint"));
    expect(props.onStuck).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByTestId("studio-option-1"));
    expect(screen.getByTestId("studio-option-1").props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId("studio-option-0").props.accessibilityState.selected).toBe(false);
    await React.act(async () => { fireEvent.press(screen.getByTestId("studio-send")); });
    await waitFor(() => expect(answerMock(props)).toHaveBeenCalledTimes(1));
    expect(answerMock(props)).toHaveBeenCalledWith({}, "tap", { studio: expect.objectContaining({ response: { action: "mark", selectedIds: ["option:1"] } }) });
    screen.unmount();

    const order = baseProps(stepFor("order"));
    const ordered = render(<StepActivity {...order} />);
    fireEvent.press(ordered.getByTestId("studio-tile-1"));
    expect(ordered.queryByTestId("studio-tile-1")).toBeNull();
    fireEvent.press(ordered.getByTestId("studio-tile-0"));
    await React.act(async () => { fireEvent.press(ordered.getByTestId("studio-send")); });
    await waitFor(() => expect(answerMock(order)).toHaveBeenCalledTimes(1));
    expect(answerMock(order)).toHaveBeenCalledWith({}, "tap", { studio: expect.objectContaining({ response: { action: "order", orderedIds: ["item:1", "item:0"] } }) });
    ordered.unmount();
  });

  it("answers a finger on the Studio conflict and changed-step controls", async () => {
    const props = baseProps(stepFor("mark"));
    props.generatedTask!.saveDraft = jest.fn(async () => ({ kind: "conflict" as const }));
    const view = render(<StepActivity {...props} />);
    fireEvent.press(screen.getByTestId("studio-option-0"));
    await waitFor(() => expect(screen.getByText("This draft changed. Choose which work to keep.")).toBeTruthy());
    const savedStudio = { taskId: "generated-mark", version: 1, revision: 7,
      response: { action: "mark" as const, selectedIds: ["option:1"] } };
    view.rerender(<StepActivity {...props} generatedTask={{ ...props.generatedTask!, revision: 7, savedStudio }} />);
    fireEvent.press(screen.getByTestId("studio-use-saved"));
    await waitFor(() => expect(screen.queryByText("This draft changed. Choose which work to keep.")).toBeNull());
    expect(screen.getByTestId("studio-option-1").props.accessibilityState.selected).toBe(true);
    view.unmount();

    const changed = baseProps(stepFor("mark"));
    const oldWork = { contractVersion: "learner-work/v1", disposition: "response", responseMode: "tap",
      parts: [{ kind: "selection", id: "old", surfaceId: "step-mark:work", ids: ["option:0"] }], stimulus: null } as const;
    const stale = render(<StepActivity {...changed} generatedTask={{ ...changed.generatedTask!, conflict: true, revision: 7, work: oldWork as never }} />);
    fireEvent.press(stale.getByTestId("studio-exit"));
    expect(changed.onExit).toHaveBeenCalledTimes(1);
    fireEvent.press(stale.getByTestId("studio-start-fresh"));
    expect(stale.getByTestId("generated-studio-workspace-native")).toBeTruthy();
    expect(stale.getByTestId("studio-option-0").props.accessibilityState.selected).toBe(false);
    stale.unmount();
  });

  it("answers a finger on every activity control, by contract id", async () => {
    const step = activityStep("touched-actions", { skip: true });
    const props = baseProps(step);
    const screen = render(<StepActivity {...props} />);
    expect(screen.getByTestId("activity-mode-type").props.accessibilityState.selected).toBe(true);
    fireEvent.press(screen.getByTestId("activity-mode-tap"));
    expect(screen.getByTestId("activity-mode-tap").props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId("activity-mode-type").props.accessibilityState.selected).toBe(false);
    await React.act(async () => { fireEvent.press(screen.getByTestId("activity-send")); });
    await waitFor(() => expect(answerMock(props)).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByTestId("activity-skip").props.accessibilityState.disabled).toBe(false));
    await React.act(async () => { fireEvent.press(screen.getByTestId("activity-skip")); });
    await waitFor(() => expect(answerMock(props)).toHaveBeenCalledTimes(2));
    fireEvent.press(screen.getByTestId("activity-exit"));
    expect(props.onExit).toHaveBeenCalledTimes(1);
    expect(bareStrings(screen.toJSON() as HostJson | HostJson[] | null)).toEqual([]);
  });

  it("saves a Studio edit once, includes changes of input mode, and submits the acknowledged revision", async () => {
    jest.useFakeTimers();
    const step = stepFor("mark");
    step.activity!.responseBinding.modes = ["tap", "aac"];
    const props = baseProps(step);
    let finish!: (outcome: { kind: "saved"; revision: number }) => void;
    const save = jest.fn((_input: { baseRevision: number }) =>
      new Promise<{ kind: "saved"; revision: number }>((resolve) => { finish = resolve; }));
    props.generatedTask!.saveDraft = save as never;
    const view = render(<StepActivity {...props} responseMethod="tap" />);
    const tick = () => React.act(async () => { jest.advanceTimersByTime(350); });
    fireEvent.press(screen.getByRole("button", { name: "One" }));
    await tick();
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0]![0]).toMatchObject({ baseRevision: 1, studio: { inputMode: "tap" } });
    await React.act(async () => { finish({ kind: "saved", revision: 2 }); });
    await tick();
    await tick();
    expect(save).toHaveBeenCalledTimes(1);

    view.rerender(<StepActivity {...props} responseMethod="aac" />);
    await tick();
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1]![0]).toMatchObject({ baseRevision: 2, studio: { inputMode: "aac" } });
    activate(screen.getByRole("button", { name: "Send" }));
    expect(answerMock(props)).not.toHaveBeenCalled();
    await React.act(async () => { finish({ kind: "saved", revision: 3 }); });
    expect(save).toHaveBeenCalledTimes(2);
    expect(answerMock(props)).toHaveBeenCalledTimes(1);
    expect(answerMock(props)).toHaveBeenCalledWith({}, "aac", { studio: expect.objectContaining({ baseRevision: 3 }) });
    view.unmount();
  });

  it.each(["work", "mode"])("keeps a newer %s change when Send is waiting for a Studio save", async (change) => {
    jest.useFakeTimers();
    const step = stepFor("mark");
    step.activity!.responseBinding.modes = ["tap", "aac"];
    const props = baseProps(step);
    let finish!: (result: { kind: "saved"; revision: number }) => void;
    const save = jest.fn()
      .mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }))
      .mockResolvedValue({ kind: "saved", revision: 3 });
    props.generatedTask!.saveDraft = save;
    const view = render(<StepActivity {...props} responseMethod="tap" />);
    fireEvent.press(screen.getByRole("button", { name: "One" }));
    activate(screen.getByRole("button", { name: "Send" }));
    await React.act(async () => {});
    expect(save).toHaveBeenCalledTimes(1);
    if (change === "work") fireEvent.press(screen.getByRole("button", { name: "Two" }));
    else view.rerender(<StepActivity {...props} responseMethod="aac" />);
    await React.act(async () => { finish({ kind: "saved", revision: 2 }); });
    expect(answerMock(props)).not.toHaveBeenCalled();

    await React.act(async () => { jest.advanceTimersByTime(350); });
    expect(save).toHaveBeenCalledTimes(2);
    const expectedIds = change === "work" ? ["option:0", "option:1"] : ["option:0"];
    const mode = change === "work" ? "tap" : "aac";
    expect(save.mock.calls[1]![0]).toMatchObject({ baseRevision: 2, studio: { inputMode: mode, response: { selectedIds: expectedIds } } });
    await React.act(async () => { activate(screen.getByRole("button", { name: "Send" })); });
    expect(answerMock(props)).toHaveBeenCalledTimes(1);
    expect(answerMock(props)).toHaveBeenCalledWith({}, mode, { studio: expect.objectContaining({ baseRevision: 3, response: { action: "mark", selectedIds: expectedIds } }) });
    view.unmount();
  });

  it.each([["tap", 0], ["aac", 1]] as const)("restores saved work and writes only a changed %s input mode", async (mode, writes) => {
    jest.useFakeTimers();
    const step = stepFor("mark");
    step.activity!.responseBinding.modes = ["tap", "aac"];
    const props = baseProps(step);
    const savedStudio = { taskId: "generated-mark", version: 1, revision: 4, response: { action: "mark" as const, selectedIds: ["option:0"] } };
    const work = { contractVersion: "learner-work/v1" as const, disposition: "response" as const, responseMode: "tap" as const, parts: [], stimulus: null };
    const view = render(<StepActivity {...props} responseMethod={mode} generatedTask={{ ...props.generatedTask!, revision: 4, savedStudio, work }} />);
    await React.act(async () => { jest.advanceTimersByTime(350); });
    expect(saveDraftMock(props)).toHaveBeenCalledTimes(writes);
    if (writes) expect(saveDraftMock(props)).toHaveBeenCalledWith(expect.objectContaining({ baseRevision: 4, studio: expect.objectContaining({ inputMode: "aac" }) }));
    view.unmount();
  });

  it("can retry the same Studio work after a save fails", async () => {
    jest.useFakeTimers();
    const props = baseProps(stepFor("mark"));
    const save = jest.fn()
      .mockResolvedValueOnce({ kind: "local_only" })
      .mockResolvedValueOnce({ kind: "saved", revision: 5 });
    props.generatedTask!.saveDraft = save;
    const view = render(<StepActivity {...props} />);
    fireEvent.press(screen.getByRole("button", { name: "One" }));
    await React.act(async () => { activate(screen.getByRole("button", { name: "Send" })); });
    expect(answerMock(props)).not.toHaveBeenCalled();
    await React.act(async () => { activate(screen.getByRole("button", { name: "Send" })); });
    expect(save.mock.calls.map(([request]) => request.baseRevision)).toEqual([1, 1]);
    expect(answerMock(props)).toHaveBeenCalledWith({}, "tap", { studio: expect.objectContaining({ baseRevision: 5 }) });
    view.unmount();
  });

  it("invalidates a pending Studio send on a changed-step refresh and starts the new binding fresh", async () => {
    jest.useFakeTimers();
    const step = stepFor("mark");
    const props = baseProps(step);
    let finish!: (result: { kind: "saved"; revision: number }) => void;
    const save = jest.fn()
      .mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }))
      .mockResolvedValue({ kind: "saved", revision: 8 });
    props.generatedTask!.saveDraft = save;
    const view = render(<StepActivity {...props} />);
    fireEvent.press(screen.getByRole("button", { name: "One" }));
    await React.act(async () => { activate(screen.getByRole("button", { name: "Send" })); });
    expect(save).toHaveBeenCalledTimes(1);
    const oldWork = { contractVersion: "learner-work/v1", disposition: "response", responseMode: "tap",
      parts: [{ kind: "selection", id: "old", surfaceId: "step-mark:work", ids: ["option:0"] }], stimulus: null } as const;
    view.rerender(<StepActivity {...props} generatedTask={{ ...props.generatedTask!, conflict: true, revision: 7, work: oldWork as never }} />);
    await React.act(async () => { finish({ kind: "saved", revision: 2 }); });
    expect(answerMock(props)).not.toHaveBeenCalled();
    expect(screen.queryByTestId("generated-studio-workspace-native")).toBeNull();
    activate(screen.getByRole("button", { name: "Start fresh" }));
    expect(screen.getByRole("button", { name: "One" }).props.accessibilityState.selected).toBe(false);
    await React.act(async () => { jest.advanceTimersByTime(350); });
    expect(save).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByRole("button", { name: "Two" }));
    await React.act(async () => { jest.advanceTimersByTime(350); });
    expect(save.mock.calls[1]![0]).toMatchObject({ baseRevision: 7, studio: { response: { selectedIds: ["option:1"] } } });
    view.unmount();
  });

  it.each([
    [false, "Use saved"], [false, "Use my latest"],
    [true, "Use saved"], [true, "Use my latest"],
  ] as const)("resolves a refreshed Studio conflict (transfer=%s) using %s", async (transfer, choice) => {
    jest.useFakeTimers();
    const step = stepFor("mark");
    const prior = stepFor("mark", "prior", { taskId: "prior-task", transfer: { taskId: "generated-mark", prompt: "New example." } });
    const props = baseProps(step, transfer ? {
      lesson: { id: "lesson-1", steps: [prior, step] } as unknown as StepActivityProps["lesson"],
      generatedTask: { ...baseProps(step).generatedTask!, revision: 3,
        savedStudio: { taskId: "generated-mark", version: 1, revision: 3, response: { action: "mark", selectedIds: ["option:1"] } } },
    } : {});
    const save = jest.fn()
      .mockResolvedValueOnce({ kind: "conflict" })
      .mockResolvedValue({ kind: "saved", revision: 8 });
    props.generatedTask!.saveDraft = save;
    const view = render(<StepActivity {...props} />);
    expect(screen.getByRole("button", { name: "Two" }).props.accessibilityState.selected).toBe(false);
    fireEvent.press(screen.getByRole("button", { name: "One" }));
    await React.act(async () => { jest.advanceTimersByTime(350); });
    expect(screen.getByText("This draft changed. Choose which work to keep.")).toBeTruthy();
    const savedStudio = { taskId: "generated-mark", version: 1, revision: 7,
      response: { action: "mark" as const, selectedIds: ["option:1"] } };
    view.rerender(<StepActivity {...props} generatedTask={{ ...props.generatedTask!, revision: 7, savedStudio }} />);
    expect(screen.getByRole("button", { name: "One" }).props.accessibilityState.selected).toBe(true);
    await React.act(async () => { activate(screen.getByRole("button", { name: choice })); });
    await React.act(async () => { jest.advanceTimersByTime(350); });
    if (choice === "Use saved") {
      expect(screen.getByRole("button", { name: "Two" }).props.accessibilityState.selected).toBe(true);
      expect(save).toHaveBeenCalledTimes(1);
      expect(answerMock(props)).not.toHaveBeenCalled();
    } else {
      expect(save).toHaveBeenCalledTimes(2);
      expect(save.mock.calls[1]![0]).toMatchObject({ baseRevision: 7, studio: { response: { selectedIds: ["option:0"] } } });
      expect(answerMock(props)).toHaveBeenCalledWith({}, "tap", { studio: expect.objectContaining({ baseRevision: 8 }) });
    }
    view.unmount();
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
