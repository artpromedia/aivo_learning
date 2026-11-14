import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { mockUseData, resetTestState } from "./test-utils";
import { TeacherWeekly } from "@mobile/screens/TeacherWeekly";

const mockResolveWeeklyPlanConflict = jest.fn();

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

describe("TeacherWeekly", () => {
  beforeEach(() => {
    resetTestState();
    mockResolveWeeklyPlanConflict.mockReset();
    mockUseData.mockReturnValue({ status: "success", data: [], reload: jest.fn() });
  });

  it("renders the weekly learning root with an empty context read", () => {
    render(<TeacherWeekly />);
    expect(screen.getByTestId("weekly-root")).toBeTruthy();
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
