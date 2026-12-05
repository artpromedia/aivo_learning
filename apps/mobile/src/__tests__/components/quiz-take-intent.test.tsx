import * as React from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { render, screen, waitFor, fireEvent } from "@testing-library/react-native";

/**
 * Quiz take-surface intent contract (AIVO-DR-0021-C §04.1 / §09.4) — the
 * unit-level guard for run #111's deeplink-learner-quiz-cold:
 *
 *   1. intent.params.id present → the TAKE view renders directly
 *      (quiz-take-root carrying the id), never the list.
 *   2. The linked quiz not existing for this learner → quiz-take-notfound,
 *      and NO quiz from the list is substituted (RBAC discipline).
 *   3. No intent → the list view (quiz-list-root), never a phantom take view.
 */

let mockIntent: unknown = null;
const mockRegisterGuard = jest.fn((..._args: unknown[]) => () => {});
const mockStore = new Map<string, string>();
let mockKeyN = 0;
jest.mock("@mobile/lib/learning-experience/transport", () => ({ newIdempotencyKey: () => `idem-${++mockKeyN}` }));
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => mockStore.get(k) ?? null,
    setItem: async (k: string, v: string) => { mockStore.set(k, v); },
    removeItem: async (k: string) => { mockStore.delete(k); },
    clear: async () => { mockStore.clear(); },
  },
}));

