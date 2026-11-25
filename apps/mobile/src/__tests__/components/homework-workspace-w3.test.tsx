import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { FIXTURE_HOMEWORK_EXAMPLE_CARDS } from "@aivo/ui-state-contracts";

/**
 * W3 one-problem homework workspace (Aivo redesign w3-spec §5.10–§5.17) —
 * the mobile mirror of web's HomeworkWorkspace truth rules:
 *
 *   • ONE problem at a time over the real session, per-item state chips
 *     rendered with glyph AND text from the shared journey contract;
 *   • "Check my thinking" NEVER client-grades: no draft → a nudge and NO
 *     chat send; a draft → the REAL chat send (api.sendHomeworkMessage) with
 *     a "checked" item event — and only a NEUTRAL sent-confirmation renders,
 *     never an ok/retry verdict;
 *   • the help ladder is the SHARED `ladderForProblem` composition — the
 *     scaffold rung exists ONLY for problems that really carry scaffolding
 *     (7 rungs vs 6), and opening help fires a real help_opened event with
 *     the hint step;
 *   • learner decisions (marked_done / saved_for_later) are real item
 *     events; completion posts summarizeItems' REAL counts and the summary
 *     renders only what the ledger holds;
 *   • §10 profile composition: Non-Verbal trims to 2 choices; Pre-Symbolic
 *     gets giant picture choices + caregiver note + hear-it-again and NO
 *     check/help/ask controls.
 */

let mockIntent: unknown = null;
let mockAssignments: Array<Record<string, unknown>> = [];
let mockProblems: Array<Record<string, unknown>> = [];
let mockSessionExtras: Record<string, unknown> = {};
let mockFunctioningLevel = 1;

jest.mock("@mobile/AppContext", () => {
  const R = jest.requireActual("react") as typeof import("react");
  const { CommandLedger } = jest.requireActual("@mobile/routeCommand") as
    typeof import("@mobile/routeCommand");
  const ledger = new CommandLedger();
  const addressed = (screenId: string) =>
    mockIntent && (mockIntent as { screen: string }).screen === screenId ? mockIntent : null;
  return {
    _testLedger: ledger,
    useApp: () => ({
      scenario: "populated",
      goBack: jest.fn(() => true),
      canGoBack: true,
      navigate: jest.fn(),
      registerNavGuard: () => () => {},
    }),
    useRouteIntent: addressed,
    useRouteCommand: (screenId: string) => {
      const intent = addressed(screenId);
      const fresh = ledger.isFresh(screenId, intent);
      R.useEffect(() => {
        if (intent && fresh) ledger.consume(screenId, intent);
      });
      return fresh ? intent : null;
    },
    useSessionUserId: () => "l-alpha",
  };
});

jest.mock("@mobile/focus/useProtectedSession", () => ({
  useProtectedSession: () => ({ complete: jest.fn(async () => {}), exit: jest.fn(async () => {}) }),
}));

jest.mock("@/lib/api", () => {
  const ok = <T,>(data: T) => Promise.resolve({ status: "success" as const, data });
  const ECHO: Record<string, string> = {
    opened: "seen",
    checked: "tried",
    help_opened: "got_help",
    marked_done: "done",
    saved_for_later: "saved_for_later",
    reopened: "seen",
  };
  return {
    listHomework: jest.fn(() => ok(mockAssignments)),
    getLearner: jest.fn(() => ok({ id: "l-alpha", functioningLevel: mockFunctioningLevel })),
    startHomeworkSession: jest.fn(() =>
      ok({
        sessionId: "hs-9",
        assignmentId: "as-9",
        assignmentVersion: 3,
        tutorSku: "unknown-sku",
        subject: "math",
        adaptedProblems: mockProblems,
        ...mockSessionExtras,
      }),
    ),
    patchHomeworkSessionState: jest.fn((sessionId: string, patch: { clientRevision?: number }) =>
      ok({
        sessionId,
        acknowledged: true,
        revision: patch.clientRevision ?? 1,
        runtimeState: {},
      }),
    ),
    listHomeworkItemProgress: jest.fn(() => ok([])),
    sendHomeworkItemEvent: jest.fn(
      (_l: string, _a: string, itemIndex: number, event: { type: string }, hintStep?: number) =>
        ok({
          itemIndex,
          state: ECHO[event.type] ?? "seen",
          hintStep: hintStep ?? 0,
          updatedAt: "2026-08-20T00:00:00.000Z",
        }),
    ),
    sendHomeworkMessage: jest.fn(() => ok({ response: "Tell me how you got that." })),
    completeHomeworkSession: jest.fn(() => ok({ status: "COMPLETED", xpEarned: 10 })),
  };
});

