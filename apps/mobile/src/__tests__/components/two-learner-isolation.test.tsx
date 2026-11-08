import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

/**
 * Two-learner regression suite.
 *
 * A guardian with more than one child is where cross-learner leaks live. The
 * specific defect this pins: the parent home once read `learners[0]` for its
 * per-learner modules while Progress, Sessions, Calendar, Reports and
 * Notifications all honoured the guardian's selection — so a parent who chose
 * their second child saw the FIRST child's data on the home screen, captioned
 * with the second child's name. One roster, two answers to "whose data is
 * this". The recomposed ladder home keys every per-learner read off the same
 * resolved selection.
 *
 * The assertions here are about ISOLATION, not rendering: after a switch, the
 * per-learner reads must have been re-issued for the newly selected learner,
 * and no read may still be showing the other learner's numbers.
 */

const LEARNERS = [
  { id: "l-ada", firstName: "Ada", lastName: "Lovelace", age: 9, gradeBand: "3rd", streakDays: 4, status: "active", hasIep: true },
  { id: "l-bo", firstName: "Bo", lastName: "Diddley", age: 11, gradeBand: "5th", streakDays: 1, status: "active", hasIep: false },
];

/** Per-learner fixtures with DIFFERENT cardinalities, so a leaked read is
 *  visible as a wrong number rather than hidden behind identical shapes. */
const BY_LEARNER: Record<string, { lessons: number; goals: number; homework: number }> = {
  "l-ada": { lessons: 3, goals: 2, homework: 1 },
  "l-bo": { lessons: 7, goals: 5, homework: 6 },
};

const ok = <T,>(data: T) => Promise.resolve({ status: "success" as const, data });
const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `r${i}` }));

jest.mock("@/lib/api", () => {
  const okLocal = <T,>(data: T) => Promise.resolve({ status: "success" as const, data });
  const fixtures: Record<string, { lessons: number; goals: number; homework: number }> = {
    "l-ada": { lessons: 3, goals: 2, homework: 1 },
    "l-bo": { lessons: 7, goals: 5, homework: 6 },
  };
  const learners = [
    { id: "l-ada", firstName: "Ada", lastName: "Lovelace", age: 9, gradeBand: "3rd", streakDays: 4, status: "active", hasIep: true },
    { id: "l-bo", firstName: "Bo", lastName: "Diddley", age: 11, gradeBand: "5th", streakDays: 1, status: "active", hasIep: false },
  ];
  // Open (workable) homework rows — COMPLETED/FAILED must not count.
  const hwRows = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ id: `hw${i}`, status: "READY" }));
  // Real engagement per learner so the Today chips carry per-learner numbers.
  const engagementFor = (id: string) => ({
    currentStreakDays: id === "l-ada" ? 4 : 1,
    lessonsToday: fixtures[id]?.lessons ?? 0,
    minutesToday: 30,
    week: [{ active: true }],
  });
  return {
    listLearnersForParent: jest.fn(() => okLocal(learners)),
    getLearnerDashboard: jest.fn((id: string) =>
      okLocal({
        engagement: engagementFor(id),
        lessonRuns: Array.from({ length: fixtures[id]?.lessons ?? 0 }, (_, i) => ({
          id: `r${i}`,
          status: "completed",
          title: `Lesson ${i}`,
        })),
      }),
    ),
    getIEPForLearner: jest.fn((id: string) =>
      okLocal({ goals: Array.from({ length: fixtures[id]?.goals ?? 0 }, (_, i) => ({ id: `g${i}` })) }),
    ),
    listHomework: jest.fn((id: string) => okLocal(hwRows(fixtures[id]?.homework ?? 0))),
    listRecommendations: jest.fn(() => okLocal([])),
    listSessions: jest.fn(() => okLocal([])),
    listConversations: jest.fn(() => okLocal([])),
    listBrainTasks: jest.fn(() => okLocal({ tasks: [] })),
    getIepTeam: jest.fn(() =>
      okLocal({ profileId: "p1", lifecycleState: "active", currentVersionId: "v1", approval: null }),
    ),
    // Both required inputs complete → the active home renders (not first-run).
    getBrainCloneReadiness: jest.fn(() =>
      okLocal({
        sources: [
          { type: "parent_report", status: "complete", required: true, label: "Parent assessment" },
          { type: "learner_baseline", status: "complete", required: true, label: "Learner baseline" },
        ],
      }),
    ),
    listFindings: jest.fn(() => okLocal([])),
    // Canonical baseline readiness (ADR 0014): both required inputs are in, so
    // the active home renders (not the honest-waiting first-run card).
    getBaselineReadiness: jest.fn((id: string) =>
      okLocal({
        learnerId: id,
        status: "ready",
        canStart: true,
        canFinalize: true,
        required: [],
        optional: [],
        blockers: [],
        nextActions: [],
        evaluatedAt: new Date().toISOString(),
        readinessVersion: "baseline-readiness-2.0",
      }),
    ),
  };
});

// The explainability insight is read from its own module — mock it so the
// home never issues a real fetch in the harness.
jest.mock("@/lib/api/adaptive-learning", () => ({
  listAdaptationExplainability: jest.fn(() =>
    Promise.resolve({ status: "success" as const, data: [] }),
  ),
}));

jest.mock("@/lib/api/onboarding-projection", () => ({
  getAdaptiveOnboardingProjection: jest.fn((learnerId: string) =>
    Promise.resolve({
      status: "success",
      data: {
        learnerId,
        stages: [
          { id: "parent_assessment", status: "complete" },
          { id: "baseline", status: "complete" },
        ],
      },
    }),
  ),
}));

