import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import {
  discoveryFailure,
  isDiscoveryCheckUnavailable,
  isDiscoveryHold,
} from "@/lib/discovery-hold";
import { DiscoveryHoldScreen } from "@mobile/components/DiscoveryHoldScreen";

const mockReadiness = jest.fn();
const mockNavigate = jest.fn();
jest.mock("@mobile/shared", () => ({ api: { getBaselineReadiness: jest.fn() } }));
jest.mock("@/lib/api/useResult", () => ({
  useResult: () => ({ ...mockReadiness(), reload: jest.fn() }),
}));
jest.mock("@mobile/AppContext", () => ({ useApp: () => ({ navigate: mockNavigate }) }));
jest.mock("@mobile/i18n", () => ({
  useTranslations: () => (key: string) => ({
    loadingTitle: "Checking your learning setup…",
    loadingBody: "One moment while we check what is ready for you.",
    inProgressTitle: "Let's finish getting to know you",
    inProgressBody: "A few more questions will help us choose learning activities that fit you.",
    waitingTitle: "Almost ready",
    waitingBody: "A grown-up is finishing your learning setup. Ask them to check their Aivo app.",
    keepGoing: "Keep going",
    backToToday: "Back to Today",
    temporaryTitle: "Let's try again in a little while",
    temporaryBody: "Nothing was lost.",
    tryAgain: "Try again",
  }[key] ?? key),
}));
jest.mock("@aivo/studio-slices/native", () => {
  const React = require("react");
  const { Pressable, Text, View } = require("react-native");
  return {
    StudioStatusScreen: ({ status, title, message, actions }: {
      status: string; title: string; message: string; actions: Array<{ label: string; onPress: () => void }>;
    }) => React.createElement(
      View,
      { testID: `discovery-hold-${status}` },
      React.createElement(Text, null, title),
      React.createElement(Text, null, message),
      ...actions.map((action) => React.createElement(
        Pressable,
        { key: action.label, onPress: action.onPress },
        React.createElement(Text, null, action.label),
      )),
    ),
  };
});

describe("native Discovery hold contract", () => {
  it("shows loading copy while readiness is being checked", () => {
    mockReadiness.mockReturnValue({ status: "loading", data: null });
    render(<DiscoveryHoldScreen learnerId="learner-1" />);
    expect(screen.getByText("Checking your learning setup…")).toBeTruthy();
    expect(screen.getByText("One moment while we check what is ready for you.")).toBeTruthy();
    expect(screen.getByTestId("discovery-hold-loading")).toBeTruthy();
  });

  it("recognizes the exact 409 hold and Discovery-specific 503 forms", () => {
    expect(isDiscoveryHold(409, { error: "discovery_review_required" })).toBe(true);
    expect(isDiscoveryHold(503, { error: "discovery_review_required" })).toBe(false);
    expect(isDiscoveryCheckUnavailable(503, { code: "discovery_release_unavailable" })).toBe(true);
    expect(isDiscoveryCheckUnavailable(503, {
      error: "lesson_generation_unavailable",
      reason: "discovery_release_unavailable",
    })).toBe(true);
  });

  it("classifies service Results without exposing transport copy", () => {
    expect(discoveryFailure({
      code: "SVC_409",
      details: { error: "discovery_review_required" },
    })).toBe("hold");
  });

  it("replaces a blocked learner surface with the designed in-progress state", () => {
    mockReadiness.mockReturnValue({
      status: "success",
      data: { canStart: true, learnerDiscovery: { state: "in_progress" } },
    });
    render(<DiscoveryHoldScreen learnerId="learner-1" />);
    expect(screen.getByText("Let's finish getting to know you")).toBeTruthy();
    expect(screen.getByText("A few more questions will help us choose learning activities that fit you.")).toBeTruthy();
    fireEvent.press(screen.getByText("Keep going"));
    expect(mockNavigate).toHaveBeenCalledWith("baseline");
  });
});
