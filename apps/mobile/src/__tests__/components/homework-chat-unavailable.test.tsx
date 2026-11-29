/**
 * E2E-02 / CC-1 on the mobile homework session (screens/HomeworkSession.tsx →
 * components/homeworkJourney.tsx HomeworkChatSheet): when a helper turn
 * cannot be answered, the learner is told the one thing they can do.
 *
 *   try_again     the reviewed cue, "Try again" and "Keep working"
 *   ask_grown_up  a parent or guardian allows AI help in Privacy; no retry
 *   keep_working  chat help is off; keep working through the steps; no retry
 *   untyped       a failure without the typed block behaves as try_again
 *
 * The message goes through the real api.sendHomeworkMessage and the shared
 * BFF transport; only fetch is stubbed, with the 503 bodies tutor-svc sends
 * (services/tutor-svc/tests/cc1-homework-help-unavailable.test.ts). The
 * capabilities read (helperChat up front) is the real one too.
 */
import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
const mockNavigate = jest.fn();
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
      navigate: mockNavigate,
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
    getHomeworkWork: jest.fn(() => ok({ items: {} })),
    saveHomeworkWork: jest.fn((_sessionId: string, input: {
      itemNumber: string | number;
      questionId?: string;
      questionRevision: number;
      baseRevision: number;
      value: Record<string, unknown>;
    }) =>
      ok({
        saved: true,
        replayed: false,
        workId: "work-saved",
        workRevision: input.baseRevision + 1,
        savedAt: "2026-08-25T00:00:00.000Z",
        work: {
          workId: "work-saved",
          workRevision: input.baseRevision + 1,
          itemNumber: String(input.itemNumber),
          attemptId: "attempt-1",
          savedAt: "2026-08-25T00:00:00.000Z",
          questionId: input.questionId ?? "question-1",
          questionRevision: input.questionRevision,
          current: true,
          rebindRequired: false,
          value: input.value,
          receipt: { status: "draft", reasonCode: null, revision: input.baseRevision + 1 },
          steps: [],
          rebinds: [],
        },
        receipt: { status: "draft", reasonCode: null, revision: input.baseRevision + 1 },
      }),
    ),
    rebindHomeworkWork: jest.fn((_sessionId: string, input: {
      itemNumber: string | number;
      questionId?: string;
      questionRevision: number;
      baseRevision: number;
    }) =>
      ok({
        work: {
          workId: "work-rebound",
          workRevision: input.baseRevision + 1,
          itemNumber: String(input.itemNumber),
          attemptId: "attempt-1",
          savedAt: "2026-08-25T00:00:00.000Z",
          questionId: input.questionId ?? "question-1",
          questionRevision: input.questionRevision,
          current: true,
          rebindRequired: false,
          value: { contractVersion: "learner-work/v1", disposition: "response", parts: [] },
          receipt: { status: "draft", reasonCode: null, revision: input.baseRevision + 1 },
          steps: [],
          rebinds: [],
        },
      }),
    ),
    confirmHomeworkQuestions: jest.fn(() => ok({ confirmed: true })),
    getHomeworkSessionState: jest.fn(() => ok({ sessionId: "hs-9", work: { items: {} } })),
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
    // The real call: the 503 body reaches the screen through the shared transport.
    sendHomeworkMessage: jest.fn((...args: unknown[]) =>
      (jest.requireActual("@/lib/api") as { sendHomeworkMessage: (...a: unknown[]) => unknown }).sendHomeworkMessage(...args),
    ),
    completeHomeworkSession: jest.fn(() => ok({ status: "COMPLETED", xpEarned: 10 })),
  };
});

import { HomeworkSession } from "@mobile/screens/HomeworkSession";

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


const CUE = "What is the question asking you to find?";
const TRY_AGAIN = "Help can't answer right now. Your question is back in the box, and your work on this page is still here.";
const ASK_GROWN_UP = "Chat help needs a grown-up to say yes first. A parent or guardian can allow AI help in Privacy settings.";
const KEEP_WORKING = "Chat help is off right now. You can keep working through the steps.";

const response = (status: number, body: unknown) => ({
  status,
  ok: status >= 200 && status < 300,
  json: async () => body,
  clone() {
    return this;
  },
});

