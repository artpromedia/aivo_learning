import * as React from "react";
import { render, screen, waitFor } from "@testing-library/react-native";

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

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    scenario: "populated",
    currentUser: { userId: "l-alpha", role: "learner" },
  }),
  useRouteIntent: (screenId: string) =>
    mockIntent && (mockIntent as { screen: string }).screen === screenId ? mockIntent : null,
}));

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

afterEach(() => {
  mockIntent = null;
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
