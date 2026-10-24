import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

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
  // Server echo for item events: same outcomes as the shared reducer for the
  // simple sequences these tests drive (the REAL server applies the shared
  // nextItemState; the workspace adopts whatever the server returns).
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
        tutorSku: "unknown-sku",
        subject: "math",
        adaptedProblems: mockProblems,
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
  mockFunctioningLevel = 1;
  for (const fn of Object.values(api)) if (jest.isMockFunction(fn)) fn.mockClear();
});

afterEach(() => {
  mockIntent = null;
  mockAssignments = [];
  _testLedger.reset();
});

async function renderWorkspace() {
  render(<HomeworkSession />);
  await waitFor(() => expect(screen.getByTestId("homework-workspace")).toBeTruthy(), WAIT);
}

test("one problem at a time, with glyph+text state chips from the shared journey", async () => {
  await renderWorkspace();
  // Q1 renders; Q2's text does not (one-problem workspace, not a checklist).
  expect(screen.getByTestId("homework-problem-text").props.children).toBe("2 + 2 = ?");
  expect(screen.queryByText("Draw one half of a circle.")).toBeNull();
  // The item nav chips exist for both problems; the current one says "Now",
  // the other carries the glyph+text not_seen label — never color-only.
  expect(screen.getByTestId("homework-item-chip-0")).toBeTruthy();
  expect(screen.getByTestId("homework-item-chip-1")).toBeTruthy();
  expect(screen.getByText("Now")).toBeTruthy();
  expect(screen.getByText("● Not seen")).toBeTruthy();
  // Landing on Q1 fired a REAL "opened" event (never inferred client-side).
  await waitFor(() =>
    expect(api.sendHomeworkItemEvent).toHaveBeenCalledWith(
      "l-alpha", "as-9", 0, { type: "opened" }, undefined,
    ), WAIT);
});

test("check my thinking NEVER client-grades: nudge without a draft; real chat send with one", async () => {
  await renderWorkspace();

  // No draft picked → a nudge, and NOTHING is sent or graded.
  fireEvent.press(screen.getByTestId("homework-check"));
  expect(screen.getByTestId("homework-check-nudge")).toBeTruthy();
  expect(api.sendHomeworkMessage).not.toHaveBeenCalled();

  // Draft an answer, check again → the draft goes into the REAL chat…
  fireEvent.press(screen.getByText("4"));
  fireEvent.press(screen.getByTestId("homework-check"));
  await waitFor(() => expect(api.sendHomeworkMessage).toHaveBeenCalledTimes(1), WAIT);
  const [sessionId, message, , opts] = api.sendHomeworkMessage.mock.calls[0] as [string, string, unknown, unknown];
  expect(sessionId).toBe("hs-9");
  // HW-03: the turn names the item the learner is on.
  expect(opts).toEqual({ currentProblemNumber: 1 });
  expect(message).toMatch(/question 1/);
  expect(message).toMatch(/4/);
  // …a REAL "checked" item event is recorded…
  expect(api.sendHomeworkItemEvent).toHaveBeenCalledWith(
    "l-alpha", "as-9", 0, { type: "checked" }, undefined,
  );
  // …the chat opens with the tutor's REAL reply…
  await waitFor(() => expect(screen.getByText("Tell me how you got that.")).toBeTruthy(), WAIT);
  // …and only the NEUTRAL confirmation renders — no verdict banner exists.
  await waitFor(() => expect(screen.getByTestId("homework-check-sent")).toBeTruthy(), WAIT);
  expect(screen.queryByText(/You found it/)).toBeNull();
  expect(screen.queryByText(/Good try/)).toBeNull();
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

  // Q1 carries scaffolding → the full 7-step ladder.
  fireEvent.press(screen.getByTestId("homework-help"));
  expect(screen.getByTestId("homework-hint-ladder")).toBeTruthy();
  expect(screen.getByText("HELP STEP 1 OF 7")).toBeTruthy();
  // Opening help fired a REAL help_opened event carrying the shown step.
  await waitFor(() =>
    expect(api.sendHomeworkItemEvent).toHaveBeenCalledWith(
      "l-alpha", "as-9", 0, { type: "help_opened" }, 1,
    ), WAIT);
  fireEvent.press(screen.getByTestId("homework-hint-next"));
  expect(screen.getByText("HELP STEP 2 OF 7")).toBeTruthy();

  // Q2 has NO scaffolding → the shared contract drops the rung (6 steps).
  fireEvent.press(screen.getByTestId("homework-item-chip-1"));
  fireEvent.press(screen.getByTestId("homework-help"));
  expect(screen.getByText("HELP STEP 1 OF 6")).toBeTruthy();
});