/** The 503 body tutor-svc sends for one closed reason. */
const unavailableBody = (reason: string, nextStep: string) => ({
  error: "Homework chat is unavailable right now",
  code: "homework_chat_unavailable",
  retryable: nextStep === "try_again",
  unavailable: { contract: "homework-help-availability/1", reason, nextStep, retryable: nextStep === "try_again" },
  policyOutcome: "unavailable",
  cue: CUE,
  helper: { contract: "homework-helper-reply/1", cue: CUE, consumesHint: false },
});

const capabilitiesBody = (helperChat: Record<string, unknown>) => ({
  contract: "homework-capabilities/1",
  ocr: "unavailable",
  ocrReason: "model_not_served",
  typedEntry: true,
  helperChat: { contract: "homework-help-availability/1", ...helperChat },
});
const CHAT_ON = { state: "available", reason: null, nextStep: null, servedBy: "owned" };

let capabilityAnswer: unknown = capabilitiesBody(CHAT_ON);
let messageAnswers: Array<() => Promise<unknown>> = [];
const realFetch = global.fetch;
const fetchMock = jest.fn(async (input: unknown) => {
  const url = String(input);
  if (url.includes("/api/tutors/homework/capabilities")) return response(200, capabilityAnswer);
  if (url.includes("/api/tutors/homework/session/hs-9/message")) {
    const next = messageAnswers.shift();
    if (!next) throw new Error("unexpected message call");
    return next();
  }
  throw new Error(`unexpected fetch ${url}`);
});
const messageCalls = () => fetchMock.mock.calls.filter(([url]) => String(url).includes("/message"));

beforeEach(() => {
  mockNavigate.mockClear();
  mockIntent = intentFor("as-9");
  mockAssignments = [READY];
  mockProblems = PROBLEMS;
  mockSessionExtras = {};
  mockFunctioningLevel = 1;
  capabilityAnswer = capabilitiesBody(CHAT_ON);
  messageAnswers = [];
  fetchMock.mockClear();
  global.fetch = fetchMock as unknown as typeof fetch;
});

afterEach(() => {
  mockIntent = null;
  mockAssignments = [];
  _testLedger.reset();
});

afterAll(() => {
  global.fetch = realFetch;
});

async function askInChat(question: string) {
  render(<HomeworkSession />);
  await waitFor(() => expect(screen.getByTestId("homework-workspace")).toBeTruthy(), WAIT);
  fireEvent.press(screen.getByTestId("homework-ask"));
  fireEvent.changeText(screen.getByPlaceholderText(/Ask about question 1/i), question);
  fireEvent.press(screen.getByTestId("homework-chat-send"));
}

test("ask_grown_up: a parent or guardian must allow AI help in Privacy; the cue is shown; no retry", async () => {
  messageAnswers = [async () => response(503, unavailableBody("guardian_consent_required", "ask_grown_up"))];
  await askInChat("Can you help me?");
  const line = await screen.findByTestId("homework-chat-unavailable-ask-grown-up", {}, WAIT);
  expect(line.props.children).toBe(ASK_GROWN_UP);
  // Large text: the line scales with the system font size and wraps, never truncates.
  expect(line.props.allowFontScaling).not.toBe(false);
  expect(line.props.numberOfLines).toBeUndefined();
  expect(screen.getByTestId("homework-chat-unavailable-cue")).toBeTruthy();
  expect(screen.getByText(CUE)).toBeTruthy();
  expect(screen.getByText("Try this next")).toBeTruthy();
  expect(screen.queryByTestId("homework-chat-retry")).toBeNull();
  expect(screen.getByTestId("homework-chat-keep-working").props.accessibilityRole).toBe("button");
  // The request went to the tutor BFF route, and the question is back in the box.
  expect(String(messageCalls()[0]?.[0])).toContain("/api/bff/tutor/api/tutors/homework/session/hs-9/message");
  expect(screen.getByDisplayValue("Can you help me?")).toBeTruthy();
});