import { HomeworkSession } from "@mobile/screens/HomeworkSession";
import { mobileScratchpadFilename } from "@mobile/components/homeworkJourney";

const api = jest.requireMock("@/lib/api") as Record<string, jest.Mock>;
const { _testLedger } = jest.requireMock("@mobile/AppContext") as { _testLedger: { reset(): void } };

const WAIT = { timeout: 4000 };

const intentFor = (assignmentId: string) => ({
  v: 1,
  canonicalPath: `/learner/homework/${assignmentId}`,
  role: "learner",
  screen: "homework-session",
  params: { assignmentId },
  query: {},
  fragment: null,
  subview: null,
  mode: null,
  learnerContext: null,
  parentDestination: "homework",
  source: "universal_link",
  receivedAt: "2026-08-20T00:00:00.000Z",
});

const READY = {
  id: "as-9",
  status: "READY",
  subject: "math",
  detectedSubject: "math",
  problemCount: 2,
  createdAt: "2026-08-19T00:00:00.000Z",
};

/** Two REAL-shaped adapted problems: #1 carries scaffolding, #2 does not. */
const PROBLEMS = [
  { problem_number: 1, adapted: "2 + 2 = ?", choices: ["3", "4"], scaffolding: "Count up from 2." },
  { problem_number: 2, adapted: "Draw one half of a circle." },
];

beforeEach(() => {
  mockIntent = intentFor("as-9");
  mockAssignments = [READY];
  mockProblems = PROBLEMS;
  mockSessionExtras = {};
  mockFunctioningLevel = 1;
  for (const fn of Object.values(api)) if (jest.isMockFunction(fn)) fn.mockClear();
});

afterEach(() => {
  mockIntent = null;
  mockAssignments = [];
  mockSessionExtras = {};
  _testLedger.reset();
});

async function renderWorkspace() {
  render(<HomeworkSession />);
  await waitFor(() => expect(screen.getByTestId("homework-workspace")).toBeTruthy(), WAIT);
}

test("one problem at a time, with glyph+text state chips from the shared journey", async () => {
  await renderWorkspace();
  expect(screen.getByTestId("homework-problem-text").props.children).toBe("2 + 2 = ?");
  expect(screen.queryByText("Draw one half of a circle.")).toBeNull();
  expect(screen.getByTestId("homework-item-chip-0")).toBeTruthy();
  expect(screen.getByTestId("homework-item-chip-1")).toBeTruthy();
  expect(screen.getByText("Now")).toBeTruthy();
  expect(screen.getByText("● Not seen")).toBeTruthy();
  await waitFor(() =>
    expect(api.sendHomeworkItemEvent).toHaveBeenCalledWith(
      "l-alpha", "as-9", 0, { type: "opened" }, undefined, expect.any(String),
    ), WAIT);
});

