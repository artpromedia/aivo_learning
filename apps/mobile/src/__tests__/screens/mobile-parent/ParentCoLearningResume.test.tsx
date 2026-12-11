import { act, fireEvent, render, screen } from "@testing-library/react-native";

let mockId = "one";
const mockSession = jest.fn();
const mockCoach = jest.fn();
const mockDebrief = jest.fn();
const mockFinish = jest.fn();
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ intent: { params: { coLearningId: mockId } }, navigate: jest.fn() }),
}));
jest.mock("@mobile/components/LearnerPicker", () => ({
  useGuardianLearners: () => ({ list: [{ id: "learner", firstName: "Ada" }], loading: false }),
}));
jest.mock("@mobile/lib/learning-experience/api", () => ({
  getCoLearningSession: (...args: unknown[]) => mockSession(...args),
  getCoLearningCoach: (...args: unknown[]) => mockCoach(...args),
  getCoLearningDebrief: (...args: unknown[]) => mockDebrief(...args),
  endCoLearning: (...args: unknown[]) => mockFinish(...args),
}));
jest.mock("@mobile/lib/learning-experience/capabilities", () => ({
  useLearningExperienceAvailability: () => true,
}));

import { ParentCoLearningSession } from "@mobile/screens/ParentCoLearningSession";

const summary = {
  sessionId: "one", demonstrated: [{ stepId: "saved-step" }], neededSupport: [],
  adultObservations: ["demonstrated", "partial", "not_yet", "not_observed"].map(
    (observation, index) => ({ observation, stepId: `step-${index}` }),
  ),
  nextCheck: { note: "saved-check" },
};

beforeEach(() => {
  jest.resetAllMocks();
  mockId = "one";
  mockSession.mockImplementation(async (sessionId: string) => ({
    ok: true, data: { sessionId, learnerId: "learner", status: "active", version: 1, debriefAvailable: false },
  }));
  mockCoach.mockResolvedValueOnce({
    ok: true, data: { sessionId: "one", status: "active", version: 1, goal: { objective: "private goal" }, options: [] },
  }).mockImplementation(() => new Promise(() => {}));
  mockDebrief.mockResolvedValue({ ok: true, data: summary });
});

async function confirm() {
  const button = await screen.findByRole("button", { name: "Yes, help this learner" });
  await act(async () => { fireEvent.press(button); });
}

test("reopens the stored summary only after confirming the learner", async () => {
  mockSession.mockResolvedValue({
    ok: true, data: { sessionId: "one", learnerId: "learner", status: "ended", debriefAvailable: true },
  });
  render(<ParentCoLearningSession />);
  await screen.findByRole("button", { name: "Yes, help this learner" });
  expect(mockDebrief).not.toHaveBeenCalled();
  await confirm();
  expect(mockDebrief).toHaveBeenCalledWith("one");
  expect(screen.getByText(/saved-check/)).toBeTruthy();
  expect(screen.getByText(/Tried independently, Needed a prompt, Did not try, Something else/)).toBeTruthy();
  expect(mockCoach).not.toHaveBeenCalled();
});

test("a new coach response does not start another immediate poll", async () => {
  render(<ParentCoLearningSession />);
  await confirm();
  expect(mockCoach).toHaveBeenCalledTimes(1);
});

test("switching session clears coaching guidance and requires confirmation again", async () => {
  const page = render(<ParentCoLearningSession />);
  await confirm();
  expect(screen.getByText("private goal")).toBeTruthy();
  mockId = "two";
  await act(async () => page.rerender(<ParentCoLearningSession />));
  expect(screen.queryByText("private goal")).toBeNull();
  expect(screen.getByRole("button", { name: "Yes, help this learner" })).toBeTruthy();
  expect(mockCoach).not.toHaveBeenCalledWith("two");
});

test("finishing hides live coaching as soon as the server returns the summary", async () => {
  mockFinish.mockResolvedValue({ ok: true, data: summary });
  render(<ParentCoLearningSession />);
  await confirm();
  await act(async () => { fireEvent.press(screen.getByText("Finish")); });
  expect(screen.getByText(/saved-check/)).toBeTruthy();
  expect(screen.queryByText("Finish")).toBeNull();
  expect(screen.queryByText("private goal")).toBeNull();
});
