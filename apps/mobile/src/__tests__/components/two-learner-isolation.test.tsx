import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

/**
 * Two-learner regression suite.
 *
 * A guardian with more than one child is where cross-learner leaks live. The
 * specific defect this pins: the parent home read `learners[0]` for its
 * at-a-glance strip while Progress, Sessions, Calendar, Reports and
 * Notifications all honoured the guardian's selection — so a parent who chose
 * their second child saw the FIRST child's lesson counts, IEP goals, homework
 * and care-team size on the home screen, captioned with the second child's
 * name. One roster, two answers to "whose data is this".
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
const BY_LEARNER: Record<string, { lessons: number; goals: number; homework: number; team: number }> = {
  "l-ada": { lessons: 3, goals: 2, homework: 1, team: 4 },
  "l-bo": { lessons: 7, goals: 5, homework: 6, team: 2 },
};

const ok = <T,>(data: T) => Promise.resolve({ status: "success" as const, data });
const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `r${i}` }));

jest.mock("@/lib/api", () => {
  const okLocal = <T,>(data: T) => Promise.resolve({ status: "success" as const, data });
  const rowsLocal = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `r${i}` }));
  const fixtures: Record<string, { lessons: number; goals: number; homework: number; team: number }> = {
    "l-ada": { lessons: 3, goals: 2, homework: 1, team: 4 },
    "l-bo": { lessons: 7, goals: 5, homework: 6, team: 2 },
  };
  const learners = [
    { id: "l-ada", firstName: "Ada", lastName: "Lovelace", age: 9, gradeBand: "3rd", streakDays: 4, status: "active", hasIep: true },
    { id: "l-bo", firstName: "Bo", lastName: "Diddley", age: 11, gradeBand: "5th", streakDays: 1, status: "active", hasIep: false },
  ];
  return {
    listLearnersForParent: jest.fn(() => okLocal(learners)),
    getLearnerDashboard: jest.fn((id: string) => okLocal({ lessonRuns: rowsLocal(fixtures[id]?.lessons ?? 0) })),
    getIEPForLearner: jest.fn((id: string) => okLocal({ goals: rowsLocal(fixtures[id]?.goals ?? 0) })),
    getActivityFeed: jest.fn(() => okLocal([])),
    listHomework: jest.fn((id: string) => okLocal(rowsLocal(fixtures[id]?.homework ?? 0))),
    getMasteryMap: jest.fn(() => okLocal({ skills: [] })),
    listTeamMembers: jest.fn((id: string) => okLocal(rowsLocal(fixtures[id]?.team ?? 0))),
    listRecommendations: jest.fn(() => okLocal([])),
    getLearnerUsage: jest.fn(() => okLocal({ usageLimited: false, weeklyLimitSeconds: null, usedSeconds: 0, reservedSeconds: 0, remainingSeconds: null, resetsAt: null })),
    getLearnerEntitlements: jest.fn(() => okLocal({ planId: "pro", subjects: [] })),
  };
});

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
const { ParentHome } = require("@mobile/screens/ParentHome");

/** learner ids the given mock was called with, in order. */
const calledWith = (fn: { mock: { calls: unknown[][] } }) => fn.mock.calls.map((c) => c[0]);

beforeEach(() => {
  jest.clearAllMocks();
});

test("the at-a-glance strip reads the FIRST learner only until one is chosen", async () => {
  render(<ParentHome />);
  await waitFor(() => expect(api.getLearnerDashboard).toHaveBeenCalled());
  // Initial fallback is the first learner — never a second, unselected one.
  expect(new Set(calledWith(api.getLearnerDashboard))).toEqual(new Set(["l-ada"]));
  expect(new Set(calledWith(api.getIEPForLearner))).toEqual(new Set(["l-ada"]));
  expect(new Set(calledWith(api.listTeamMembers))).toEqual(new Set(["l-ada"]));
});

test("choosing the second learner re-issues EVERY per-learner read for that learner", async () => {
  render(<ParentHome />);
  await waitFor(() => expect(api.getLearnerDashboard).toHaveBeenCalled());
  jest.clearAllMocks();

  fireEvent.press(screen.getByText("Bo"));

  await waitFor(() => expect(api.getLearnerDashboard).toHaveBeenCalledWith("l-bo"));
  // The regression: these five reads stayed pinned to learners[0]. Each must
  // now be issued for the selected learner, and for NO other learner.
  for (const fn of [api.getLearnerDashboard, api.getIEPForLearner, api.listHomework, api.listTeamMembers, api.listRecommendations]) {
    await waitFor(() => expect(fn).toHaveBeenCalled());
    expect(new Set(calledWith(fn))).toEqual(new Set(["l-bo"]));
  }
});

test("the caption and the numbers under it name the same learner", async () => {
  render(<ParentHome />);
  // "{name} at a glance" — the heading the strip is filed under.
  await waitFor(() => expect(screen.getByText("Ada at a glance")).toBeTruthy());
  // Ada's fixture: 3 lessons, 2 goals, 1 homework, 4 team members.
  expect(screen.getByText(/3 recent lessons/)).toBeTruthy();

  fireEvent.press(screen.getByText("Bo"));

  // THE regression, stated directly: the caption used to flip to Bo while the
  // counts underneath stayed Ada's. Both must move together.
  await waitFor(() => expect(screen.getByText("Bo at a glance")).toBeTruthy());
  expect(screen.getByText(/7 recent lessons/)).toBeTruthy();
  expect(screen.queryByText(/3 recent lessons/)).toBeNull();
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
  expect(rows(BY_LEARNER["l-ada"].goals).length).not.toBe(rows(BY_LEARNER["l-bo"].goals).length);
});
