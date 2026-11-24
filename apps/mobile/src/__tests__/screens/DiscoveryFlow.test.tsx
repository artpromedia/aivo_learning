import * as React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { GeneratedPlayer } from "@mobile/discovery/Player";
import { NativeDiscoveryReview } from "@mobile/discovery/Review";

const mockClient = {
  state: jest.fn(),
  start: jest.fn(),
  answer: jest.fn(),
  pause: jest.fn(),
  report: jest.fn(),
  approve: jest.fn(),
  correct: jest.fn(),
};
const mockOwner = {
  role: "learner",
  currentUser: { tenantId: "tenant-a", userId: "child-a" },
  detail: { kind: "learner", id: "child-a" },
  intent: { params: { learnerId: "child-a" }, query: { sessionId: "s" } },
  setScreen: jest.fn(),
  navigate: jest.fn(),
};
const mockVault = {
  readWork: jest.fn(),
  writeWork: jest.fn(),
  removeWork: jest.fn(),
};
jest.mock("@mobile/discovery/client", () => ({
  nativeDiscoveryClient: () => mockClient,
}));
jest.mock("@mobile/AppContext", () => ({ useApp: () => mockOwner }));
jest.mock("@mobile/lib/prelearner/draftStorage", () => ({
  get nativeDraftStorage() {
    return mockVault;
  },
}));
jest.mock("@mobile/focus/useProtectedSession", () => ({
  useProtectedSession: () => ({
    complete: async () => {},
    exit: async () => "released",
  }),
}));
jest.mock("@mobile/screens/Baseline", () => ({ Baseline: () => null }));
jest.mock("expo-crypto", () => ({ randomUUID: () => "attempt-id" }));
jest.mock("@mobile/speak", () => ({ speak: () => {}, stopSpeaking: () => {} }));
const item = {
  status: "activity",
  sessionId: "s",
  completed: 0,
  activity: {
    schemaVersion: "aivo.discovery.activity/1",
    id: "q",
    domain: "ELA",
    strand: "Finding details",
    skillId: "detail",
    prompt: "Which part helps?",
    supports: [],
    interaction: {
      kind: "choice",
      minSelections: 1,
      maxSelections: 1,
      options: [
        { id: "a", label: "Part A" },
        { id: "b", label: "Part B" },
      ],
    },
  },
};
const report = {
  schemaVersion: "aivo.discovery.results/1",
  id: "r2",
  sessionId: "s",
  profileVersion: 2,
  learnerId: "child-a",
  learnerName: "Sam",
  enrolledGrade: "4",
  completedAt: "2026-01-01T00:00:00Z",
  supports: [],
  rows: [
    {
      domain: "ELA",
      strand: "Comprehension",
      key: "reading",
      result: "Emerging",
      status: "observed",
      sourceRefs: ["q"],
      nextStep: "Re-check",
      confidence: "Low",
      evidence: "One observation",
    },
  ],
};
const context = {
  fields: [{ field: "Interest", value: "Trains", source: "Learner choice" }],
  conflicts: [],
  canCorrect: true,
  editable: { supports: [] },
};
beforeEach(() => {
  jest.clearAllMocks();
  mockOwner.role = "learner";
  mockVault.readWork.mockResolvedValue(null);
  mockVault.writeWork.mockResolvedValue(undefined);
  mockVault.removeWork.mockResolvedValue(undefined);
});
it("collects the learner's chosen setting, rejects a blank answer and retries the same submission ID", async () => {
  mockClient.state.mockResolvedValue({
    status: "not_started",
    introduction: { band: "young" },
  });
  mockClient.start.mockResolvedValue(item);
  mockClient.answer
    .mockResolvedValueOnce({
      status: "unavailable",
      reason: "offline",
      message: "Reconnect to save.",
      retryable: true,
    })
    .mockResolvedValueOnce({ status: "awaiting_review", sessionId: "s" });
  const view = render(
    <GeneratedPlayer
      learnerId="child-a"
      name="Sam"
      audience="learner"
      onOutcome={jest.fn()}
      legacy={null}
      consent={() => null}
    />,
  );
  fireEvent.press(await view.findByLabelText("Get ready"));
  fireEvent.press(view.getByLabelText("Trains"));
  fireEvent.press(view.getByLabelText("Continue"));
  fireEvent.press(view.getByLabelText("Start discovery"));
  await view.findByLabelText("Part A");
  expect(
    view.getByLabelText("Send my response").props.accessibilityState.disabled,
  ).toBe(true);
  fireEvent.press(view.getByLabelText("Part A"));
  fireEvent.press(view.getByLabelText("Send my response"));
  await view.findByText("Reconnect to save.");
  fireEvent.press(view.getByLabelText("Retry this response"));
  await view.findByText("Your work is ready for review");
  expect(mockClient.start).toHaveBeenCalledWith(
    expect.objectContaining({ theme: "Trains" }),
  );
  expect(mockClient.answer.mock.calls[0][0]).toEqual(
    mockClient.answer.mock.calls[1][0],
  );
  expect(view.queryByLabelText("Open Today")).toBeNull();
});
it("saves partial work before a break and resumes a server draft using the same actor", async () => {
  mockClient.state.mockResolvedValue({
    ...item,
    draft: { kind: "choice", selected: ["b"] },
  });
  mockClient.pause.mockResolvedValue({ status: "paused", sessionId: "s" });
  const exit = jest.fn();
  const view = render(
    <GeneratedPlayer
      learnerId="child-a"
      name="Sam"
      onOutcome={exit}
      legacy={null}
      consent={() => null}
    />,
  );
  const option = await view.findByLabelText("Part B");
  expect(option.props.accessibilityState.checked).toBe(true);
  fireEvent.press(view.getByLabelText("Save and take a break"));
  await view.findByText("Take a break");
  expect(mockClient.pause).toHaveBeenCalledWith("s", {
    activityId: "q",
    answer: { kind: "choice", selected: ["b"] },
  });
  fireEvent.press(view.getByLabelText("Return to my workspace"));
  await waitFor(() =>
    expect(exit).toHaveBeenCalledWith({
      kind: "savedForLater",
      learnerId: "child-a",
      sessionId: "s",
      pause: "server_paused",
    }),
  );
});
it("a reviewer can correct their own report, and approval binds to the returned new revision", async () => {
  mockOwner.role = "teacher";
  mockClient.report.mockResolvedValue({
    status: "awaiting_review",
    report,
    context,
  });
  const newReport = { ...report, id: "r3", profileVersion: 3 };
  mockClient.correct.mockResolvedValue({
    status: "awaiting_review",
    report: newReport,
    context,
  });
  mockClient.approve.mockResolvedValue({
    status: "ready",
    report: newReport,
    context,
  });
  const view = render(<NativeDiscoveryReview />);
  await view.findByText("Comprehension");
  fireEvent.press(view.getByLabelText("Correct my reported information"));
  fireEvent.press(view.getByLabelText("Larger text"));
  fireEvent.press(view.getByLabelText("Save my correction"));
  await view.findByText(
    "Your correction is saved. Review the new profile version before approving it.",
  );
  expect(mockClient.correct).toHaveBeenCalledWith(
    { reportId: "r2", sessionId: "s", profileVersion: 2 },
    { supports: ["largeText"] },
  );
  fireEvent.press(view.getByLabelText("Approve this learning profile"));
  fireEvent.press(view.getByLabelText("Confirm approval"));
  await view.findByText("Approved learning profile");
  expect(mockClient.approve).toHaveBeenCalledWith({
    reportId: "r3",
    sessionId: "s",
    profileVersion: 3,
  });
});
