import * as React from "react";
import { render, screen } from "@testing-library/react-native";

const mockUseData = jest.fn();
const mockGetCases = jest.fn();

jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => mockUseData(...args),
}));
jest.mock("@mobile/shared", () => ({
  api: {
    getLearnerSupportCases: (...args: unknown[]) => mockGetCases(...args),
  },
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: () => (key: string) => ({
    title: "Support cases",
    loading: "Loading support cases...",
    empty: "No support cases for this learner.",
    unavailable: "Support case information is temporarily unavailable.",
    stale: "Support case information may be out of date. Reload the latest information.",
    reload: "Reload latest",
    category: "Category",
    status: "Status",
    signalCount: "Signals",
    evidenceCounts: "Evidence counts",
    findingCount: "Findings",
    observationCount: "Observations",
    recommendationCount: "Recommendations",
    createdAt: "Created",
    updatedAt: "Updated",
    lastSignalAt: "Last signal",
    assignedAt: "Assigned",
    acknowledgedAt: "Acknowledged",
    nextActionDueAt: "Next action due",
    reviewDeadlineAt: "Review deadline",
    resolvedAt: "Resolved",
    closedAt: "Closed",
    notReported: "Not reported",
  }[key] ?? key),
}));

import { LearnerSupportCasesCard } from "@mobile/components/LearnerSupportCasesCard";

const caseRow = {
  id: "case-1",
  category: "academic_support",
  status: "open",
  signalCount: 4,
  evidenceRefs: { findingCount: 1, observationCount: 2, recommendationCount: 0 },
  createdAt: "2026-10-20T10:00:00.000Z",
  nextAction: "private narrative must not render",
  ownerUserId: "private-owner-id",
};

beforeEach(() => {
  mockUseData.mockReset();
  mockGetCases.mockReset();
});

describe("LearnerSupportCasesCard (mobile)", () => {
  it("covers loading, forbidden, unavailable, and stale states", () => {
    mockUseData.mockReturnValue({ status: "loading" });
    const { rerender } = render(<LearnerSupportCasesCard learnerId="learner-1" />);
    expect(screen.getByText("Loading support cases...")).toBeTruthy();

    mockUseData.mockReturnValue({ status: "error", error: { code: "SVC_403" } });
    rerender(<LearnerSupportCasesCard learnerId="learner-1" />);
    expect(screen.queryByTestId("learner-support-cases-card")).toBeNull();

    mockUseData.mockReturnValue({ status: "error", error: { code: "SERVICE_UNCONFIGURED" }, reload: jest.fn() });
    rerender(<LearnerSupportCasesCard learnerId="learner-1" />);
    expect(screen.getByText("Support case information is temporarily unavailable.")).toBeTruthy();

    mockUseData.mockReturnValue({ status: "error", error: { code: "SVC_409" }, reload: jest.fn() });
    rerender(<LearnerSupportCasesCard learnerId="learner-1" />);
    expect(screen.getByText(/may be out of date/)).toBeTruthy();
  });

  it("shows the exact empty state and only the projected fields", () => {
    mockUseData.mockReturnValue({ status: "success", data: { cases: [] } });
    const { rerender } = render(<LearnerSupportCasesCard learnerId="learner-1" />);
    expect(screen.getByText("No support cases for this learner.")).toBeTruthy();

    mockUseData.mockReturnValue({ status: "success", data: { cases: [caseRow] } });
    rerender(<LearnerSupportCasesCard learnerId="learner-1" />);
    expect(screen.getByText("Category: academic_support")).toBeTruthy();
    expect(screen.getByText("Status: open")).toBeTruthy();
    expect(screen.getByText("Signals: 4")).toBeTruthy();
    expect(screen.getByText("2026-10-20T10:00:00.000Z")).toBeTruthy();
    expect(screen.queryByText(/private narrative/)).toBeNull();
    expect(screen.queryByText("private-owner-id")).toBeNull();
  });
});
