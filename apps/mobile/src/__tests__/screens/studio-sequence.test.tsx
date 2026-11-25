import * as React from "react";
import { render, waitFor } from "@testing-library/react-native";
import { StudioSequence } from "@mobile/screens/StudioSequence";

const mockPrepare = jest.fn();
const mockRoute = { current: { params: { occurrenceId: "today-occurrence" }, query: {} as Record<string, string> } };
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    currentUser: { userId: "authenticated-learner", tenantId: "tenant" },
    role: "learner",
    goBack: jest.fn(() => true),
    navigate: jest.fn(),
  }),
  useRouteIntent: () => mockRoute.current,
}));
jest.mock("@aivo/studio-slices/native", () => ({
  StudioStatusScreen: ({ status }: { status: string }) =>
    require("react").createElement(require("react-native").Text, { testID: `studio-status-${status}` }, status),
}));
jest.mock("@mobile/lib/studioSlices/StudioSliceNative", () => ({
  StudioSliceNativeSequence: ({ sequence }: { sequence: { title: string } }) =>
    require("react").createElement(require("react-native").Text, { testID: "served-sequence" }, sequence.title),
}));
jest.mock("@aivo/studio-slices/core", () => ({
  createServedPorts: () => ({ host: {}, ports: {}, journey: {} }),
}));
jest.mock("@mobile/lib/studioSlices/api", () => ({
  createLessonStudioApi: () => ({ prepare: mockPrepare, dispose: jest.fn() }),
}));
jest.mock("@mobile/components/DiscoveryHoldScreen", () => ({
  DiscoveryHoldScreen: () => require("react").createElement(
    require("react-native").Text,
    { testID: "discovery-hold-screen" },
    "Discovery hold",
  ),
}));

describe("native served Studio launch", () => {
  it("shows the Discovery hold screen instead of starting a blocked sequence", async () => {
    mockRoute.current = { params: { occurrenceId: "today-occurrence" }, query: {} };
    mockPrepare.mockRejectedValue({ code: "discovery_review_required" });
    const view = render(<StudioSequence />);
    await waitFor(() => expect(view.getByTestId("discovery-hold-screen")).toBeTruthy());
    expect(view.queryByTestId("served-sequence")).toBeNull();
  });

  it("prepares the explicit Today occurrence with the signed-in learner", async () => {
    mockRoute.current = { params: { occurrenceId: "today-occurrence" }, query: {} };
    mockPrepare.mockResolvedValue({ sequence: { title: "Served sequence", steps: [{}] } });
    const view = render(<StudioSequence />);
    await waitFor(() => expect(mockPrepare).toHaveBeenCalledWith(
      { learnerId: "authenticated-learner", taskOccurrenceId: "today-occurrence" },
      expect.any(AbortSignal),
    ));
    expect(view.getByTestId("served-sequence").props.children).toBe("Served sequence");
  });

  it("uses the assignment launch envelope and expected generation pin", async () => {
    mockRoute.current = { params: { occurrenceId: "assignment-occurrence" }, query: { assignmentId: "assignment-id", expectedGenerationId: "generation-held" } };
    mockPrepare.mockResolvedValue({ sequence: { title: "Assigned sequence", steps: [{}] } });
    render(<StudioSequence />);
    await waitFor(() => expect(mockPrepare).toHaveBeenCalledWith(
      { learnerId: "authenticated-learner", assignmentId: "assignment-id", occurrenceId: "assignment-occurrence", expectedGenerationId: "generation-held" },
      expect.any(AbortSignal),
    ));
  });
});
