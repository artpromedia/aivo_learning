import * as React from "react";
import { AppState, Platform, type AppStateStatus } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { mockUseData, resetTestState } from "./test-utils";

const mockResolveWeeklyPlanConflict = jest.fn();

jest.mock("expo-web-browser", () => ({
  openBrowserAsync: jest.fn(),
  getCustomTabsSupportingBrowsersAsync: jest.fn(),
}));
jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => require("./test-utils").mockUseData(...args),
}));
jest.mock("@/lib/api/weekly-plans", () => ({
  createWeeklyPlan: jest.fn(),
  correctWeeklyPlan: jest.fn(),
  getLearningContexts: jest.fn(),
  listWeeklyPlans: jest.fn(),
  resolveWeeklyPlanConflict: (...args: unknown[]) => mockResolveWeeklyPlanConflict(...args),
  withdrawWeeklyPlan: jest.fn(),
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
}));

import { TeacherWeekly } from "@mobile/screens/TeacherWeekly";

const openBrowser = jest.mocked(WebBrowser.openBrowserAsync);
const getCustomTabsBrowsers = jest.mocked(WebBrowser.getCustomTabsSupportingBrowsersAsync);

describe("TeacherWeekly", () => {
  let foreground: ((state: AppStateStatus) => void) | null = null;

  beforeEach(() => {
    resetTestState();
    foreground = null;
    mockResolveWeeklyPlanConflict.mockReset();
    openBrowser.mockReset().mockResolvedValue({ type: "opened" } as WebBrowser.WebBrowserResult);
    getCustomTabsBrowsers.mockReset().mockResolvedValue({
      preferredBrowserPackage: "com.android.chrome",
      defaultBrowserPackage: "com.android.chrome",
      browserPackages: ["com.android.chrome"],
      servicePackages: ["com.android.chrome"],
    });
    jest.spyOn(AppState, "addEventListener").mockImplementation((_event, listener) => {
      foreground = listener;
      return { remove: jest.fn() };
    });
    mockUseData.mockReturnValue({ status: "success", data: [], reload: jest.fn() });
  });

  afterEach(() => jest.restoreAllMocks());

  it("renders the weekly learning root with an empty context read", () => {
    render(<TeacherWeekly />);
    expect(screen.getByTestId("weekly-root")).toBeTruthy();
  });

  it("opens the class-sync web handoff via expo-web-browser on app.aivolearning.com and reloads on return", async () => {
    const reloadPlans = jest.fn();
    const reloadOverview = jest.fn();
    const classroomContext = {
      kind: "classroom" as const,
      id: "class-42",
      name: "Grade 4 Math",
      subject: "math",
      setting: "school" as const,
    };
    const overviewData = {
      provider: "none" as const,
      syllabus: null,
      focus: null,
      counts: { needsLook: 0 },
    };
    mockUseData
      .mockReturnValueOnce({ status: "success", data: [classroomContext], reload: jest.fn() })
      .mockReturnValueOnce({ status: "success", data: [], reload: reloadPlans })
      .mockReturnValueOnce({ status: "success", data: overviewData, reload: reloadOverview });

    render(<TeacherWeekly />);
    fireEvent.press(screen.getByTestId("class-sync-open-web"));
    await waitFor(() =>
      expect(openBrowser).toHaveBeenCalledWith("https://app.aivolearning.com/teacher/classroom-sync?classId=class-42"),
    );

    await act(async () => {
      foreground?.("active");
    });
    expect(reloadPlans).toHaveBeenCalledTimes(1);
    expect(reloadOverview).toHaveBeenCalledTimes(1);
  });

  it("targets the Custom Tabs browser package explicitly on Android for class-sync handoff", async () => {
    const originalOS = Platform.OS;
    Object.defineProperty(Platform, "OS", { configurable: true, value: "android" });
    try {
      const classroomContext = {
        kind: "classroom" as const,
        id: "class-42",
        name: "Grade 4 Math",
        subject: "math",
        setting: "school" as const,
      };
      const overviewData = {
        provider: "none" as const,
        syllabus: null,
        focus: null,
        counts: { needsLook: 0 },
      };
      mockUseData
        .mockReturnValueOnce({ status: "success", data: [classroomContext], reload: jest.fn() })
        .mockReturnValueOnce({ status: "success", data: [], reload: jest.fn() })
        .mockReturnValueOnce({ status: "success", data: overviewData, reload: jest.fn() });

      render(<TeacherWeekly />);
      fireEvent.press(screen.getByTestId("class-sync-open-web"));
      await waitFor(() =>
        expect(openBrowser).toHaveBeenCalledWith(
          "https://app.aivolearning.com/teacher/classroom-sync?classId=class-42",
          { browserPackage: "com.android.chrome" },
        ),
      );
    } finally {
      Object.defineProperty(Platform, "OS", { configurable: true, value: originalOS });
    }
  });

  it.each([
    ["returns no browser", () => getCustomTabsBrowsers.mockResolvedValueOnce({ preferredBrowserPackage: undefined, defaultBrowserPackage: undefined, browserPackages: [], servicePackages: [] })],
    ["throws", () => getCustomTabsBrowsers.mockRejectedValueOnce(new Error("PackageManager unavailable"))],
  ])("shows launchFailed with selectable link, Share link, and Retry when Android browser lookup %s", async (_label, setup) => {
    const originalOS = Platform.OS;
    Object.defineProperty(Platform, "OS", { configurable: true, value: "android" });
    setup();
    try {
      const classroomContext = {
        kind: "classroom" as const,
        id: "class-42",
        name: "Grade 4 Math",
        subject: "math",
        setting: "school" as const,
      };
      const overviewData = {
        provider: "none" as const,
        syllabus: null,
        focus: null,
        counts: { needsLook: 0 },
      };
      mockUseData.mockImplementation((_loader: unknown, deps: unknown[], initial: unknown) => {
        if (initial === null) return { status: "success", data: overviewData, reload: jest.fn() };
        if (Array.isArray(deps) && deps.length === 0) return { status: "success", data: [classroomContext], reload: jest.fn() };
        return { status: "success", data: [], reload: jest.fn() };
      });

      render(<TeacherWeekly />);
      fireEvent.press(screen.getByTestId("class-sync-open-web"));
      expect(await screen.findByText("mobile.pages.webHandoff.launchFailed")).toBeTruthy();
      expect(screen.getByText("https://app.aivolearning.com/teacher/classroom-sync?classId=class-42")).toBeTruthy();
      expect(screen.getByRole("button", { name: "mobile.pages.webHandoff.shareLink" })).toBeTruthy();
      expect(screen.getByTestId("class-sync-open-web")).toHaveTextContent("mobile.pages.webHandoff.retry");
      expect(openBrowser).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(Platform, "OS", { configurable: true, value: originalOS });
    }
  });

  it("sends both plan revisions when resolving a conflict", async () => {
    const existing = weeklyPlan({ id: "plan-old", revision: 5 });
    const conflicted = weeklyPlan({
      id: "plan-new",
      revision: 2,
      state: "CONFLICT",
      status: "conflict",
      conflictWithId: "plan-old",
    });
    mockResolveWeeklyPlanConflict.mockResolvedValue({ status: "success", data: existing });
    renderConflict([conflicted, existing]);

    fireEvent.press(screen.getByRole("button", { name: "teacher.weekly.conflict.keepNew" }));
    await waitFor(() =>
      expect(mockResolveWeeklyPlanConflict).toHaveBeenCalledWith("plan-new", "this", {
        otherPlanId: "plan-old",
        expectedRevisions: { "plan-new": 2, "plan-old": 5 },
      }),
    );
  });

  it("disables both conflict choices when the other plan is missing", () => {
    const conflicted = weeklyPlan({
      id: "plan-new",
      state: "CONFLICT",
      status: "conflict",
      conflictWithId: "plan-old",
    });
    renderConflict([conflicted]);

    const keepNew = screen.getByRole("button", { name: "teacher.weekly.conflict.keepNew" });
    const keepExisting = screen.getByRole("button", { name: "teacher.weekly.conflict.keepExisting" });
    expect(keepNew.props.accessibilityState?.disabled).toBe(true);
    expect(keepExisting.props.accessibilityState?.disabled).toBe(true);
    fireEvent.press(keepNew);
    expect(mockResolveWeeklyPlanConflict).not.toHaveBeenCalled();
  });
});

const context = {
  kind: "learner" as const,
  id: "learner-1",
  name: "Maya Chen",
  subject: "math",
  setting: "direct" as const,
};

function weeklyPlan(overrides: Record<string, unknown>) {
  return {
    id: "plan-1",
    scopeType: "LEARNER" as const,
    scopeId: "learner-1",
    subject: "math",
    curriculumVersionId: null,
    documentId: null,
    timezone: "UTC",
    weekStart: "2026-11-09",
    weekEnd: "2026-11-15",
    objectives: [{ orderIndex: 0, text: "Fractions" }],
    resourceLinks: [],
    state: "READY" as const,
    status: "active" as const,
    needsCorrection: {},
    conflictWithId: null,
    revision: 1,
    updatedAt: "2026-11-08T10:00:00Z",
    ...overrides,
  };
}

function renderConflict(plans: ReturnType<typeof weeklyPlan>[]) {
  mockUseData
    .mockReturnValueOnce({ status: "success", data: [context], reload: jest.fn() })
    .mockReturnValueOnce({ status: "success", data: plans, reload: jest.fn() })
    .mockReturnValueOnce({ status: "success", data: null, reload: jest.fn() });
  render(<TeacherWeekly />);
}
