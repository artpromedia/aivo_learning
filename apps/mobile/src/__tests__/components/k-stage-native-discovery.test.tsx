import * as React from "react";
import { render, waitFor } from "@testing-library/react-native";
import { KStageNative } from "@mobile/components/kindergarten/KStageNative";
import { openKLesson } from "@/lib/api/k-lessons";

jest.mock("@mobile/i18n", () => ({ useTranslations: () => (key: string) => key }));
jest.mock("@/lib/api/k-lessons", () => ({
  ...jest.requireActual("@/lib/api/k-lessons"),
  openKLesson: jest.fn(),
}));
jest.mock("@/lib/api/baseline-access-modes", () => ({
  getBaselineAccessModes: jest.fn(async () => ({ status: "error" })),
}));
jest.mock("@/lib/api/learner-stage", () => ({
  getLearnerStageEnabled: jest.fn(async () => false),
}));
jest.mock("@mobile/components/DiscoveryHoldScreen", () => ({
  DiscoveryHoldScreen: () => require("react").createElement(
    require("react-native").Text,
    { testID: "discovery-hold-screen" },
    "Discovery hold",
  ),
}));

const mockOpen = jest.mocked(openKLesson);

describe("KStageNative Discovery review gate", () => {
  beforeEach(() => mockOpen.mockReset());

  it("replaces the blocked K lesson surface with Discovery hold", async () => {
    mockOpen.mockResolvedValue({
      status: "error",
      error: { code: "SVC_409", details: { httpStatus: 409, body: { error: "discovery_review_required" } } },
    } as never);
    const view = render(<KStageNative learnerId="learner-1" tutorKey="nova" onHome={jest.fn()} />);

    await waitFor(() => expect(view.getByTestId("discovery-hold-screen")).toBeTruthy());
    expect(view.queryByTestId("k-stage-loading")).toBeNull();
  });
});
