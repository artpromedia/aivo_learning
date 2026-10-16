import * as React from "react";
import { render, screen } from "@testing-library/react-native";

const mockUseData = jest.fn();
const mockWithdraw = jest.fn();

jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => mockUseData(...args),
}));

jest.mock("@mobile/shared", () => ({
  api: {
    withdrawLearnerMeasurementParticipation: (...args: unknown[]) => mockWithdraw(...args),
  },
}));

jest.mock("@mobile/i18n", () => ({
  useTranslations: () => (key: string) => key,
}));

import { MeasurementParticipationCard } from "@mobile/components/MeasurementParticipationCard";

const participant = {
  participantId: "part-1",
  protocol: {
    id: "p1",
    title: "Reading pilot",
    purpose: "operational_pilot",
    status: "active",
    consentPurpose: "To understand reading access",
  },
  stage: "assessed",
  stageTimes: {},
  exit: null,
  exitReason: null,
  observationCounts: [
    { window: "baseline", evidenceClass: "independent", count: 3 },
    { window: "baseline", evidenceClass: "supported", count: 2 },
    { window: "baseline", evidenceClass: "access_barrier", count: 1 },
    { window: "baseline", evidenceClass: "not_assessed", count: 4 },
  ],
};

beforeEach(() => {
  mockUseData.mockReset();
  mockWithdraw.mockReset();
});

describe("MeasurementParticipationCard (mobile)", () => {
  it("shows loading, forbidden, and unavailable states", () => {
    mockUseData.mockReturnValue({ status: "loading" });
    const { rerender } = render(<MeasurementParticipationCard learnerId="l1" />);
    expect(screen.getByText("loading")).toBeTruthy();

    mockUseData.mockReturnValue({ status: "error", error: { code: "SVC_403" }, reload: jest.fn() });
    rerender(<MeasurementParticipationCard learnerId="l1" />);
    expect(screen.getByText("participationForbidden")).toBeTruthy();

    mockUseData.mockReturnValue({ status: "error", error: { code: "SVC_503" }, reload: jest.fn() });
    rerender(<MeasurementParticipationCard learnerId="l1" />);
    expect(screen.getByText("participationUnavailable")).toBeTruthy();
  });

  it("hides an empty list and renders all four evidence classes separately", () => {
    mockUseData.mockReturnValue({ status: "success", data: { participants: [] } });
    const empty = render(<MeasurementParticipationCard learnerId="l1" />);
    expect(empty.queryByText("participation")).toBeNull();

    mockUseData.mockReturnValue({ status: "success", data: { participants: [participant] } });
    empty.rerender(<MeasurementParticipationCard learnerId="l1" />);
    expect(screen.getByText("To understand reading access")).toBeTruthy();
    expect(screen.getByText("independent")).toBeTruthy();
    expect(screen.getByText("supported")).toBeTruthy();
    expect(screen.getByText("accessBarrier")).toBeTruthy();
    expect(screen.getByText("notAssessed")).toBeTruthy();
    expect(screen.getByTestId("measurement-participation-card")).toBeTruthy();
  });
});
