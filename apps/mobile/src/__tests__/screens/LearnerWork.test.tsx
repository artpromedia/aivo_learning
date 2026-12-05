import * as React from "react";
import { render, waitFor } from "@testing-library/react-native";

let mockRole: "parent" | "teacher" | "therapist" = "teacher";
let mockDetail: string | null = "student-42";
let mockRouteIntent: { screen?: string; params: Record<string, string> } | null = null;
const mockGetScratchPadHistory = jest.fn();

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    role: mockRole,
    detail: mockDetail,
    intent: mockRouteIntent ? { screen: "learner-work", ...mockRouteIntent } : null,
    scenario: "populated",
    currentUser: { userId: "staff-1", role: mockRole },
    activeLearnerId: "parent-own-child-1",
    setActiveLearnerId: jest.fn(),
  }),
  useSessionUserId: () => "staff-1",
}));

jest.mock("@mobile/components/LearnerPicker", () => ({
  useGuardianLearners: () => ({
    scope: "parent",
    list: [{ id: "parent-own-child-1", firstName: "OwnChild" }],
    active: { id: "parent-own-child-1", firstName: "OwnChild" },
    setActiveLearnerId: jest.fn(),
  }),
  LearnerSwitcher: () => null,
}));

jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  return {
    ...actual,
    api: {
      ...actual.api,
      getScratchPadHistory: (...args: unknown[]) => mockGetScratchPadHistory(...args),
    },
  };
});

import { LearnerWork } from "@mobile/screens/LearnerWork";

describe("B16 (RT-39): LearnerWork loads the opened learner for teachers and therapists", () => {
  beforeEach(() => {
    mockRole = "teacher";
    mockDetail = "student-42";
    mockRouteIntent = null;
    mockGetScratchPadHistory.mockReset();
    mockGetScratchPadHistory.mockResolvedValue({ status: "success", data: { history: [] } });
  });

  it("teacher role with detail set calls getScratchPadHistory with detail id, not guardian child", async () => {
    render(<LearnerWork />);
    await waitFor(() => expect(mockGetScratchPadHistory).toHaveBeenCalledWith("student-42"));
    expect(mockGetScratchPadHistory).not.toHaveBeenCalledWith("parent-own-child-1");
  });

  it("teacher role prefers intent.params.learnerId over detail when both are present", async () => {
    mockRouteIntent = { params: { learnerId: "student-99" } };
    render(<LearnerWork />);
    await waitFor(() => expect(mockGetScratchPadHistory).toHaveBeenCalledWith("student-99"));
  });

  it("therapist role with detail set calls getScratchPadHistory with that learner id", async () => {
    mockRole = "therapist";
    mockDetail = "client-7";
    render(<LearnerWork />);
    await waitFor(() => expect(mockGetScratchPadHistory).toHaveBeenCalledWith("client-7"));
  });

  it("parent role continues to load the active guardian learner", async () => {
    mockRole = "parent";
    mockDetail = null;
    render(<LearnerWork />);
    await waitFor(() => expect(mockGetScratchPadHistory).toHaveBeenCalledWith("parent-own-child-1"));
  });
});
