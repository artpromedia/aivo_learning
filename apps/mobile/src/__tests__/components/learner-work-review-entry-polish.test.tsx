import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

const mockNavigate = jest.fn();
const mockGoBack = jest.fn(() => false);
let mockRouteIntent: { params: Record<string, string> } | null = null;

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    role: "learner",
    scenario: "populated",
    navigate: mockNavigate,
    goBack: mockGoBack,
    currentUser: { userId: "l-1", role: "learner" },
  }),
  useRouteIntent: () => mockRouteIntent,
  useSessionUserId: () => "l-1",
  useLearnerApiId: () => "l-1",
}));

jest.mock("@mobile/learnerProfile", () => ({
  useLearnerProfile: () => ({
    tierId: "early",
    setTierId: jest.fn(),
    level: 2,
    setLevel: jest.fn(),
    presentationMode: "supported",
    setPresentationMode: jest.fn(),
    scanning: false,
    setScanning: jest.fn(),
    audioFirst: false,
    setAudioFirst: jest.fn(),
    scanDelayMs: 1500,
    setScanDelayMs: jest.fn(),
    theme: {
      text: "#1C1733",
      textMuted: "#5C5470",
      card: "#FFFFFF",
      cardBorder: "#ECE7F6",
      bg: "#FFFFFF",
      accent: "#FFB700",
      accentInk: "#854D0E",
    },
    a11y: { hitTarget: 48, reduceMotion: false, showSecondary: true, showTertiary: true },
  }),
}));

const mockGetLearnerWork = jest.fn();
jest.mock("@/lib/api/learner-work", () => {
  const actual = jest.requireActual("@/lib/api/learner-work");
  return {
    ...actual,
    getLearnerWork: (...args: unknown[]) => mockGetLearnerWork(...args),
  };
});

const mockFetchReviewCheck = jest.fn();
jest.mock("@/lib/api/adaptive-plan", () => ({
  fetchReviewCheck: (...args: unknown[]) => mockFetchReviewCheck(...args),
  submitReviewResponse: jest.fn(),
}));

const mockGetEntryCheck = jest.fn();
jest.mock("@/lib/api/entry-check", () => ({
  getEntryCheck: (...args: unknown[]) => mockGetEntryCheck(...args),
  entryCheckAccessCheck: jest.fn(),
  postEntryCheckAttempt: jest.fn(),
  pauseEntryCheck: jest.fn(),
  resumeEntryCheck: jest.fn(),
  skipEntryCheck: jest.fn(),
  completeEntryCheck: jest.fn(),
}));

jest.mock("@mobile/lib/entryCheckAudio", () => ({
  now: () => 0,
  offsetsForTaps: () => [],
  runSoundCheck: jest.fn(),
  releaseEntryCheckAudio: jest.fn(),
  scheduleTimingTask: jest.fn(),
}));

import { LearnerMyWork } from "@mobile/screens/LearnerMyWork";
import { ReviewCheck } from "@mobile/screens/ReviewCheck";
import { EntryCheck } from "@mobile/screens/EntryCheck";

describe("RT-53: LearnerMyWork no-op row, ReviewCheck retry, and EntryCheck done exit", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRouteIntent = null;
  });

  it("LearnerMyWork disables classwork rows without a detail route instead of presenting a no-op button", async () => {
    mockGetLearnerWork.mockResolvedValue({
      status: "success",
      data: {
        tab: "today",
        sources: { classwork: "ok", homework: "ok", quizzes: "ok" },
        rows: [
          {
            key: "classwork-no-detail",
            source: "classwork",
            title: "Offline poster",
            context: "Art",
            provider: "google_classroom",
            href: "/learner/work",
            dueAt: null,
            sourceStatus: null,
            practiceStatus: null,
            progress: "ready",
            alternateUrl: null,
            removedAtSource: false,
            questionCount: null,
          },
          {
            key: "classwork-ext-only",
            source: "classwork",
            title: "Classroom link only",
            context: "Science",
            provider: "google_classroom",
            href: "/learner/work",
            dueAt: null,
            sourceStatus: null,
            practiceStatus: null,
            progress: "ready",
            alternateUrl: "https://classroom.google.com/item/1",
            removedAtSource: false,
            questionCount: null,
          },
        ],
      },
    });

    render(<LearnerMyWork />);
    const deadRow = await screen.findByTestId("work-open-classwork-no-detail");
    expect(deadRow.props.accessibilityRole).toBe("text");
    expect(deadRow.props.accessibilityState).toEqual({ disabled: true });
    fireEvent.press(deadRow);
    expect(mockNavigate).not.toHaveBeenCalled();

    const extRow = screen.getByTestId("work-open-classwork-ext-only");
    expect(extRow.props.accessibilityRole).toBe("button");
    fireEvent.press(extRow);
    // Routes through ParentalGate rather than navigating blindly or no-oping.
    expect(await screen.findByTestId("parental-gate-modal")).toBeTruthy();
  });

  it("ReviewCheck offers a Retry button when fetchReviewCheck returns no check and retries the fetch", async () => {
    mockRouteIntent = { params: { checkId: "chk-1" } };
    mockFetchReviewCheck.mockResolvedValue({ source: "error", data: null });

    render(<ReviewCheck />);
    const retryBtn = await screen.findByText("Retry");
    expect(mockFetchReviewCheck).toHaveBeenCalledTimes(1);
    fireEvent.press(retryBtn);
    await waitFor(() => expect(mockFetchReviewCheck).toHaveBeenCalledTimes(2));
  });

  it("EntryCheck done card renders Back to Today and resets navigation to home", async () => {
    mockRouteIntent = { params: { sessionId: "ec-1" } };
    mockGetEntryCheck.mockResolvedValue({
      status: "success",
      data: {
        session: { id: "ec-1", domain: "Music", status: "completed", bound: 4 },
        scoredCount: 4,
        bound: 4,
        position: 4,
        inconclusiveRetriesLeft: 0,
        currentTask: null,
        attempts: [],
      },
    });

    render(<EntryCheck />);
    const backBtn = await screen.findByTestId("entry-check-back-today");
    fireEvent.press(backBtn);
    expect(mockNavigate).toHaveBeenCalledWith("home", { mode: "reset" });
  });
});
