import * as React from "react";
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react-native";
import * as WebBrowser from "expo-web-browser";

jest.mock("expo-web-browser", () => ({
  openBrowserAsync: jest.fn(),
  getCustomTabsSupportingBrowsersAsync: jest.fn(),
}));

const route = { current: null as { screen: string; params: Record<string, string>; query: Record<string, string>; subview?: string } | null };
const active = { current: "learner-a" };
const mockNavigate = jest.fn();
const mockNativeOverview = jest.fn();
const mockFeedFetch = jest.fn((_role: string, learnerId?: string) =>
  learnerId === "learner-a" ? mockFeeds.a.promise : mockFeeds.b,
);
const learners = [
  { id: "learner-a", name: "Learner A", firstName: "Learner A", hasIep: true },
  { id: "learner-b", name: "Learner B", firstName: "Learner B", hasIep: true },
];
const sessions = [
  { id: "session-a", learnerId: "learner-a", title: "Session A", kind: "therapy", startsAt: "2026-10-01T10:00:00Z", endsAt: null, hasNote: false },
  { id: "session-b", learnerId: "learner-b", title: "Session B", kind: "therapy", startsAt: "2026-10-02T10:00:00Z", endsAt: null, hasNote: false },
];
const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
};

jest.mock("@mobile/AppContext", () => ({
  useRouteIntent: (screen: string) => route.current?.screen === screen ? route.current : null,
  useSessionTenantId: () => "tenant-1",
  useSessionUserId: () => "caregiver-1",
  useApp: () => ({
    role: "caregiver",
    scenario: "populated",
    activeLearnerId: active.current,
    intent: route.current,
    setActiveLearnerId: (id: string) => { active.current = id; },
    navigate: mockNavigate,
    setDetail: jest.fn(),
    setScreen: jest.fn(),
    registerNavGuard: () => () => {},
  }),
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string, values?: Record<string, unknown>) =>
    `${namespace}.${key}${values ? ` ${JSON.stringify(values)}` : ""}`,
  useLocale: () => ({ locale: "en", dir: "ltr" }),
}));
jest.mock("@mobile/caregiverScope", () => ({
  listCaregiverLearners: jest.fn(() => Promise.resolve({ status: "success", data: learners.map((l) => ({ learnerId: l.id })) })),
  getCaregiverEffective: jest.fn(() => Promise.resolve({ status: "success", data: { permissions: ["caregiver.assignments.view", "caregiver.schedule.view", "caregiver.progress.view", "caregiver.message.teacher"] } })),
  hasPermission: jest.fn(() => true),
}));
jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  return {
    ...actual,
    api: {
      ...actual.api,
      listCaseload: jest.fn(() => Promise.resolve({ status: "success", data: learners })),
      listTherapyGoals: jest.fn((id: string) => Promise.resolve({ status: "success", data: [{ id: `goal-${id}`, title: `Goal ${id}`, description: "Goal description", status: "active", area: "Language", progressPct: null, sessionsDone: 0, sessionsTotal: null, nextReview: null }] })),
      listTherapySessions: jest.fn(() => Promise.resolve({ status: "success", data: sessions })),
      listSessionNotes: jest.fn(() => Promise.resolve({ status: "success", data: [] })),
      listLearnersForParent: jest.fn(() => Promise.resolve({ status: "success", data: [] })),
      getLearner: jest.fn((id: string) => Promise.resolve({ status: "success", data: learners.find((l) => l.id === id) })),
      listCaregiverLearners: jest.fn(() => Promise.resolve({ status: "success", data: learners.map((l) => ({ learnerId: l.id })) })),
      getCaregiverEffective: jest.fn(() => Promise.resolve({ status: "success", data: { permissions: ["caregiver.assignments.view", "caregiver.schedule.view", "caregiver.progress.view", "caregiver.message.teacher"] } })),
      getRoleTasks: jest.fn(),
      listHomework: jest.fn(() => Promise.resolve({ status: "success", data: [] })),
      listSessions: jest.fn(() => Promise.resolve({ status: "success", data: [] })),
      getLearnerEngagement: jest.fn(() => Promise.resolve({ status: "success", data: { week: [] } })),
      getActivityFeed: jest.fn(() => Promise.resolve({ status: "success", data: [] })),
      listConversations: jest.fn(() => Promise.resolve({ status: "success", data: [] })),
    },
  };
});
const taskA = {
  id: "task-a", kind: "shared_assignment_today", learnerId: "learner-a", learnerName: "Learner A",
  subjectId: "assignment-a", subjectType: null, dueAt: null, observedAt: "2026-10-01T00:00:00Z",
  source: "test", labelKey: "caregiver.home.assignmentToday", actions: [{ id: "open_assignment", href: "", native: { screen: "assignments" }, primary: true }],
};
const taskB = { ...taskA, id: "task-b", learnerId: "learner-b", learnerName: "Learner B", subjectId: "assignment-b" };
const mockFeeds = { a: deferred<unknown>(), b: Promise.resolve({ status: "success", data: { tasks: [taskB], coverage: [], role: "caregiver", viewerUserId: "caregiver-1", generatedAt: "2026-10-01T00:00:00Z" } }) };
jest.mock("@mobile/lib/roleTaskPagination", () => ({
  getCompleteRoleTaskFeed: (...args: [string, string?]) => mockFeedFetch(...args),
}));
jest.mock("@mobile/lib/api/nativeParity", () => ({
  fetchNativeFamilyOverview: (...args: unknown[]) => mockNativeOverview(...args),
  fetchNativePlanChanges: jest.fn(),
  fetchNativeWeeklyDigest: (...args: unknown[]) => mockNativeOverview(...args),
  listNativeTutorMemories: jest.fn(),
  deleteNativeTutorMemory: jest.fn(),
}));