/** A minimal AppContext stand-in that keeps the real selection semantics: the
 *  chosen learner is state, and every consumer reads the same value. */
jest.mock("@mobile/AppContext", () => {
  const React2 = jest.requireActual("react");
  return {
    AppProvider: ({ children }: { children: unknown }) => React2.createElement(React2.Fragment, null, children),
    useApp: () => {
      const [activeLearnerId, setActiveLearnerId] = React2.useState<string | null>(null);
      return {
        activeLearnerId,
        setActiveLearnerId,
        currentUser: { userId: "parent-1", tenantId: "t1", role: "parent", firstName: "Grace" },
        role: "parent",
        screen: "home",
        scenario: "populated",
        setScreen: jest.fn(),
        setDetail: jest.fn(),
        navigate: jest.fn(),
      };
    },
    useSessionUserId: () => "parent-1",
    useSessionTenantId: () => "t1",
  };
});

// eslint-disable-next-line @typescript-eslint/no-var-requires
const api = require("@/lib/api");
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { getAdaptiveOnboardingProjection } = require("@/lib/api/onboarding-projection");
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { ParentHome } = require("@mobile/screens/ParentHome");

/** learner ids the given mock was called with, in order. */
const calledWith = (fn: { mock: { calls: unknown[][] } }) => fn.mock.calls.map((c) => c[0]);

beforeEach(() => {
  jest.clearAllMocks();
});

test("the home reads the FIRST learner only until one is chosen", async () => {
  render(<ParentHome />);
  await waitFor(() => expect(api.getLearnerDashboard).toHaveBeenCalled());
  // Initial fallback is the first learner — never a second, unselected one.
  expect(new Set(calledWith(api.getLearnerDashboard))).toEqual(new Set(["l-ada"]));
  expect(new Set(calledWith(api.getIEPForLearner))).toEqual(new Set(["l-ada"]));
  expect(new Set(calledWith(api.listSessions))).toEqual(new Set(["l-ada"]));
});

test("choosing the second learner re-issues EVERY per-learner read for that learner", async () => {
  render(<ParentHome />);
  await waitFor(() => expect(api.getLearnerDashboard).toHaveBeenCalled());
  jest.clearAllMocks();

  fireEvent.press(screen.getByText("Bo"));

  await waitFor(() => expect(api.getLearnerDashboard).toHaveBeenCalledWith("l-bo"));
  // The regression: per-learner reads stayed pinned to learners[0]. Each must
  // now be issued for the selected learner, and for NO other learner.
  for (const fn of [
    api.getLearnerDashboard,
    api.getIEPForLearner,
    api.listHomework,
    api.listRecommendations,
    api.listSessions,
    api.getIepTeam,
    getAdaptiveOnboardingProjection,
  ]) {
    await waitFor(() => expect(fn).toHaveBeenCalled());
    expect(new Set(calledWith(fn))).toEqual(new Set(["l-bo"]));
  }
});

test("the primary card and the numbers under it name the same learner", async () => {
  render(<ParentHome />);
  // Ladder default with nothing pending: "See {name}'s recent progress".
  await waitFor(() => expect(screen.getByText("See Ada's recent progress")).toBeTruthy());
  // Ada's fixture: 1 open homework task.
  expect(screen.getByText(/Homework: 1 task to support/)).toBeTruthy();

  fireEvent.press(screen.getByText("Bo"));

  // THE regression, stated directly: the caption used to flip to Bo while the
  // counts underneath stayed Ada's. Both must move together.
  await waitFor(() => expect(screen.getByText("See Bo's recent progress")).toBeTruthy());
  await waitFor(() => expect(screen.getByText(/Homework: 6 tasks to support/)).toBeTruthy());
  expect(screen.queryByText(/Homework: 1 task to support/)).toBeNull();
});

test("switching back re-reads the first learner — no stale second-learner data", async () => {
  render(<ParentHome />);
  await waitFor(() => expect(api.getLearnerDashboard).toHaveBeenCalled());

  fireEvent.press(screen.getByText("Bo"));
  await waitFor(() => expect(api.getLearnerDashboard).toHaveBeenCalledWith("l-bo"));

  jest.clearAllMocks();
  fireEvent.press(screen.getByText("Ada"));

  await waitFor(() => expect(api.getLearnerDashboard).toHaveBeenCalledWith("l-ada"));
  expect(new Set(calledWith(api.getLearnerDashboard))).toEqual(new Set(["l-ada"]));
});

test("a selection that is no longer on the roster falls back instead of persisting", async () => {
  // Access revoked between sessions: the stored id is not in the roster the
  // server returns. Rendering it would ask for a learner this guardian can no
  // longer see; the screen must resolve to a learner that IS on the roster.
  api.listLearnersForParent.mockImplementationOnce(() => ok([LEARNERS[0]]));
  render(<ParentHome />);
  await waitFor(() => expect(api.getLearnerDashboard).toHaveBeenCalled());
  expect(calledWith(api.getLearnerDashboard)).not.toContain("l-bo");
});

test("fixture cardinalities differ, so a leaked read cannot pass unnoticed", () => {
  // Guards the test itself: identical fixtures would make every assertion
  // above vacuously true.
  expect(BY_LEARNER["l-ada"]).not.toEqual(BY_LEARNER["l-bo"]);
  expect(rows(BY_LEARNER["l-ada"].homework).length).not.toBe(rows(BY_LEARNER["l-bo"].homework).length);
});
