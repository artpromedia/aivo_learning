import * as React from "react";
import { render, screen, waitFor } from "@testing-library/react-native";

/**
 * HomeworkSession honest-outcome ids (AIVO-DR-0021-C §04.2 / §09.4) — the
 * unit-level guard for run #111's deeplink-homework-assignment ("Something
 * went wrong" dead end). Every outcome of the destination renders its OWN
 * distinct id under one root carrying the assignment record:
 *
 *   READY       → homework-session-problems + homework-session-save-exit
 *   PROCESSING  → homework-session-processing (fixture-shaped, polite status)
 *   FAILED      → homework-session-ingest-failed (application/pipeline)
 *   absent      → homework-session-notfound — NEVER a substituted assignment
 */

let mockIntent: unknown = null;
let mockAssignments: Array<Record<string, unknown>> = [];

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    scenario: "populated",
    goBack: jest.fn(() => true),
    canGoBack: true,
    navigate: jest.fn(),
    registerNavGuard: () => () => {},
  }),
  useRouteIntent: (screenId: string) =>
    mockIntent && (mockIntent as { screen: string }).screen === screenId ? mockIntent : null,
  useSessionUserId: () => "l-alpha",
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
    listHomework: jest.fn(() => ok(mockAssignments)),
    startHomeworkSession: jest.fn(() =>
      ok({ sessionId: "hs-1", adaptedProblems: [{ problem: "3 + 4", problemNumber: 1 }] }),
    ),
    sendHomeworkMessage: jest.fn(),
    completeHomeworkSession: jest.fn(),
  };
});

import { HomeworkSession } from "@mobile/screens/HomeworkSession";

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

const assignment = (status: string) => ({
  id: "as-4",
  status,
  subject: "math",
  detectedSubject: "math",
  problemCount: 1,
  createdAt: "2026-08-19T00:00:00.000Z",
});

afterEach(() => {
  mockIntent = null;
  mockAssignments = [];
});

test("READY renders the session (problems + save-exit) under the assignment's root", async () => {
  mockIntent = intentFor("as-4");
  mockAssignments = [assignment("READY")];
  render(<HomeworkSession />);
  await waitFor(() => expect(screen.getByTestId("homework-session-problems")).toBeTruthy(), WAIT);
  expect(screen.getByTestId("homework-session-root").props.accessibilityValue).toEqual({ text: "as-4" });
  expect(screen.getByTestId("homework-session-save-exit")).toBeTruthy();
  expect(screen.queryByTestId("homework-session-notfound")).toBeNull();
  expect(screen.queryByTestId("homework-session-processing")).toBeNull();
  expect(screen.queryByTestId("homework-session-ingest-failed")).toBeNull();
});

test("PROCESSING renders the polite processing state — not a generic error", async () => {
  mockIntent = intentFor("as-4");
  mockAssignments = [assignment("PROCESSING")];
  render(<HomeworkSession />);
  await waitFor(() => expect(screen.getByTestId("homework-session-processing")).toBeTruthy(), WAIT);
  expect(screen.getByTestId("recovery-processing")).toBeTruthy();
  expect(screen.queryByTestId("homework-session-problems")).toBeNull();
  expect(screen.queryByTestId("homework-session-ingest-failed")).toBeNull();
});

test("FAILED ingestion renders its OWN named state, distinct from not-found", async () => {
  mockIntent = intentFor("as-4");
  mockAssignments = [assignment("FAILED")];
  render(<HomeworkSession />);
  await waitFor(() => expect(screen.getByTestId("homework-session-ingest-failed")).toBeTruthy(), WAIT);
  expect(screen.getByTestId("recovery-server-error")).toBeTruthy();
  expect(screen.queryByTestId("homework-session-notfound")).toBeNull();
});

test("an absent/foreign assignment renders not-found — NEVER a substituted one", async () => {
  mockIntent = intentFor("as-4");
  mockAssignments = [{ ...assignment("READY"), id: "as-other" }];
  render(<HomeworkSession />);
  await waitFor(() => expect(screen.getByTestId("homework-session-notfound")).toBeTruthy(), WAIT);
  // The other assignment must NOT leak into the recovery state.
  expect(screen.queryByTestId("homework-session-problems")).toBeNull();
  // The root still names the REQUESTED record.
  expect(screen.getByTestId("homework-session-root").props.accessibilityValue).toEqual({ text: "as-4" });
});
