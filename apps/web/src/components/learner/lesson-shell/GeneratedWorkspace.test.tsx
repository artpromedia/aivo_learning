// @vitest-environment jsdom
import * as React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STUDIO_TASK_CONTRACT, type AnswerResponse, type ClientStep, type StudioAction, type StudioTaskV1 } from "@aivo/lesson-shell/client";
import { FIXTURE_STUDIO_TASK_BUILD_THE_MODEL, FIXTURE_STUDIO_TASK_SORT_INTO_GROUPS } from "@aivo/ui-state-contracts";
import { StepActivity, type StepActivityProps } from "./StepActivity";

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => ({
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
    "mode.tap": "Tap",
    "mode.type": "Type",
    "mode.aac": "Symbols",
    "mode.pen": "Pen",
  }[key] ?? key),
}));

const tutor = { id: "nova", slug: "nova", name: "Nova", emoji: "✨", subject: "math", promise: "", shell: "", color: "#6d28d9", border: "#c4b5fd", tint: "#ede9fe" } as unknown as StepActivityProps["tutor"];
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

function activityStep(id: string, { allowLearnerSkip = false, scoring = "keyed" }: { allowLearnerSkip?: boolean; scoring?: "keyed" | "unscored" } = {}): ClientStep {
  return {
    id,
    kind: "reflect",
    prompt: "Explain your thinking.",
    objectiveId: "objective-shared",
    objectiveRole: "target",
    activity: {
      accessibleEquivalent: { form: "same_controls", modes: ["type", "tap"], preferredMode: "type", prompt: null },
      starter: { contractVersion: "learner-work/v1", parts: [{ kind: "typed_step", id: "starter-line", text: "Start here." }] },
      responseBinding: {
        surfaceId: `${id}:work`,
        carrier: "reflect",
        partKinds: ["typed_step"],
        modes: ["type", "tap"],
        preferredMode: "type",
        keyboardOperable: true,
        scoring,
        skip: allowLearnerSkip,
      },
    },
  } as unknown as ClientStep;
}

function baseProps(step: ClientStep, overrides: Partial<StepActivityProps> = {}): StepActivityProps {
  const saveDraft = vi.fn(async () => ({ kind: "saved" as const, revision: 2 }));
  return {
    step,
    lesson: { id: "lesson-1", steps: [step] } as unknown as StepActivityProps["lesson"],
    renderProfile: null,
    tutor,
    phase: "practice",
    awaitingNext: false,
    onAnswer: vi.fn(async () => null),
    onNext: vi.fn(),
    onExit: vi.fn(),
    onVoiceUnsupported: vi.fn(),
    generatedTask: { planVersion: 7, revision: 1, saveDraft },
    ...overrides,
  } as StepActivityProps;
}

async function mountStep(props: StepActivityProps) {
  let view!: ReturnType<typeof render>;
  await act(async () => { view = render(<StepActivity {...props} />); });
  return view;
}

function keysDeep(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(keysDeep);
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, child]) => [key, ...keysDeep(child)]);
}

const studioResponse = (call: unknown[]) => (call[2] as { studio: { contract: string; taskId: string; version: number; baseRevision: number; response: unknown } }).studio;
const saveDraftMock = (props: StepActivityProps) => props.generatedTask!.saveDraft as unknown as ReturnType<typeof vi.fn>;
const answerMock = (props: StepActivityProps) => props.onAnswer as unknown as ReturnType<typeof vi.fn>;