jest.mock("@mobile/AppContext", () => {
  const R = jest.requireActual("react") as typeof import("react");
  // The REAL consumed-once ledger (routeCommand.ts) — the mock provider mirrors
  // AppContext.useRouteCommand's shape exactly so these tests pin the actual
  // address-vs-command contract, not a test-only approximation.
  const { CommandLedger } = jest.requireActual("@mobile/routeCommand") as
    typeof import("@mobile/routeCommand");
  const ledger = new CommandLedger();
  const registerNavGuard = (...args: unknown[]) => mockRegisterGuard(...args);
  // NOTE: untyped on purpose — the hoisted factory may not reference imported
  // type names (babel-plugin-jest-hoist), and this file is excluded from tsc.
  const addressed = (screenId: string) =>
    mockIntent && (mockIntent as { screen: string }).screen === screenId ? mockIntent : null;
  return {
    _testLedger: ledger,
    useApp: () => ({
      scenario: "populated",
      currentUser: { userId: "l-alpha", role: "learner" },
      registerNavGuard,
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
  };
});

jest.mock("@mobile/focus/useProtectedSession", () => ({
  useProtectedSession: () => ({ complete: jest.fn(async () => {}), exit: jest.fn(async () => {}) }),
}));

// Mock the shared data layer at its source (@/lib/api) — @mobile/shared
// re-exports it as the `api` namespace plus the REAL useResult, which useData
// needs (same pattern as billing-subjects.test.tsx).
jest.mock("@/lib/api", () => {
  const ok = <T,>(data: T) => Promise.resolve({ status: "success" as const, data });
  return {
    listQuizzesForLearner: jest.fn(() =>
      ok([{ id: "qz-other", title: "Fractions check", questionCount: 3, submitted: false }]),
    ),
    getQuizForTaking: jest.fn((id: string) =>
      id === "qz-9"
        ? ok({ quiz: { id: "qz-9", title: "Sky science" }, questions: [{ id: "q1", prompt: "Why is the sky blue?", type: "short_answer" }] })
        : ok(undefined),
    ),
    submitQuiz: jest.fn(),
  };
});

import { Quizzes } from "@mobile/screens/Quizzes";

const WAIT = { timeout: 4000 };

const intentFor = (id: string) => ({
  v: 1,
  canonicalPath: `/quiz/${id}`,
  role: "learner",
  screen: "quizzes",
  params: { id },
  query: {},
  fragment: null,
  subview: null,
  mode: null,
  learnerContext: null,
  parentDestination: "home",
  source: "universal_link",
  receivedAt: "2026-08-20T00:00:00.000Z",
});

const { _testLedger } = jest.requireMock("@mobile/AppContext") as { _testLedger: { reset(): void } };

afterEach(async () => {
  mockIntent = null;
  _testLedger.reset();
  mockRegisterGuard.mockClear();
  await AsyncStorage.clear();
});

test("an intent with a quiz id opens the take view DIRECTLY — never the list", async () => {
  mockIntent = intentFor("qz-9");
  render(<Quizzes />);
  await waitFor(() => expect(screen.getByTestId("quiz-take-root")).toBeTruthy(), WAIT);
  expect(screen.getByTestId("quiz-take-root").props.accessibilityValue).toEqual({ text: "qz-9" });
  await waitFor(() => expect(screen.getByTestId("quiz-take-submit")).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("quiz-list-root")).toBeNull();
  expect(screen.queryByTestId("quiz-take-notfound")).toBeNull();
});

test("a linked quiz that does not exist renders not-found — NO substituted quiz", async () => {
  mockIntent = intentFor("qz-missing");
  render(<Quizzes />);
  await waitFor(() => expect(screen.getByTestId("quiz-take-notfound")).toBeTruthy(), WAIT);
  // The take root still names the REQUESTED record (honest addressing)…
  expect(screen.getByTestId("quiz-take-root").props.accessibilityValue).toEqual({ text: "qz-missing" });
  // …and neither the list nor any list quiz leaks into the recovery state.
  expect(screen.queryByTestId("quiz-list-root")).toBeNull();
  expect(screen.queryByText("Fractions check")).toBeNull();
  expect(screen.queryByTestId("quiz-take-submit")).toBeNull();
});

test("no intent → the list view, never a phantom take view", async () => {
  render(<Quizzes />);
  await waitFor(() => expect(screen.getByTestId("quiz-list-root")).toBeTruthy(), WAIT);
  await waitFor(() => expect(screen.getByText("Fractions check")).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("quiz-take-root")).toBeNull();
});

test("a delivery is a command ONCE: after leaving in-screen, only a fresh delivery re-opens the take view (§01.2 R1/R2)", async () => {
  // Delivery #1 opens the take view (address seeds state; command is consumed).
  mockIntent = intentFor("qz-9");
  const view = render(<Quizzes />);
  await waitFor(() => expect(screen.getByTestId("quiz-take-root")).toBeTruthy(), WAIT);

  // The learner leaves the take view IN-SCREEN (back affordance → onDone).
  fireEvent.press(screen.getByText(/←/));
  await waitFor(() => expect(screen.getByTestId("quiz-list-root")).toBeTruthy(), WAIT);

  // The SAME delivery is still the entry's address — a re-render (refresh,
  // Back-restore of this entry's UI state) must NOT re-issue the command and
  // yank the learner back into the take view.
  view.rerender(<Quizzes />);
  await waitFor(() => expect(screen.getByText("Fractions check")).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("quiz-take-root")).toBeNull();
  expect(screen.getByTestId("quiz-list-root")).toBeTruthy();

  // A GENUINE re-delivery of the same link (new receivedAt) is a fresh
  // command: the take view re-opens for the linked quiz.
  mockIntent = { ...intentFor("qz-9"), receivedAt: "2026-08-20T00:05:00.000Z" };
  view.rerender(<Quizzes />);
  await waitFor(() => expect(screen.getByTestId("quiz-take-root")).toBeTruthy(), WAIT);
  expect(screen.getByTestId("quiz-take-root").props.accessibilityValue).toEqual({ text: "qz-9" });
});

const SKY = "Why is the sky blue?";

test("RT-13: Back with answers asks first, and the app guard is registered while answers exist", async () => {
  mockIntent = intentFor("qz-9");
  render(<Quizzes />);
  fireEvent.changeText(await screen.findByLabelText(SKY, {}, WAIT), "Light scatters");
  await waitFor(() => expect(mockRegisterGuard).toHaveBeenCalledWith("quiz-take", expect.any(Function), expect.any(Function)), WAIT);
  fireEvent.press(screen.getByText(/←/));
  expect(screen.getByTestId("quiz-leave-confirm")).toBeTruthy();
  expect(screen.queryByTestId("quiz-list-root")).toBeNull();
  fireEvent.press(screen.getByTestId("quiz-leave-go"));
  await waitFor(() => expect(screen.getByTestId("quiz-list-root")).toBeTruthy(), WAIT);
});

test("RT-13: reopening the quiz restores the learner's answers", async () => {
  mockIntent = intentFor("qz-9");
  const first = render(<Quizzes />);
  fireEvent.changeText(await screen.findByLabelText(SKY, {}, WAIT), "Light scatters");
  await waitFor(async () => expect(await AsyncStorage.getItem("aivo:quiz-answers:l-alpha:qz-9")).toContain("Light scatters"), WAIT);
  first.unmount();
  _testLedger.reset();
  render(<Quizzes />);
  await waitFor(() => expect(screen.getByLabelText(SKY).props.value).toBe("Light scatters"), WAIT);
});

test("RT-13: submit reviews unanswered questions first, then sends an Idempotency-Key", async () => {
  const lib = jest.requireMock("@/lib/api") as { submitQuiz: jest.Mock };
  lib.submitQuiz.mockResolvedValue({ status: "success", data: { pctCorrect: 100, score: 1, maxScore: 1, results: [] } });
  mockIntent = intentFor("qz-9");
  render(<Quizzes />);
  fireEvent.press(await screen.findByTestId("quiz-take-submit", {}, WAIT));
  expect(screen.getByTestId("quiz-review")).toBeTruthy();
  expect(lib.submitQuiz).not.toHaveBeenCalled();
  fireEvent.press(screen.getByTestId("quiz-review-back"));
  fireEvent.changeText(screen.getByLabelText(SKY), "Light scatters");
  fireEvent.press(screen.getByTestId("quiz-take-submit"));
  await waitFor(() => expect(lib.submitQuiz).toHaveBeenCalledWith(
    "qz-9",
    { answers: [{ questionId: "q1", response: "Light scatters" }] },
    { idempotencyKey: expect.stringMatching(/^idem-\d+$/) },
  ), WAIT);
  await waitFor(async () => expect(await AsyncStorage.getItem("aivo:quiz-answers:l-alpha:qz-9")).toBeNull(), WAIT);
});
