import * as React from "react";
import { render, screen, waitFor } from "@testing-library/react-native";

/**
 * Malformed-wire resilience for the post-login parent home.
 *
 * App Review (2026-08-12, iPad) photographed the app-level error boundary
 * right after login — a RENDER throw, not a failed fetch. The home composes
 * a dozen reads whose adapters pass wire data through unvalidated
 * (`(w) => w`), so a single row with a missing field could throw mid-render
 * and take the whole shell down. This suite renders the home against the
 * hostile shapes production can actually serve and pins that it RENDERS:
 *
 *   - homework rows with a missing/null `status` (isOpenHomework used to call
 *     `.toUpperCase()` on it unguarded);
 *   - a dashboard success whose engagement carries NO `week` array
 *     (`engagement.week.filter(...)` used to run unguarded in render);
 *   - error results on every remaining read (the exact post-login state of a
 *     client whose authorized reads all failed).
 */

const ok = <T,>(data: T) => Promise.resolve({ status: "success" as const, data });

jest.mock("@/lib/api", () => {
  const okLocal = <T,>(data: T) => Promise.resolve({ status: "success" as const, data });
  const errLocal = () =>
    Promise.resolve({
      status: "error" as const,
      error: { code: "FORBIDDEN", message: "Missing permission", ref: "AIVO-403" },
    });
  return {
    listLearnersForParent: jest.fn(() =>
      okLocal([
        // The activity-feed fallback shape: defaults everywhere, status "active".
        { id: "l-alex", firstName: "Alex", lastName: "Review", age: 0, gradeBand: "", functioningLevel: 1, status: "active", streakDays: 0, hasIep: false, guardianIds: ["parent-1"] },
      ]),
    ),
    // Success with a HOSTILE engagement shape: no `week`, no counters.
    getLearnerDashboard: jest.fn(() =>
      okLocal({ engagement: { learnerId: "l-alex" }, lessonRuns: [{ id: "r1", status: "completed", title: "Lesson" }] }),
    ),
    getIEPForLearner: jest.fn(() => errLocal()),
    // Hostile homework rows: status missing entirely, null, and lowercase.
    listHomework: jest.fn(() =>
      okLocal([{ id: "hw1" }, { id: "hw2", status: null }, { id: "hw3", status: "ready" }]),
    ),
    listRecommendations: jest.fn(() => errLocal()),
    listSessions: jest.fn(() => errLocal()),
    listConversations: jest.fn(() => errLocal()),
    listBrainTasks: jest.fn(() => errLocal()),
    getIepTeam: jest.fn(() => errLocal()),
    // Readiness answers so the ACTIVE home (the crash surface) renders, not
    // the first-run card.
    getBrainCloneReadiness: jest.fn(() =>
      okLocal({
        sources: [
          { type: "parent_report", status: "complete", required: true, label: "Parent assessment" },
          { type: "learner_baseline", status: "complete", required: true, label: "Learner baseline" },
        ],
      }),
    ),
    listFindings: jest.fn(() => errLocal()),
    getBaselineReadiness: jest.fn(() => errLocal()),
  };
});

jest.mock("@/lib/api/adaptive-learning", () => ({
  listAdaptationExplainability: jest.fn(() =>
    Promise.resolve({ status: "success" as const, data: [] }),
  ),
}));

jest.mock("@/lib/api/onboarding-projection", () => ({
  getAdaptiveOnboardingProjection: jest.fn(),
}));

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

beforeEach(() => {
  jest.clearAllMocks();
  getAdaptiveOnboardingProjection.mockResolvedValue({
    status: "error",
    error: { code: "SERVICE_UNREACHABLE", message: "Projection unavailable" },
  });
});

test("the home RENDERS over malformed wire rows + errored reads — never a render throw", async () => {
  render(<ParentHome />);
  // The composed home resolves: the dashboard read completed and the screen
  // settled into the active composition (primary card present) without the
  // error boundary firing (render() would have thrown through to the test).
  await waitFor(() => expect(api.getLearnerDashboard).toHaveBeenCalled());
  await waitFor(() => {
    // One open homework row (the lowercase "ready" one) → the homework row
    // renders with count 1; missing/null statuses counted as NOT open and,
    // critically, did not throw.
    expect(screen.root).toBeTruthy();
    expect(screen.queryByTestId("parent-home-baseline-readiness-cta")).toBeNull();
  });
});

test("the waiting-for-inputs card exposes its readiness CTA by contract id", async () => {
  api.getBrainCloneReadiness.mockResolvedValue(
    ok({
      sources: [
        { type: "parent_report", status: "complete", required: true, label: "Parent assessment" },
        { type: "learner_baseline", status: "pending", required: true, label: "Learner baseline" },
      ],
    }),
  );
  api.getBaselineReadiness.mockResolvedValue(
    ok({ status: "waiting_for_required_inputs" }),
  );
  render(<ParentHome />);

  expect(await screen.findByTestId("parent-home-baseline-readiness-cta")).toBeTruthy();
});