describe("generated lesson workspaces mounted through StepActivity", () => {
  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 202 })));
  });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it.each([
    ["mark", { action: "mark", selectedIds: ["option:0"] }, async (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByLabelText("One"))],
    ["order", { action: "order", orderedIds: ["item:0"] }, async (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole("button", { name: "First" }))],
    ["compose", { action: "compose", fields: { "frame-1": "My answer" }, inputMode: "typed" }, async (user: ReturnType<typeof userEvent.setup>) => user.type(screen.getByLabelText("Frame one"), "My answer")],
    ["sketch", { action: "sketch", strokeCount: 0, placements: [], description: "A line" }, async (user: ReturnType<typeof userEvent.setup>) => user.type(screen.getByLabelText("Describe your work or give directions in words"), "A line")],
  ] as const)("sends exact %s draft then answer without display-only metadata", async (action, expected, edit) => {
    const step = stepFor(action);
    const props = baseProps(step);
    await mountStep(props);
    const user = userEvent.setup();
    await edit(user);
    const saveDraft = saveDraftMock(props);
    await waitFor(() => expect(saveDraft).toHaveBeenCalledTimes(1));
    expect(saveDraft).toHaveBeenCalledWith({
      stepId: step.id,
      binding: { planVersion: 7 },
      baseRevision: 1,
      draft: {},
      studio: { contract: "aivo.studio-response.v1", taskId: `generated-${action}`, version: 1, response: expected, inputMode: action === "mark" || action === "order" ? "tap" : "type" },
    });
    await user.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(answerMock(props)).toHaveBeenCalledTimes(1));
    expect(answerMock(props)).toHaveBeenCalledWith({}, action === "mark" || action === "order" ? "tap" : "type", {
      studio: { contract: "aivo.studio-response.v1", taskId: `generated-${action}`, version: 1, baseRevision: 2, response: expected },
    });
    for (const body of [saveDraft.mock.calls[0]?.[0], { response: answerMock(props).mock.calls[0]?.[0], opts: answerMock(props).mock.calls[0]?.[2] }]) {
      expect(keysDeep(body)).not.toContain("transfer");
      expect(keysDeep(body)).not.toContain("hintLevel");
      expect(keysDeep(body)).not.toContain("revisions");
      expect(keysDeep(body).some((key) => key.startsWith("__"))).toBe(false);
    }
  });

  it("retains the learner's work and offers both choices after draft_conflict", async () => {
    const step = stepFor("mark");
    const props = baseProps(step);
    props.generatedTask!.saveDraft = vi.fn(async () => ({ kind: "conflict" as const }));
    await mountStep(props);
    await userEvent.setup().click(screen.getByLabelText("One"));
    await screen.findByText("This draft changed. Choose which work to keep.");
    expect((screen.getByLabelText("One") as HTMLInputElement).checked).toBe(true);
    expect(screen.getByRole("button", { name: "Use my latest" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Use saved" })).toBeTruthy();
  });

  it("resumes studio work and shows a changed-step conflict without discarding the work", async () => {
    const step = stepFor("mark");
    const response = { action: "mark" as const, selectedIds: ["option:1"] };
    const savedProps = baseProps(step, { generatedTask: { ...baseProps(step).generatedTask!, savedStudio: { contract: "aivo.studio-response.v1", taskId: "generated-mark", version: 1, revision: 4, response } } });
    await mountStep(savedProps);
    expect((screen.getByLabelText("Two") as HTMLInputElement).checked).toBe(true);
    cleanup();

    const changedProps = baseProps(step, {
      generatedTask: { ...baseProps(step).generatedTask!, conflict: true, work: { contractVersion: "learner-work/v1", disposition: "response", parts: [{ kind: "typed_step", id: "kept", text: "My saved work" }], stimulus: null } as never },
    });
    await mountStep(changedProps);
    const conflict = screen.getByTestId("generated-studio-changed");
    expect(conflict.textContent).toContain("My saved work");
    expect(within(conflict).getByRole("button", { name: "Exit" })).toBeTruthy();
  });

  it("keeps not-yet feedback beside the retained work and offers revision", async () => {
    const step = stepFor("mark");
    const props = baseProps(step, { hostVerdict: { attemptKey: "attempt-1", verdict: { feedback: "Not yet. Keep trying." } as AnswerResponse } });
    await mountStep(props);
    const user = userEvent.setup();
    await user.click(screen.getByLabelText("One"));
    expect(await screen.findByText("Not yet. Keep trying.")).toBeTruthy();
    expect((screen.getByLabelText("One") as HTMLInputElement).checked).toBe(true);
    await user.click(screen.getByRole("button", { name: "Change my answer" }));
    await user.click(screen.getByLabelText("Two"));
    expect((screen.getByLabelText("Two") as HTMLInputElement).checked).toBe(true);
  });

  it("starts a transfer step with clean work", async () => {
    const step = stepFor("mark");
    const prior = { ...stepFor("mark", "prior"), studioTask: taskFor("mark", { taskId: "prior-task", transfer: { taskId: "generated-mark", prompt: "New example." } }) } as ClientStep;
    const props = baseProps(step, {
      lesson: { id: "lesson-1", steps: [prior, step] } as unknown as StepActivityProps["lesson"],
      generatedTask: { ...baseProps(step).generatedTask!, savedStudio: { contract: "aivo.studio-response.v1", taskId: "generated-mark", version: 1, revision: 5, response: { action: "mark", selectedIds: ["option:0"] } } },
    });
    await mountStep(props);
    expect((screen.getByLabelText("One") as HTMLInputElement).checked).toBe(false);
  });

  it("distinguishes independent from supported work receipts", async () => {
    const step = stepFor("mark");
    await mountStep(baseProps(step, { generatedTask: { ...baseProps(step).generatedTask!, workReceipt: { status: "independent" } } }));
    expect(screen.getByText("Completed independently")).toBeTruthy();
    cleanup();
    await mountStep(baseProps(step, { generatedTask: { ...baseProps(step).generatedTask!, workReceipt: { status: "supported" } } }));
    expect(screen.getByText("Completed with support")).toBeTruthy();
  });

  it.each([
    ["model", { model: { count: { min: 1, max: 5 } }, response: { action: "model", values: { count: 3 } } }],
    ["board", { board: { cols: 3, rows: 2 }, response: { action: "board", placements: [] } }],
  ] as const)("keeps saved %s work and offers exit from the fallback", async (action, extra) => {
    const step = stepFor(action, `step-${action}`, extra);
    const props = baseProps(step, { generatedTask: { ...baseProps(step).generatedTask!, savedStudio: { contract: "aivo.studio-response.v1", taskId: `generated-${action}`, version: 1, revision: 2, response: extra.response as never } } });
    await mountStep(props);
    expect(screen.getByTestId("generated-studio-unsupported")).toBeTruthy();
    expect(screen.getByText("Saved in your work")).toBeTruthy();
    await userEvent.setup().click(screen.getByRole("button", { name: "Exit" }));
    expect(props.onExit).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["sort-into-groups", FIXTURE_STUDIO_TASK_SORT_INTO_GROUPS],
    ["build-the-model", FIXTURE_STUDIO_TASK_BUILD_THE_MODEL],
  ] as const)("places every %s piece in a named group and sends the board", async (_name, fixture) => {
    const step = stepFor("board", "step-grouped", fixture as unknown as Partial<StudioTaskV1>);
    const props = baseProps(step);
    await mountStep(props);
    expect(screen.queryByTestId("generated-studio-unsupported")).toBeNull();
    expect(screen.getByTestId("generated-grouped-board")).toBeTruthy();
    const send = screen.getByRole("button", { name: "Send" }) as HTMLButtonElement;
    const user = userEvent.setup();
    const last = fixture.board.groups[fixture.board.groups.length - 1]!;
    // Every piece but the last goes to the first group; the last to the last group.
    for (const [index, piece] of fixture.options.entries()) {
      const group = index === fixture.options.length - 1 ? last : fixture.board.groups[0]!;
      expect(send.disabled).toBe(true);
      await user.click(within(screen.getByRole("radiogroup", { name: piece.label })).getByRole("radio", { name: group.label }));
    }
    expect(screen.getByRole("radio", { name: last.label, checked: true })).toBeTruthy();
    await waitFor(() => expect(send.disabled).toBe(false));
    await user.click(send);
    await waitFor(() => expect(answerMock(props)).toHaveBeenCalledTimes(1));
    const studio = (answerMock(props).mock.calls[0]![2] as { studio: { response: { action: string; placements: Array<{ pieceId: string; col: number; row: number }> } } }).studio;
    expect(studio.response.action).toBe("board");
    const placements = studio.response.placements;
    expect(placements).toHaveLength(fixture.options.length);
    expect(new Set(placements.map((p) => p.pieceId))).toEqual(new Set(fixture.options.map((o) => o.id)));
    for (const placement of placements) {
      const expectedCol = placement.pieceId === fixture.options[fixture.options.length - 1]!.id ? last.col : fixture.board.groups[0]!.col;
      expect(placement.col).toBe(expectedCol);
      expect(placement.row).toBeLessThan(fixture.board.rows);
    }
  });

  it("opens a Kindergarten studio task in the studio, not the fallback", async () => {
    const step = stepFor("mark", "step-k", { gradeLabel: "Kindergarten" });
    await mountStep(baseProps(step));
    expect(screen.queryByTestId("generated-studio-unsupported")).toBeNull();
    expect(screen.getByTestId("generated-studio-workspace")).toBeTruthy();
  });

  it("keeps activity starters editable, limits modes, and shows skip only when served", async () => {
    const allowedStep = activityStep("activity-allowed", { allowLearnerSkip: true, scoring: "unscored" });
    const allowedProps = baseProps(allowedStep);
    await mountStep(allowedProps);
    const starter = screen.getByLabelText("Your work");
    expect((starter as HTMLTextAreaElement).value).toBe("Start here.");
    await userEvent.setup().clear(starter);
    await userEvent.setup().type(starter, "Revised work");
    expect((starter as HTMLTextAreaElement).value).toBe("Revised work");
    expect(screen.getByRole("button", { name: "Type" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tap" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Pen" })).toBeNull();
    expect(screen.getByRole("button", { name: "Skip" })).toBeTruthy();
    expect(screen.getByText("Saved in your work. This step does not change your score")).toBeTruthy();
    cleanup();
    await mountStep(baseProps(activityStep("activity-no-skip", { allowLearnerSkip: false })));
    expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
  });

  it("renders two presentations of the same objective and a reserve step", async () => {
    const first = activityStep("presentation-one");
    const second = { ...activityStep("presentation-two"), prompt: "A second presentation." } as ClientStep;
    const firstProps = baseProps(first);
    const secondProps = baseProps(second);
    firstProps.lesson = { id: "lesson-1", steps: [first, second] } as unknown as StepActivityProps["lesson"];
    secondProps.lesson = firstProps.lesson;
    await act(async () => {
      render(<><StepActivity {...firstProps} /><StepActivity {...secondProps} /></>);
    });
    expect(screen.getByText("Explain your thinking.")).toBeTruthy();
    expect(screen.getByText("A second presentation.")).toBeTruthy();
    cleanup();
    const reserve = { ...stepFor("mark"), serveState: "reserve" } as ClientStep;
    await mountStep(baseProps(reserve));
    expect(screen.getByTestId("generated-studio-workspace")).toBeTruthy();
  });

  it("sends only one answer on a double tap", async () => {
    const step = stepFor("mark");
    const props = baseProps(step);
    await mountStep(props);
    const user = userEvent.setup();
    await user.click(screen.getByLabelText("One"));
    await waitFor(() => expect(saveDraftMock(props)).toHaveBeenCalledTimes(1));
    const send = screen.getByRole("button", { name: "Send" });
    fireEvent.click(send);
    fireEvent.click(send);
    await waitFor(() => expect(answerMock(props)).toHaveBeenCalledTimes(1));
  });

  it("does not show a late answer after the learner switches", async () => {
    const oldStep = stepFor("mark");
    let resolveAnswer!: (value: AnswerResponse) => void;
    const oldProps = baseProps(oldStep, {
      onAnswer: vi.fn(() => new Promise<AnswerResponse>((resolve) => { resolveAnswer = resolve; })),
    });
    const view = await mountStep(oldProps);
    const user = userEvent.setup();
    await user.click(screen.getByLabelText("One"));
    await waitFor(() => expect(saveDraftMock(oldProps)).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(answerMock(oldProps)).toHaveBeenCalledTimes(1));

    const nextProps = baseProps(stepFor("compose", "other-learner-step"));
    await act(async () => { view.rerender(<StepActivity key="learner-2" {...nextProps} />); });
    expect(screen.getByTestId("generated-studio-workspace")).toBeTruthy();
    await act(async () => {
      resolveAnswer({ feedback: "Late answer from the previous learner." } as AnswerResponse);
    });
    expect(screen.queryByText("Late answer from the previous learner.")).toBeNull();
    expect(screen.getByTestId("generated-studio-workspace")).toBeTruthy();
  });
});
