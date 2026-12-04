import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";

const mockGetItem = jest.fn(async () => null);

// The generated-discovery shell around Baseline reads the app identity and
// asks the discovery service which pathway serves this learner; this suite
// exercises the legacy runner, so the client reports the legacy pathway.
jest.mock("@mobile/discovery/client", () => ({
  nativeDiscoveryClient: () => ({
    state: async () => ({ status: "legacy" }),
    start: async () => ({ status: "legacy" }),
  }),
}));
jest.mock("@mobile/AppContext", () => ({
  ...jest.requireActual("@mobile/AppContext"),
  useApp: () => ({
    role: "parent",
    currentUser: { userId: "adult-1", tenantId: "tenant-1" },
    setScreen: jest.fn(),
    navigate: jest.fn(),
  }),
}));

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ role: "parent", navigate: jest.fn() }),
  useSessionUserId: () => "parent-1",
}));
jest.mock("@mobile/lib/secureStorage", () => ({
  secureKeyValueStore: {
    getItem: (...args: unknown[]) => mockGetItem(...args),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
  },
}));
jest.mock("@/lib/api", () => ({
  ...jest.requireActual("@/lib/api"),
  getConsentStatus: jest.fn(),
  getBrainProfile: jest.fn(),
}));
jest.mock("@/lib/api/onboarding-projection", () => ({
  ...jest.requireActual("@/lib/api/onboarding-projection"),
  getAdaptiveOnboardingProjection: jest.fn(async () => ({
    status: "success",
    data: { stages: [] },
  })),
}));
// The contributor and official-record stations are stood in for: this suite
// pins which station follows which, not what each station renders.
jest.mock("@mobile/components/onboarding/ContributorsStep", () => {
  const React = require("react");
  const { Pressable, Text } = require("react-native");
  return { ContributorsStep: ({ onContinue }: { onContinue: () => void }) =>
    React.createElement(Pressable, { testID: "onboarding-contributors-step", onPress: onContinue },
      React.createElement(Text, null, "Continue past contributors")) };
});
jest.mock("@mobile/components/onboarding/OfficialRecordStep", () => {
  const React = require("react");
  const { Pressable, Text } = require("react-native");
  return { OfficialRecordStep: ({ onContinue }: { onContinue: () => void }) =>
    React.createElement(Pressable, { testID: "onboarding-official-record-step", onPress: onContinue },
      React.createElement(Text, null, "Continue past the official record")) };
});
jest.mock("@mobile/components/AssessmentForm", () => {
  const React = require("react");
  const { Pressable, Text } = require("react-native");
  return { AssessmentForm: ({ onComplete }: { onComplete: () => void }) =>
    React.createElement(Pressable, { testID: "onboarding-assessment-form", onPress: onComplete },
      React.createElement(Text, null, "Complete assessment")) };
});

import { Onboarding } from "@mobile/screens/Onboarding";
import * as api from "@/lib/api";

const consentStatusMock = api.getConsentStatus as unknown as jest.Mock;
const brainProfileMock = api.getBrainProfile as unknown as jest.Mock;

describe("Onboarding consent start intent", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    consentStatusMock.mockResolvedValue({
      status: "success",
      data: { learnerId: "learner-1", active: false, thirdPartyAi: false },
    });
  });

  it("opens consent on a cold learner start without reading a stored cursor", async () => {
    render(
      <Onboarding
        onDone={jest.fn()}
        onCancel={jest.fn()}
        initialLearnerId="learner-1"
        initialName="Maya"
        startAt="consent"
      />,
    );

    expect(await screen.findByTestId("baseline-consent-attest")).toBeTruthy();
    expect(screen.queryByTestId("onboarding-assessment-form")).toBeNull();
    expect(mockGetItem).not.toHaveBeenCalled();
  });

  it("offers the contributor station after the assessment even when the server has cleared this child", async () => {
    const { getAdaptiveOnboardingProjection } = require("@/lib/api/onboarding-projection");
    getAdaptiveOnboardingProjection.mockResolvedValue({ status: "success",
      data: { learnerId: "learner-1", stages: [], canStartBaseline: true } });
    try {
      render(<Onboarding onDone={jest.fn()} onCancel={jest.fn()} initialLearnerId="learner-1" initialName="Maya" />);
      fireEvent.press(await screen.findByTestId("onboarding-assessment-form"));
      // The baseline being startable no longer skips the invite step.
      expect(await screen.findByTestId("onboarding-contributors-step")).toBeTruthy();
      expect(screen.queryByTestId("baseline-start")).toBeNull();
      // "Just you is enough": continuing with nobody invited reaches the
      // baseline through the official-record station, as on web.
      fireEvent.press(screen.getByTestId("onboarding-contributors-step"));
      fireEvent.press(await screen.findByTestId("onboarding-official-record-step"));
      fireEvent.press(await screen.findByTestId("baseline-start"));
      expect(await screen.findByTestId("baseline-consent-attest")).toBeTruthy();
    } finally {
      getAdaptiveOnboardingProjection.mockResolvedValue({ status: "success", data: { stages: [] } });
    }
  }, 15_000);

  it("offers the contributor station after the assessment when the baseline is still gated", async () => {
    render(<Onboarding onDone={jest.fn()} onCancel={jest.fn()} initialLearnerId="learner-1" initialName="Maya" />);
    fireEvent.press(await screen.findByTestId("onboarding-assessment-form"));
    expect(await screen.findByTestId("onboarding-contributors-step")).toBeTruthy();
  }, 15_000);

  it("keeps the assessment station as the default for an existing learner", async () => {
    render(
      <Onboarding
        onDone={jest.fn()}
        onCancel={jest.fn()}
        initialLearnerId="learner-1"
        initialName="Maya"
      />,
    );

    expect(await screen.findByTestId("onboarding-assessment-form")).toBeTruthy();
    expect(screen.queryByTestId("baseline-consent-attest")).toBeNull();
    expect(mockGetItem).toHaveBeenCalled();
  });

  it("returns to the caller when consent is declined from the direct blocker entry", async () => {
    const onCancel = jest.fn();
    render(
      <Onboarding
        onDone={jest.fn()}
        onCancel={onCancel}
        initialLearnerId="learner-1"
        initialName="Maya"
        startAt="consent"
      />,
    );

    fireEvent.press(await screen.findByTestId("baseline-consent-not-now"));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(brainProfileMock).not.toHaveBeenCalled();
  });
});