test("check my thinking NEVER client-grades: nudge without a draft; real chat send with one", async () => {
  await renderWorkspace();

  fireEvent.press(screen.getByTestId("homework-check"));
  expect(screen.getByTestId("homework-check-nudge")).toBeTruthy();
  expect(api.sendHomeworkMessage).not.toHaveBeenCalled();

  fireEvent.press(screen.getByText("4"));
  fireEvent.press(screen.getByTestId("homework-check"));
  await waitFor(() => expect(api.sendHomeworkMessage).toHaveBeenCalledTimes(1), WAIT);
  const [sessionId, message, , opts] = api.sendHomeworkMessage.mock.calls[0] as [string, string, unknown, unknown];
  expect(sessionId).toBe("hs-9");
  expect(opts).toEqual({ currentProblemNumber: 1 });
  expect(message).toMatch(/question 1/);
  expect(message).toMatch(/4/);
  expect(api.sendHomeworkItemEvent).toHaveBeenCalledWith(
    "l-alpha", "as-9", 0, { type: "checked" }, undefined, expect.any(String),
  );
  await waitFor(() => expect(screen.getByText("Tell me how you got that.")).toBeTruthy(), WAIT);
  await waitFor(() => expect(screen.getByTestId("homework-check-sent")).toBeTruthy(), WAIT);
  expect(screen.queryByText(/You found it/)).toBeNull();
  expect(screen.queryByText(/Good try/)).toBeNull();
});

test("unknown-subject choices are exposed as switch-scan targets", async () => {
  mockAssignments = [{ ...READY, subject: "unknown-subject", detectedSubject: "unknown-subject" }];
  mockProblems = [{ problem_number: 1, adapted: "Write about a new topic." }];
  mockSessionExtras = { subject: "unknown-subject" };
  await renderWorkspace();

  const choices = screen.getAllByTestId(/^homework-subject-/);
  expect(choices.length).toBeGreaterThan(1);
  for (const choice of choices) {
    expect(choice.props.accessibilityRole).toBe("radio");
    expect(choice.props.accessibilityState).toMatchObject({ checked: false });
    expect(choice.props.accessibilityActions).toEqual([{ name: "activate" }]);
    expect(choice.props.onAccessibilityAction).toEqual(expect.any(Function));
  }
});

test("HW-06: an integrity-gated reply shows the deterministic fallback with a visible note", async () => {
  api.sendHomeworkMessage.mockImplementationOnce(() =>
    Promise.resolve({ status: "success", data: { response: "Let us go step by step.", integrityGated: true } }),
  );
  await renderWorkspace();
  fireEvent.press(screen.getByText("4"));
  fireEvent.press(screen.getByTestId("homework-check"));
  await waitFor(() => expect(screen.getByText("Let us go step by step.")).toBeTruthy(), WAIT);
  expect(screen.getByTestId("homework-chat-integrity-note")).toBeTruthy();
});

test("policy deny shows the integrity note without a duplicate unavailable note", async () => {
  api.sendHomeworkMessage.mockImplementationOnce(() =>
    Promise.resolve({ status: "success", data: { response: "Let us go step by step.", integrityGated: false, policyOutcome: "deny" } }),
  );
  await renderWorkspace();
  fireEvent.press(screen.getByTestId("homework-ask"));
  fireEvent.changeText(screen.getByPlaceholderText(/Ask about question 1/i), "Can you help me?");
  fireEvent.press(screen.getByTestId("homework-chat-send"));
  await waitFor(() => expect(screen.getByTestId("homework-chat-integrity-note")).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("homework-chat-policy-unavailable-note")).toBeNull();
});

test("policy unavailable shows the neutral note on mobile", async () => {
  api.sendHomeworkMessage.mockImplementationOnce(() =>
    Promise.resolve({ status: "success", data: { response: "Let us go step by step.", integrityGated: false, policyOutcome: "unavailable" } }),
  );
  await renderWorkspace();
  fireEvent.press(screen.getByTestId("homework-ask"));
  fireEvent.changeText(screen.getByPlaceholderText(/Ask about question 1/i), "Can you help me?");
  fireEvent.press(screen.getByTestId("homework-chat-send"));
  await waitFor(() => expect(screen.getByTestId("homework-chat-policy-unavailable-note")).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("homework-chat-integrity-note")).toBeNull();
});

