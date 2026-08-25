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

jest.mock("@mobile/AppContext", () => {
  const R = jest.requireActual("react") as typeof import("react");
  // The REAL consumed-once ledger (routeCommand.ts) — the mock provider mirrors
  // AppContext.useRouteCommand's shape exactly (address gated through the same
  // ledger, consumed on commit), so the screen under test sees the real
  // address-vs-command contract. Untyped on purpose — the hoisted factory may
  // not reference imported type names (babel-plugin-jest-hoist), and this file
  // is excluded from tsc.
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

// Mock the shared data layer at its source (@/lib/api) — @mobile/shared
// re-exports it as the `api` namespace plus the REAL useResult, which useData
// needs (same pattern as billing-subjects.test.tsx).
jest.mock("@/lib/api", () => {
  const ok = <T,>(data: T) => Promise.resolve({ status: "success" as const, data });
  return {
    listHomework: jest.fn(() => ok(mockAssignments)),
    getLearner: jest.fn(() => ok({ id: "l-alpha", functioningLevel: 1 })),
    startHomeworkSession: jest.fn(() =>
      ok({
        sessionId: "hs-1",
        assignmentId: "as-4",
        tutorSku: "unknown-sku",
        subject: "math",
        adaptedProblems: [{ problem_text: "3 + 4", problem_number: 1 }],
      }),
    ),
    // The shared W3 per-item store (useHomeworkItemProgress) hydrates and
    // writes through these; empty rows = every chip starts "not_seen".
    listHomeworkItemProgress: jest.fn(() => ok([])),
    sendHomeworkItemEvent: jest.fn((_l: string, _a: string, itemIndex: number, event: { type: string }) =>
      ok({ itemIndex, state: event.type === "opened" ? "seen" : "tried", hintStep: 0, updatedAt: "2026-08-20T00:00:00.000Z" }),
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

const { _testLedger } = jest.requireMock("@mobile/AppContext") as { _testLedger: { reset(): void } };

afterEach(() => {
  mockIntent = null;
  mockAssignments = [];
  _testLedger.reset();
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