test("keep_working: chat help is off and the learner keeps working through the steps; no retry", async () => {
  messageAnswers = [async () => response(503, unavailableBody("hosted_window_closed", "keep_working"))];
  await askInChat("Can you help me?");
  const line = await screen.findByTestId("homework-chat-unavailable-keep-working", {}, WAIT);
  expect(line.props.children).toBe(KEEP_WORKING);
  expect(screen.getByText(CUE)).toBeTruthy();
  expect(screen.queryByTestId("homework-chat-retry")).toBeNull();
  fireEvent.press(screen.getByTestId("homework-chat-keep-working"));
  await waitFor(() => expect(screen.queryByTestId("homework-chat-sheet")).toBeNull(), WAIT);
  // The step work is still there.
  expect(screen.getByTestId("homework-workspace")).toBeTruthy();
});

test("try_again: the cue, a Try again that resends the same question, and a reply once it works", async () => {
  messageAnswers = [
    async () => response(503, unavailableBody("backup_unavailable", "try_again")),
    async () => response(200, { response: "What do you notice about the numbers?" }),
  ];
  await askInChat("Can you help me?");
  const line = await screen.findByTestId("homework-chat-unavailable-try-again", {}, WAIT);
  expect(line.props.children).toBe(TRY_AGAIN);
  expect(screen.getByText(CUE)).toBeTruthy();
  const retry = screen.getByTestId("homework-chat-retry");
  expect(retry.props.accessibilityRole).toBe("button");
  fireEvent.press(retry);
  await waitFor(() => expect(screen.getByText("What do you notice about the numbers?")).toBeTruthy(), WAIT);
  expect(messageCalls()).toHaveLength(2);
  expect(JSON.parse(String((messageCalls()[1]?.[1] as { body?: string })?.body)).message).toBe("Can you help me?");
  expect(screen.queryByTestId("homework-chat-recovery")).toBeNull();
});

test("a failure without the typed block behaves as try_again, with no cue", async () => {
  messageAnswers = [async () => response(500, { error: "Internal error" })];
  await askInChat("Can you help me?");
  expect(await screen.findByTestId("homework-chat-unavailable-try-again", {}, WAIT)).toBeTruthy();
  expect(screen.getByTestId("homework-chat-retry")).toBeTruthy();
  expect(screen.queryByTestId("homework-chat-unavailable-cue")).toBeNull();
});

test("helperChat up front: no consent is said before any turn, on the workspace and in the chat", async () => {
  capabilityAnswer = capabilitiesBody({ state: "unavailable", reason: "guardian_consent_required", nextStep: "ask_grown_up", servedBy: null });
  render(<HomeworkSession />);
  await waitFor(() => expect(screen.getByTestId("homework-workspace")).toBeTruthy(), WAIT);
  const notice = await screen.findByTestId("homework-helper-chat-notice-ask-grown-up", {}, WAIT);
  expect(notice.props.children).toBe(ASK_GROWN_UP);
  fireEvent.press(screen.getByTestId("homework-ask"));
  expect(screen.getByTestId("homework-chat-notice-ask-grown-up").props.children).toBe(ASK_GROWN_UP);
  expect(screen.queryByTestId("homework-chat-retry")).toBeNull();
  expect(messageCalls()).toHaveLength(0);
});

test("helperChat up front: keep_working is said; try_again (a check that failed) says nothing until a turn fails", async () => {
  capabilityAnswer = capabilitiesBody({ state: "unavailable", reason: "owned_model_unavailable", nextStep: "keep_working", servedBy: null });
  const first = render(<HomeworkSession />);
  expect((await screen.findByTestId("homework-helper-chat-notice-keep-working", {}, WAIT)).props.children).toBe(KEEP_WORKING);
  first.unmount();
  _testLedger.reset();

  capabilityAnswer = capabilitiesBody({ state: "unavailable", reason: "capability_check_failed", nextStep: "try_again", servedBy: null });
  render(<HomeworkSession />);
  await waitFor(() => expect(screen.getByTestId("homework-workspace")).toBeTruthy(), WAIT);
  await waitFor(() => expect(fetchMock.mock.calls.filter(([u]) => String(u).includes("capabilities")).length).toBeGreaterThanOrEqual(2), WAIT);
  expect(screen.queryByTestId("homework-helper-chat-notice")).toBeNull();
});