test("learner decisions are real events; completion posts summarizeItems' honest counts", async () => {
  await renderWorkspace();

  // Mark Q1 done (a real marked_done event; the workspace advances to Q2).
  fireEvent.press(screen.getByTestId("homework-mark-done"));
  await waitFor(() =>
    expect(api.sendHomeworkItemEvent).toHaveBeenCalledWith(
      "l-alpha", "as-9", 0, { type: "marked_done" }, undefined,
    ), WAIT);
  // Park Q2 for later (a real saved_for_later event).
  await waitFor(() => expect(screen.getByText("Draw one half of a circle.")).toBeTruthy(), WAIT);
  fireEvent.press(screen.getByTestId("homework-save-later"));
  await waitFor(() =>
    expect(api.sendHomeworkItemEvent).toHaveBeenCalledWith(
      "l-alpha", "as-9", 1, { type: "saved_for_later" }, undefined,
    ), WAIT);

  // Finish → the REAL complete endpoint gets the shared summary's counts.
  fireEvent.press(screen.getByTestId("homework-all-done"));
  await waitFor(() => expect(api.completeHomeworkSession).toHaveBeenCalledTimes(1), WAIT);
  const [, stats] = api.completeHomeworkSession.mock.calls[0] as [string, { problemsAttempted: number; problemsCompleted: number }];
  expect(stats.problemsCompleted).toBe(1); // only the item really marked done
  expect(stats.problemsAttempted).toBe(1); // done counts as tried; parked doesn't
  // §5.17 summary renders the ledger's honest tags + counts.
  await waitFor(() => expect(screen.getByTestId("homework-summary")).toBeTruthy(), WAIT);
  expect(screen.getByText("Completed")).toBeTruthy();
  expect(screen.getByText("Saved for later")).toBeTruthy();
  expect(screen.getByTestId("homework-summary-counts")).toBeTruthy();
  // XP renders ONLY from the server's real response.
  expect(screen.getByText("+10 XP")).toBeTruthy();
});

test("§10 Non-Verbal trims to the first two choices — from the shared profile, not per-screen rules", async () => {
  mockFunctioningLevel = 4;
  mockProblems = [{ problem_number: 1, adapted: "Pick one.", choices: ["A", "B", "C"] }];
  await renderWorkspace();
  expect(screen.getByText("A")).toBeTruthy();
  expect(screen.getByText("B")).toBeTruthy();
  expect(screen.queryByText("C")).toBeNull();
});

test("§10 Pre-Symbolic: giant picture choices, caregiver note, hear-it-again — no check/help/ask", async () => {
  mockFunctioningLevel = 5;
  mockProblems = [{ problem_number: 1, adapted: "Who ate more pizza?", choices: ["🍕🍕 Maya", "🍕 Leo"] }];
  await renderWorkspace();
  expect(screen.getByTestId("homework-presym-note")).toBeTruthy();
  expect(screen.getByTestId("homework-presym-choice-0")).toBeTruthy();
  expect(screen.getByTestId("homework-presym-choice-1")).toBeTruthy();
  expect(screen.getByTestId("homework-presym-hear")).toBeTruthy();
  // The standard controls do NOT compose for this profile (W3 §10).
  expect(screen.queryByTestId("homework-check")).toBeNull();
  expect(screen.queryByTestId("homework-help")).toBeNull();
  expect(screen.queryByTestId("homework-ask")).toBeNull();
  // A picture pick is a REAL try (checked event) — nothing is graded.
  fireEvent.press(screen.getByTestId("homework-presym-choice-1"));
  await waitFor(() =>
    expect(api.sendHomeworkItemEvent).toHaveBeenCalledWith(
      "l-alpha", "as-9", 0, { type: "checked" }, undefined,
    ), WAIT);
  expect(api.sendHomeworkMessage).not.toHaveBeenCalled();
});