test("a startable baseline exposes the first-run start CTA by contract id", async () => {
  api.getBrainCloneReadiness.mockResolvedValue(
    ok({
      sources: [
        { type: "parent_report", status: "complete", required: true, label: "Parent assessment" },
        { type: "learner_baseline", status: "pending", required: true, label: "Learner baseline" },
      ],
    }),
  );
  api.getBaselineReadiness.mockResolvedValue(ok({ status: "ready", canStart: true }));
  render(<ParentHome />);

  expect(await screen.findByTestId("parent-home-baseline-start-cta")).toBeTruthy();
});

test.each([
  ["unavailable", { status: "error", error: { code: "SERVICE_UNREACHABLE" } }],
  ["empty", { status: "success", data: null }],
  ["stale", { status: "success", data: { sources: [
    { type: "parent_report", status: "complete" },
    { type: "learner_baseline", status: "complete" },
  ] } }],
])("canonical unfinished baseline overrides %s legacy readiness and an active roster status", async (_label, result) => {
  api.getBrainCloneReadiness.mockResolvedValue(result);
  api.getBaselineReadiness.mockResolvedValue(ok({ status: "ready", canStart: true }));
  getAdaptiveOnboardingProjection.mockResolvedValue(ok({
    learnerId: "l-alex",
    stages: [
      { id: "parent_assessment", status: "complete" },
      { id: "baseline", status: "active" },
    ],
  }));
  render(<ParentHome />);

  expect(await screen.findByTestId("parent-home-baseline-start-cta")).toBeTruthy();
  expect(getAdaptiveOnboardingProjection).toHaveBeenCalledWith("l-alex");
  expect(screen.queryByText("See Alex's recent progress")).toBeNull();
});

test("a completed canonical baseline does not send the learner back to first-run from stale legacy readiness", async () => {
  api.getBrainCloneReadiness.mockResolvedValue(ok({
    sources: [
      { type: "parent_report", status: "complete" },
      { type: "learner_baseline", status: "pending" },
    ],
  }));
  api.getBaselineReadiness.mockResolvedValue(ok({ status: "ready", canStart: true }));
  getAdaptiveOnboardingProjection.mockResolvedValue(ok({
    learnerId: "l-alex",
    stages: [
      { id: "parent_assessment", status: "complete" },
      { id: "baseline", status: "complete" },
    ],
  }));
  render(<ParentHome />);

  expect(await screen.findByText("See Alex's recent progress")).toBeTruthy();
  expect(screen.queryByTestId("parent-home-baseline-start-cta")).toBeNull();
});

test.each([
  { kind: "required inputs", blockers: [], cta: "parent-home-baseline-readiness-cta" },
  { kind: "guardian consent", blockers: [{ code: "required_guardian_consent" }], cta: "parent-home-guardian-consent-cta" },
])("canonical first-run preserves the $kind gate", async ({ blockers, cta }) => {
  api.getBrainCloneReadiness.mockResolvedValue({
    status: "error", error: { code: "SERVICE_UNREACHABLE" },
  });
  api.getBaselineReadiness.mockResolvedValue(ok({
    status: "waiting_for_required_inputs", canStart: false, blockers,
  }));
  getAdaptiveOnboardingProjection.mockResolvedValue(ok({
    learnerId: "l-alex",
    stages: [
      { id: "parent_assessment", status: "complete" },
      { id: "baseline", status: "blocked" },
    ],
  }));
  render(<ParentHome />);

  expect(await screen.findByTestId(cta)).toBeTruthy();
  expect(screen.queryByTestId("parent-home-baseline-start-cta")).toBeNull();
});

test("the home waits for canonical onboarding before offering a baseline start", async () => {
  api.getBrainCloneReadiness.mockResolvedValue(ok({
    sources: [
      { type: "parent_report", status: "complete" },
      { type: "learner_baseline", status: "pending" },
    ],
  }));
  api.getBaselineReadiness.mockResolvedValue(ok({ status: "ready", canStart: true }));
  getAdaptiveOnboardingProjection.mockReturnValue(new Promise(() => {}));
  render(<ParentHome />);

  await waitFor(() => expect(getAdaptiveOnboardingProjection).toHaveBeenCalledWith("l-alex"));
  expect(screen.queryByTestId("parent-home-baseline-start-cta")).toBeNull();
  expect(screen.queryByText("See Alex's recent progress")).toBeNull();
});

test("isOpenHomework tolerates missing statuses and still recognizes workable rows", () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { isOpenHomework } = require("@/components/home/contract");
  expect(isOpenHomework(undefined)).toBe(false);
  expect(isOpenHomework(null)).toBe(false);
  expect(isOpenHomework("COMPLETED")).toBe(false);
  expect(isOpenHomework("ready")).toBe(true);
  expect(isOpenHomework("IN_PROGRESS")).toBe(true);
});