test("help ladder is the SHARED composition: scaffold rung only where scaffolding exists", async () => {
  await renderWorkspace();

  fireEvent.press(screen.getByTestId("homework-help"));
  expect(screen.getByTestId("homework-hint-ladder")).toBeTruthy();
  expect(screen.getByText("HELP STEP 1 OF 7")).toBeTruthy();
  await waitFor(() =>
    expect(api.sendHomeworkItemEvent).toHaveBeenCalledWith(
      "l-alpha", "as-9", 0, { type: "help_opened" }, 1, expect.any(String),
    ), WAIT);
  fireEvent.press(screen.getByTestId("homework-hint-next"));
  expect(screen.getByText("HELP STEP 2 OF 7")).toBeTruthy();

  fireEvent.press(screen.getByTestId("homework-item-chip-1"));
  fireEvent.press(screen.getByTestId("homework-help"));
  expect(screen.getByText("HELP STEP 1 OF 6")).toBeTruthy();
});

test("learner decisions are real events; completion posts summarizeItems' honest counts", async () => {
  await renderWorkspace();

  fireEvent.press(screen.getByTestId("homework-mark-done"));
  await waitFor(() =>
    expect(api.sendHomeworkItemEvent).toHaveBeenCalledWith(
      "l-alpha", "as-9", 0, { type: "marked_done" }, undefined, expect.any(String),
    ), WAIT);
  await waitFor(() => expect(screen.getByText("Draw one half of a circle.")).toBeTruthy(), WAIT);
  fireEvent.press(screen.getByTestId("homework-save-later"));
  await waitFor(() =>
    expect(api.sendHomeworkItemEvent).toHaveBeenCalledWith(
      "l-alpha", "as-9", 1, { type: "saved_for_later" }, undefined, expect.any(String),
    ), WAIT);

  fireEvent.press(screen.getByTestId("homework-all-done"));
  await waitFor(() => expect(api.completeHomeworkSession).toHaveBeenCalledTimes(1), WAIT);
  const [, stats] = api.completeHomeworkSession.mock.calls[0] as [string, { problemsAttempted: number; problemsCompleted: number }];
  expect(stats.problemsCompleted).toBe(1);
  // C1: the done tap is a self-report; nothing was checked, so no try is
  // posted (this used to assert 1 because done rows were counted as tried).
  expect(stats.problemsAttempted).toBe(0);
  await waitFor(() => expect(screen.getByTestId("homework-summary")).toBeTruthy(), WAIT);
  expect(screen.getByText("Completed")).toBeTruthy();
  expect(screen.getByText("Saved for later")).toBeTruthy();
  expect(screen.getByTestId("homework-summary-counts")).toBeTruthy();
  expect(screen.getByText("+10 XP")).toBeTruthy();
});

test("MHW-05: Non-Verbal preserves ALL answer choices instead of truncating options C and D", async () => {
  mockFunctioningLevel = 4;
  mockProblems = [{ problem_number: 1, adapted: "Pick one.", choices: ["A", "B", "C", "D"] }];
  await renderWorkspace();
  expect(screen.getByText("A")).toBeTruthy();
  expect(screen.getByText("B")).toBeTruthy();
  expect(screen.getByText("C")).toBeTruthy();
  expect(screen.getByText("D")).toBeTruthy();
});