import { TherapistGoals } from "@mobile/screens/TherapistGoals";
import { TherapistSessions } from "@mobile/screens/TherapistSessions";
import { TherapistNotes } from "@mobile/screens/TherapistNotes";
import { CaregiverHome } from "@mobile/screens/CaregiverHome";
import { ParentAdaptiveDetail } from "@mobile/screens/ParentAdaptiveDetail";
import { WebHandoff } from "@mobile/screens/WebHandoff";
import { api } from "@mobile/shared";

describe("D4 mounted intent consumers", () => {
  beforeEach(() => { route.current = null; active.current = "learner-a"; jest.clearAllMocks(); });

  it("switches goals, sessions, and notes to the exact warm intent record", async () => {
    route.current = { screen: "goals", params: { learnerId: "learner-a" } };
    const goals = render(<TherapistGoals />);
    await screen.findByText(/Goal learner-a/);
    await act(async () => {
      route.current = { screen: "goals", params: { learnerId: "learner-b" } };
      goals.rerender(<TherapistGoals />);
    });
    await screen.findByText(/Goal learner-b/);
    goals.unmount();

    route.current = { screen: "sessions", params: { learnerId: "learner-a", sessionId: "session-a" } };
    const session = render(<TherapistSessions />);
    await screen.findByText("Session A");
    await act(async () => {
      route.current = { screen: "sessions", params: { learnerId: "learner-b", sessionId: "session-b" } };
      session.rerender(<TherapistSessions />);
    });
    await screen.findByText("Session B");
    session.unmount();

    route.current = { screen: "notes", params: { learnerId: "learner-a", sessionId: "session-a" } };
    const notes = render(<TherapistNotes />);
    await screen.findByDisplayValue("");
    await act(async () => {
      route.current = { screen: "notes", params: { learnerId: "learner-b", sessionId: "session-b" } };
      notes.rerender(<TherapistNotes />);
      await Promise.resolve();
    });
    expect(screen.getByLabelText(/Learner B/)).toBeTruthy();
    expect(api.listSessionNotes).toHaveBeenCalledWith({ sessionId: "session-b" });
  });

  it("shows named recovery for a missing exact record", async () => {
    route.current = { screen: "goals", params: { learnerId: "missing" } };
    render(<TherapistGoals />);
    await screen.findByText("mobile.states.errorBody");
  });

  it("shows named recovery for missing session and notes intents", async () => {
    route.current = { screen: "sessions", params: { learnerId: "learner-a", sessionId: "missing-session" } };
    const sessionsView = render(<TherapistSessions />);
    await waitFor(() => expect(screen.getAllByText("mobile.states.errorBody").length).toBeGreaterThan(0));
    sessionsView.unmount();

    route.current = { screen: "notes", params: { learnerId: "learner-a", sessionId: "missing-session" } };
    render(<TherapistNotes />);
    await waitFor(() => expect(screen.getAllByText("mobile.states.errorBody").length).toBeGreaterThan(0));
  });

  it("keeps the legacy first-client fallback only when no exact intent is present", async () => {
    active.current = "not-on-caseload";
    route.current = null;
    render(<TherapistGoals />);
    await screen.findByText(/Goal learner-a/);
  });

  it("drops learner A's late task response after switching to learner B", async () => {
    route.current = null;
    const rendered = render(<CaregiverHome />);
    await screen.findByTestId("caregiver-learner-learner-b");
    expect(screen.getByTestId("caregiver-learner-learner-b")).toBeTruthy();
    fireEvent.press(screen.getByTestId("caregiver-learner-learner-b"));
    act(() => {
      rendered.rerender(<CaregiverHome />);
    });
    const taskButton = await screen.findByLabelText(/caregiver\.home\.assignmentToday.*Learner B/);
    fireEvent.press(taskButton);
    expect(mockNavigate).toHaveBeenCalledWith("assignments", expect.objectContaining({
      intent: expect.objectContaining({ params: expect.objectContaining({ learnerId: "learner-b", assignmentId: "assignment-b" }) }),
    }));
    act(() => {
      mockFeeds.a.resolve({ status: "success", data: { tasks: [taskA], coverage: [], role: "caregiver", viewerUserId: "caregiver-1", generatedAt: "2026-10-01T00:00:00Z" } });
    });
    expect(screen.queryByLabelText(/caregiver\.home\.assignmentToday.*Learner A/)).toBeNull();
  });

  it("removes legacy decision filters from review-queue handoffs and marks the pending-only notice", async () => {
    route.current = {
      screen: "web-handoff",
      canonicalPath: "/teacher/review-queue?learner=learner-a&status=confirmed&filter=all",
      params: { path: "/teacher/review-queue?learner=learner-a&status=confirmed&filter=all" },
      query: { learner: "learner-a" },
    };
    const openBrowser = jest.mocked(WebBrowser.openBrowserAsync);
    openBrowser.mockReset().mockResolvedValue({ type: "opened" } as WebBrowser.WebBrowserResult);
    render(<WebHandoff />);

    expect(screen.getByText('mobile.pages.webHandoff.learner {"learner":"learner-a"}')).toBeTruthy();
    const openButton = screen.getByRole("button", { name: "mobile.pages.webHandoff.open" });
    expect(openButton.props.accessibilityState?.disabled).not.toBe(true);
    await act(async () => fireEvent.press(openButton));
    expect(openBrowser).toHaveBeenCalledWith(
      "https://app.aivolearning.com/teacher/review-queue?learner=learner-a&pendingOnly=1",
    );
  });

  it("marks a pending-only notice when a decision filter arrives in the route intent query", async () => {
    route.current = {
      screen: "web-handoff",
      canonicalPath: "/teacher/review-queue",
      params: { path: "/teacher/review-queue" },
      query: { status: "confirmed" },
    };
    const openBrowser = jest.mocked(WebBrowser.openBrowserAsync);
    openBrowser.mockReset().mockResolvedValue({ type: "opened" } as WebBrowser.WebBrowserResult);
    render(<WebHandoff />);

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "mobile.pages.webHandoff.open" })));
    expect(openBrowser).toHaveBeenCalledWith(
      "https://app.aivolearning.com/teacher/review-queue?pendingOnly=1",
    );
  });

  it("distinguishes unavailable this-week evidence from confirmed empty evidence", async () => {
    route.current = { screen: "parent-adaptive", subview: "this-week", params: { learnerId: "learner-a" } };
    mockNativeOverview.mockResolvedValue({
      state: "live",
      data: {
        learnerFirstName: "Learner A",
        activeDays: { state: "unavailable", count: null },
        completed: { state: "unavailable", items: [] },
        skillsTouched: { state: "not-enough-evidence", items: [] },
        remembered: { state: "not-enough-evidence", items: [] },
        broughtBack: { state: "not-enough-evidence", items: [] },
        upcomingReviews: { state: "not-enough-evidence", items: [] },
        choices: { state: "not-enough-evidence", items: [] },
      },
    });

    render(<ParentAdaptiveDetail />);
    await screen.findByTestId("parent-this-week");
    expect(screen.getAllByText("parentAdaptive.overview.activity.unavailable").length).toBeGreaterThan(0);
    expect(screen.getByText(/parentAdaptive\.overview\.skills\.empty/)).toBeTruthy();
    expect(screen.queryByText(/daysLabel/)).toBeNull();
  });

  it("shows missing section labels even when the digest is confirmed empty", async () => {
    route.current = { screen: "parent-adaptive", subview: "digest", params: { learnerId: "learner-a" } };
    mockNativeOverview.mockResolvedValue({
      state: "not-enough-evidence",
      data: {
        learnerFirstName: "Learner A",
        learningDays: null,
        sections: [
          { key: "celebrations", state: "not-enough-evidence", items: [] },
          { key: "newLearning", state: "not-enough-evidence", items: [] },
        ],
        missing: ["celebrations", "newLearning"],
      },
    });
    render(<ParentAdaptiveDetail />);

    await screen.findByTestId("parent-weekly-digest");
    expect(screen.getByText("parentAdaptive.digest.emptyTitle")).toBeTruthy();
    expect(screen.getByText(/parentAdaptive\.digest\.missingFor.*sections\.celebrations.*sections\.newLearning/)).toBeTruthy();
  });

  it("keeps unavailable digest sections distinct from empty sections", async () => {
    route.current = { screen: "parent-adaptive", subview: "digest", params: { learnerId: "learner-a" } };
    mockNativeOverview.mockResolvedValue({
      state: "not-enough-evidence",
      data: {
        learnerFirstName: "Learner A",
        learningDays: null,
        sections: [
          { key: "celebrations", state: "unavailable", items: [] },
          { key: "newLearning", state: "not-enough-evidence", items: [] },
          { key: "rememberedLater", state: "not-enough-evidence", items: [] },
          { key: "supportsHelped", state: "not-enough-evidence", items: [] },
          { key: "upcoming", state: "not-enough-evidence", items: [] },
        ],
        missing: ["newLearning", "rememberedLater", "supportsHelped", "upcoming"],
      },
    });

    render(<ParentAdaptiveDetail />);
    await screen.findByTestId("parent-weekly-digest");
    expect(screen.getByText(/digest\.missingFor/).props.children).toContain("parentAdaptive.digest.sections.newLearning");
    expect(screen.getByText("parentAdaptive.digest.sectionUnavailable")).toBeTruthy();
    expect(screen.getByText("parentAdaptive.digest.unavailableTitle")).toBeTruthy();
    expect(screen.queryByText("parentAdaptive.digest.emptyTitle")).toBeNull();
  });
});
