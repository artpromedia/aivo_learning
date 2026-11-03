import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

/**
 * flows-mobile redesign: Baseline Readiness Center unavailable + retry. Retry
 * re-runs the real readiness read; no ready banner/CTA renders until the
 * server returns canonical readiness that says canStart.
 */

jest.mock("@/lib/api", () => ({
  getLearner: jest.fn(),
  getBaselineReadiness: jest.fn(),
  remindBaselineContributor: jest.fn(),
  waiveBaselineRequirement: jest.fn(),
  reinstateBaselineRequirement: jest.fn(),
  getBaselineReadinessHistory: jest.fn(),
}));

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    detail: { kind: "learner", id: "l-mira", title: "Mira Sample" },
    activeLearnerId: "l-mira",
    role: "parent",
    screen: "readiness",
    scenario: "populated",
    setScreen: jest.fn(),
    navigate: jest.fn(),
    goBack: jest.fn(() => true),
    canGoBack: true,
  }),
  useLearnerApiId: () => "l-mira",
  useSessionUserId: () => "parent-1",
}));

import { BaselineReadiness } from "@mobile/screens/BaselineReadiness";
import * as api from "@/lib/api";

const getLearnerMock = api.getLearner as unknown as jest.Mock;
const getReadinessMock = api.getBaselineReadiness as unknown as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  getLearnerMock.mockResolvedValue({ status: "success", data: { id: "l-mira", firstName: "Mira", lastName: "Sample" } });
});

describe("BaselineReadiness states (flows-mobile)", () => {
  it("unavailable + retry: never shows a ready banner until the server returns readiness", async () => {
    getReadinessMock
      .mockResolvedValueOnce({ status: "error", error: { code: "SERVICE_UNREACHABLE" } })
      .mockResolvedValueOnce({
        status: "success",
        data: {
          learnerId: "l-mira", requirementSetId: "set-1", requirementSetVersion: 1, policyHash: "h",
          canStart: false, canFinalize: false, status: "waiting_for_required_inputs",
          required: [], optional: [], blockers: [], nextActions: [],
          evaluatedAt: "2026-07-30T12:00:00.000Z", readinessVersion: "baseline-readiness-2.0",
        },
      });
    render(<BaselineReadiness />);
    const retry = await screen.findByText("Retry");
    expect(screen.queryByTestId("readiness-handoff-cta")).toBeNull();
    fireEvent.press(retry);
    await waitFor(() => expect(getReadinessMock).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByText("Retry")).toBeNull());
    expect(screen.queryByTestId("readiness-handoff-cta")).toBeNull();
  });
});
