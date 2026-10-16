import * as React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Alert } from "react-native";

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
  useLocale: () => ({ locale: "en" }),
  useTranslations: (namespace: string) => (key: string) => {
    const messages: Record<string, Record<string, string>> = {
      measurement: {
        loading: "Loading measurement information...",
        participation: "Measurement participation",
        participationForbidden: "Participation information is not available for this learner.",
        participationUnavailable: "Participation information is temporarily unavailable.",
        consentPurpose: "Consent purpose",
        stage: "Stage",
        exit: "Exit",
        notExited: "No exit recorded",
        observations: "Observation counts",
        window: "Window",
        independent: "Independent",
        supported: "Supported",
        accessBarrier: "Access barrier",
        notAssessed: "Not assessed",
        withdraw: "Withdraw participation",
        withdrawTitle: "Withdraw participation?",
        withdrawBody: "Past observations will be kept. This withdraws the learner from future participation.",
        cancel: "Cancel",
        confirmWithdraw: "Withdraw",
        withdrawalRecorded: "Withdrawal result",
        exitReason: "Exit reason",
        reloadLatest: "Reload latest",
        notReported: "Not reported",
        operationalPilot: "Operational pilot",
        researchStudy: "Research study",
      },
      productSuccessLabels: {
        other: "Other",
        recordedAt: "Recorded",
        pastObservationsKept: "Past observations are kept",
        guardianWithdrawalReason: "You withdrew from this study",
        "measurementStages.assessed": "Assessed",
        "measurementExits.withdrawn": "Withdrawn",
      },
    };
    return messages[namespace]?.[key] ?? key;
  },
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
    { window: "baseline", evidenceClass: "barrier", count: 1 },
    { window: "baseline", evidenceClass: "unassessed", count: 1 },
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
    expect(screen.getByText("Loading measurement information...")).toBeTruthy();

    mockUseData.mockReturnValue({ status: "error", error: { code: "SVC_403" }, reload: jest.fn() });
    rerender(<MeasurementParticipationCard learnerId="l1" />);
    expect(screen.getByText("Participation information is not available for this learner.")).toBeTruthy();

    mockUseData.mockReturnValue({ status: "error", error: { code: "SVC_503" }, reload: jest.fn() });
    rerender(<MeasurementParticipationCard learnerId="l1" />);
    expect(screen.getByText("Participation information is temporarily unavailable.")).toBeTruthy();
  });

  it("hides an empty list and renders all four evidence classes separately", () => {
    mockUseData.mockReturnValue({ status: "success", data: { participants: [] } });
    const empty = render(<MeasurementParticipationCard learnerId="l1" />);
    expect(empty.queryByText("participation")).toBeNull();

    mockUseData.mockReturnValue({ status: "success", data: { participants: [participant] } });
    empty.rerender(<MeasurementParticipationCard learnerId="l1" />);
    expect(screen.getByText("To understand reading access")).toBeTruthy();
    expect(screen.getByText("Stage: Assessed")).toBeTruthy();
    expect(screen.getByText("Independent")).toBeTruthy();
    expect(screen.getByText("Supported")).toBeTruthy();
    expect(screen.getByText("Access barrier")).toBeTruthy();
    expect(screen.getByText("Not assessed")).toBeTruthy();
    expect(screen.getByTestId("measurement-evidence-count-baseline-barrier").props.children).toBe(1);
    expect(screen.getByTestId("measurement-evidence-count-baseline-unassessed").props.children).toBe(1);
    expect(screen.queryByText("Not reported")).toBeNull();
    expect(screen.getByTestId("measurement-participation-card")).toBeTruthy();
  });

  it("normalizes guardian exit reasons and displays a localized withdrawal receipt", async () => {
    const guardianWithdrawal = { ...participant, exit: "withdrawn", exitReason: "guardian_withdrawal:requested" };
    mockUseData.mockReturnValue({ status: "success", data: { participants: [guardianWithdrawal] } });
    const view = render(<MeasurementParticipationCard learnerId="l1" />);
    expect(screen.getByText(/You withdrew from this study/)).toBeTruthy();
    expect(screen.queryByText(/guardian_withdrawal/)).toBeNull();

    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    mockUseData.mockReturnValue({ status: "success", data: { participants: [participant] } });
    view.rerender(<MeasurementParticipationCard learnerId="l1" />);
    fireEvent.press(screen.getByText("Withdraw participation"));
    const buttons = alert.mock.calls[0]?.[2] ?? [];
    mockWithdraw.mockResolvedValue({
      status: "success",
      data: { participant: { id: "part-1", exit: "withdrawn", updatedAt: "2025-01-02T03:04:00.000Z" } },
    });
    await act(async () => {
      buttons.find((button) => button.text === "Withdraw")?.onPress?.();
      await Promise.resolve();
    });
    await waitFor(() => expect(screen.getByText("Past observations are kept")).toBeTruthy());
    expect(screen.getByText("Exit: Withdrawn")).toBeTruthy();
    expect(screen.queryByText(/\{/)).toBeNull();
    expect(screen.queryByText("2025-01-02T03:04:00.000Z")).toBeNull();
    alert.mockRestore();
  });

  it("uses the Other fallback for unknown stages and exits and hides operator notes", () => {
    mockUseData.mockReturnValue({
      status: "success",
      data: {
        participants: [{
          ...participant,
          stage: "future_stage",
          exit: "future_exit",
          exitReason: "operator_exclusion:private note",
        }],
      },
    });
    render(<MeasurementParticipationCard learnerId="l1" />);
    expect(screen.getByText("Stage: Other")).toBeTruthy();
    expect(screen.getByText("Exit: Other")).toBeTruthy();
    expect(screen.queryByText(/future_stage|operator_exclusion/)).toBeNull();
  });
});
