import * as React from "react";
import { render, waitFor } from "@testing-library/react-native";
import { StudioSequence } from "@mobile/screens/StudioSequence";

const mockPrepare = jest.fn();
const mockOpenOffline = jest.fn();
const mockRoute = { current: { params: { occurrenceId: "today-occurrence" }, query: {} as Record<string, string> } as {
  params: { occurrenceId: string };
  query: Record<string, string>;
  source?: string;
} };
jest.mock("@mobile/lib/offline", () => ({
  MOBILE_OFFLINE_RESERVE_PREFIX: "offline-reserve:",
  openOfflineMobileReserveEnvelope: (...args: unknown[]) => mockOpenOffline(...args),
  queueOfflineMobileReserveResponse: jest.fn(),
}));
jest.mock("expo-audio", () => ({ createAudioPlayer: jest.fn() }));
jest.mock("@mobile/screens/useStudioAudio", () => ({ useStudioAudio: () => ({}) }));
jest.mock("@mobile/lib/studioSlices/StudioAccess", () => ({
  StudioAccess: ({ children }: { children: React.ReactNode }) => children,
}));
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
  beforeEach(() => {
    mockPrepare.mockReset();
    mockOpenOffline.mockReset();
  });

  it("shows the Discovery hold screen instead of starting a blocked sequence", async () => {
    mockRoute.current = { params: { occurrenceId: "today-occurrence" }, query: {} };
    mockPrepare.mockRejectedValue({ code: "discovery_review_required" });
    const view = render(<StudioSequence />);
    await waitFor(() => expect(view.getByTestId("discovery-hold-screen")).toBeTruthy());
    expect(view.queryByTestId("served-sequence")).toBeNull();
    expect(mockOpenOffline).not.toHaveBeenCalled();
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

  it("opens the exact internal offline reserve without sending a prepare request", async () => {
    mockRoute.current = { params: { occurrenceId: "offline-reserve:reserve-2" }, query: {}, source: "internal_link" };
    mockOpenOffline.mockResolvedValue({
      learnerId: "authenticated-learner", tenantId: "tenant", envelopeId: "reserve-2", reserveItemId: "item-2",
      tutorSlug: "nova", title: "Offline ratios", objectiveId: "ratios", deliveryLevel: "4", gradeTarget: "4",
      steps: [{ id: "reserve-practice", stage: "practice", kind: "compose", prompt: "Describe a ratio." }],
      accommodationsApplied: [], gateReceipts: { allPassed: true }, createdAt: "2026-11-27T12:00:00.000Z",
    });
    const view = render(<StudioSequence />);
    expect(await view.findByTestId("studio-offline-reserve-banner")).toBeTruthy();
    expect(await view.findByTestId("studio-active-prompt")).toHaveTextContent("Describe a ratio.");
    expect(mockOpenOffline).toHaveBeenCalledWith("authenticated-learner", {
      tenantId: "tenant", envelopeId: "reserve-2", signal: expect.any(AbortSignal),
    });
    expect(mockPrepare).not.toHaveBeenCalled();
  });

  it("does not consume an offline reserve for an external link", async () => {
    mockRoute.current = { params: { occurrenceId: "offline-reserve:reserve-2" }, query: {}, source: "push" };
    const view = render(<StudioSequence />);
    expect(await view.findByTestId("studio-status-error")).toBeTruthy();
    expect(mockOpenOffline).not.toHaveBeenCalled();
    expect(mockPrepare).not.toHaveBeenCalled();
  });
});
