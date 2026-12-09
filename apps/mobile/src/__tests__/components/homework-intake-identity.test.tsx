import * as React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Homework } from "@mobile/screens/Homework";

let mockLearner = "one";
const mockNavigate = jest.fn();
const mockConfirm = jest.fn();
const mockIntake = jest.fn();
const mockReject = jest.fn();
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ navigate: mockNavigate, setScreen: jest.fn() }), useSessionUserId: () => mockLearner,
}));
jest.mock("@mobile/useData", () => ({
  useData: (_fetcher: unknown, _deps: unknown[], empty: unknown) => ({ status: "success", data: empty, reload: jest.fn() }),
}));
jest.mock("@mobile/lib/homeworkHelper", () => ({
  useHomeworkCapabilities: () => ({ kind: "ready", capabilities: { photoReading: false } }),
}));
jest.mock("@mobile/presentationResolution", () => ({ useLearnerPresentationResolution: () => ({ profile: "supported" }) }));
jest.mock("@mobile/i18n", () => ({ useLocale: () => ({ locale: "en" }), useTranslations: () => (key: string) => key }));
jest.mock("@mobile/lib/useErrorText", () => ({ useErrorText: () => () => "Try again" }));
jest.mock("@mobile/components/assignedToYou", () => ({ AssignedToYou: () => null }));
jest.mock("@mobile/components/TutorTile", () => ({ TutorTile: () => null }));
jest.mock("@mobile/components/homeworkJourney", () => ({
  HomeworkPhaseBar: () => null, useHomeworkMsg: () => ({ t: (k: string) => k, msg: (_k: string, fallback: string) => fallback }),
}));
jest.mock("@mobile/shared", () => ({ api: {} }));
jest.mock("@/lib/api/lesson-shell", () => ({
  confirmHomeworkIntake: (...args: unknown[]) => mockConfirm(...args),
  lessonShellHomeworkIntake: (...args: unknown[]) => mockIntake(...args),
  rejectHomeworkIntake: (...args: unknown[]) => mockReject(...args),
}));
jest.mock("@mobile/components/SwitchScan", () => ({ ScanTarget: ({ children }: { children: React.ReactNode }) => children }));

const receipt = { status: "confirmed", intakeId: "one-task", tutorSlug: "nova" };
beforeEach(() => {
  jest.clearAllMocks();
  mockLearner = "one";
  mockIntake.mockResolvedValue({ status: "success", data: { ...receipt, detectedSubject: "math", confidence: "chip", banner: "Math" } });
  mockConfirm.mockResolvedValue({ status: "success", data: receipt });
  mockReject.mockResolvedValue({ status: "success" });
});
async function start() {
  fireEvent.press(screen.getByTestId("homework-chip-math"));
  const go = await screen.findByTestId("homework-detected-start");
  await act(async () => { fireEvent.press(go); });
}

test("a different intake receipt cannot launch a tutor", async () => {
  mockConfirm.mockResolvedValueOnce({ status: "success", data: { ...receipt, intakeId: "other-task" } });
  render(<Homework />);
  await start();
  await waitFor(() => expect(mockConfirm).toHaveBeenCalled());
  expect(mockNavigate).not.toHaveBeenCalled();
  await act(async () => { fireEvent.press(screen.getByTestId("homework-detected-start")); });
  await waitFor(() => expect(mockNavigate).toHaveBeenCalledTimes(1));
});

test("a learner switch invalidates the pending decision and its navigation", async () => {
  let finish!: (value: unknown) => void;
  mockConfirm.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const view = render(<Homework />);
  await start();
  mockLearner = "two";
  view.rerender(<Homework />);
  await act(async () => finish({ status: "success", data: receipt }));
  expect(screen.queryByTestId("homework-detected")).toBeNull();
  expect(mockNavigate).not.toHaveBeenCalled();
});

test("rejection cannot race a confirmation on the same question", async () => {
  let finish!: (value: unknown) => void;
  mockConfirm.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  render(<Homework />);
  await start();
  fireEvent.press(screen.getByTestId("objective-not-this"));
  await act(async () => finish({ status: "success", data: receipt }));
  expect(mockReject).not.toHaveBeenCalled();
  expect(mockNavigate).toHaveBeenCalledTimes(1);
});