test("§10 / MHW-05 Pre-Symbolic: giant picture choices preserve all 4 options, caregiver note, hear-it-again — no check/help/ask", async () => {
  mockFunctioningLevel = 5;
  mockProblems = [
    {
      problem_number: 1,
      adapted: "Who ate more pizza?",
      choices: ["🍕🍕 Maya", "🍕 Leo", "🍎 Sam", "🍌 Kai"],
    },
  ];
  await renderWorkspace();
  expect(screen.getByTestId("homework-presym-note")).toBeTruthy();
  expect(screen.getByTestId("homework-presym-choice-0")).toBeTruthy();
  expect(screen.getByTestId("homework-presym-choice-1")).toBeTruthy();
  expect(screen.getByTestId("homework-presym-choice-2")).toBeTruthy();
  expect(screen.getByTestId("homework-presym-choice-3")).toBeTruthy();
  expect(screen.getByTestId("homework-presym-hear")).toBeTruthy();
  expect(screen.queryByTestId("homework-check")).toBeNull();
  expect(screen.queryByTestId("homework-help")).toBeNull();
  expect(screen.queryByTestId("homework-ask")).toBeNull();
  fireEvent.press(screen.getByTestId("homework-presym-choice-3"));
  await waitFor(() =>
    expect(api.sendHomeworkItemEvent).toHaveBeenCalledWith(
      "l-alpha", "as-9", 0, { type: "checked" }, undefined, expect.any(String),
    ), WAIT);
  expect(api.sendHomeworkMessage).not.toHaveBeenCalled();
});

test("MHW-03: Save & Exit reports unsaved honestly when server draft sync fails", async () => {
  api.patchHomeworkSessionState.mockImplementationOnce(() =>
    Promise.resolve({ status: "error", error: { code: "NETWORK", message: "Offline" } }),
  );
  await renderWorkspace();
  fireEvent.press(screen.getByText("4"));
  await waitFor(() => expect(api.patchHomeworkSessionState).toHaveBeenCalledTimes(1), WAIT);

  fireEvent.press(screen.getByTestId("homework-session-save-exit"));
  await waitFor(() => expect(screen.getByTestId("homework-exit")).toBeTruthy(), WAIT);
  expect(screen.getByText("Heads up, progress may not be saved")).toBeTruthy();
  expect(screen.queryByText(/Saved as you went/)).toBeNull();
});

test("MHW-04 & MHW-08: rehydrates resumed runtimeState + chat messages, renders 3-phase studio and verbatim wording toggle", async () => {
  mockProblems = [
    {
      problem_number: 1,
      original: "Evaluate 3/4 + 1/8 and simplify.",
      adapted: "Add 3/4 and 1/8.",
      visual_supports: ["Fraction strip: 3/4 = 6/8"],
    },
  ];
  mockSessionExtras = {
    messages: [{ role: "assistant", content: "Welcome back! Let's finish step 2.", problemNumber: 1 }],
    runtimeState: {
      currentProblemNumber: 1,
      studioPhase: "attempt",
      lastSavedRevision: 4,
      drafts: {
        "1": {
          answerText: "7/8",
          workNotes: "6/8 + 1/8 = 7/8",
          studioPhase: "attempt",
        },
      },
      studioPhases: { "1": "attempt" },
    },
  };

  await renderWorkspace();
  expect(screen.getByTestId("homework-teaching-studio")).toBeTruthy();
  expect(screen.getByTestId("homework-visual-supports")).toBeTruthy();
  expect(screen.getByText("Fraction strip: 3/4 = 6/8")).toBeTruthy();
  expect(screen.getByTestId("homework-work-notes").props.value).toBe("6/8 + 1/8 = 7/8");
  expect(screen.getByTestId("homework-typed-answer").props.value).toBe("7/8");

  // Toggle between adapted and verbatim worksheet wording
  expect(screen.getByTestId("homework-problem-text").props.children).toBe("Add 3/4 and 1/8.");
  fireEvent.press(screen.getByTestId("homework-toggle-original"));
  expect(screen.getByTestId("homework-problem-text").props.children).toBe("Evaluate 3/4 + 1/8 and simplify.");

  // Rehydrated chat message appears when opening chat
  fireEvent.press(screen.getByTestId("homework-ask"));
  expect(screen.getByText("Welcome back! Let's finish step 2.")).toBeTruthy();
});

test("renders the cleared server example text for the authorized item", async () => {
  mockProblems = [{ problem_number: 1, adapted: "Add 1/2 and 1/6." }];
  mockSessionExtras = { exampleCards: FIXTURE_HOMEWORK_EXAMPLE_CARDS };
  await renderWorkspace();

  expect(screen.getByTestId("homework-example-card").props.children)
    .toBe(FIXTURE_HOMEWORK_EXAMPLE_CARDS.items["1"].examples[0].text);
  expect(screen.queryByTestId("homework-example-card-fallback")).toBeNull();
});

test("an uncleared example stays hidden while separately-cleared guided prompts and replies remain available", async () => {
  mockProblems = [{ problem_number: 2, adapted: "What is 6 × 7?" }];
  mockSessionExtras = { exampleCards: FIXTURE_HOMEWORK_EXAMPLE_CARDS };
  await renderWorkspace();

  expect(screen.queryByTestId("homework-example-card")).toBeNull();
  fireEvent.press(screen.getByTestId("homework-studio-phase-guided"));
  expect(await screen.findByTestId("homework-studio-guided")).toBeTruthy();
  expect(screen.getByTestId("homework-studio-suggested-replies")).toBeTruthy();
});

test("a registry mismatch renders only the reviewed fallback and disables guided prompts", async () => {
  mockProblems = [{ problem_number: 1, adapted: "Add 1/2 and 1/6." }];
  mockSessionExtras = {
    exampleCards: { ...FIXTURE_HOMEWORK_EXAMPLE_CARDS, registry: "homework-example-cards/old" },
  };
  await renderWorkspace();

  expect(screen.getByTestId("homework-example-card-fallback").props.children)
    .toBe(FIXTURE_HOMEWORK_EXAMPLE_CARDS.fallback.text);
  expect(screen.queryByTestId("homework-example-card")).toBeNull();
  expect(screen.getByTestId("homework-studio-phase-guided").props.accessibilityState.disabled).toBe(true);
});

test("missing exampleCards payload fails closed without rendering cards or prompts", async () => {
  mockProblems = [{ problem_number: 1, adapted: "Add 1/2 and 1/6." }];
  mockSessionExtras = {};
  await renderWorkspace();

  expect(screen.queryByTestId("homework-example-card")).toBeNull();
  expect(screen.queryByTestId("homework-example-card-fallback")).toBeNull();
  expect(screen.getByTestId("homework-studio-phase-guided").props.accessibilityState.disabled).toBe(true);
});

test("suggested replies can be cleared without showing guided prompts", async () => {
  mockProblems = [{ problem_number: 1, adapted: "Add 1/2 and 1/6." }];
  mockSessionExtras = {
    exampleCards: {
      ...FIXTURE_HOMEWORK_EXAMPLE_CARDS,
      items: {
        "1": {
          ...FIXTURE_HOMEWORK_EXAMPLE_CARDS.items["1"],
          examples: [],
          guided: [],
          suggestedReplies: ["math"],
        },
      },
    },
  };
  await renderWorkspace();
  fireEvent.press(screen.getByTestId("homework-studio-phase-guided"));

  expect(await screen.findByTestId("homework-studio-guided")).toBeTruthy();
  expect(screen.queryByTestId("homework-studio-guided-prompts")).toBeNull();
  expect(screen.getByTestId("homework-studio-suggested-replies")).toBeTruthy();
});

test("MHW-06: scratchpad file key is scoped by learnerId, assignmentId, assignmentVersion, and questionNumber", async () => {
  await renderWorkspace();
  fireEvent.press(screen.getByTestId("homework-scratchpad-open"));
  const expectedFile = mobileScratchpadFilename({
    learnerId: "l-alpha",
    assignmentId: "as-9",
    assignmentVersion: 3,
    questionNumber: 1,
  });
  expect(expectedFile).toBe("homework-scratchpad-v2-l-alpha--as-9--v3--q1.json");
  expect(screen.getByTestId("homework-scratchpad").props.accessibilityValue).toEqual({
    text: expectedFile,
  });
});
