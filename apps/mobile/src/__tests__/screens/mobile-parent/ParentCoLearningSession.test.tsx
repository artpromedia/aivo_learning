import { render, screen } from "@testing-library/react-native";

let mockSessionRead: unknown;
const mockNavigate = jest.fn();
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ intent: { params: { coLearningId: "session-1" } }, navigate: mockNavigate }),
}));
jest.mock("@mobile/components/LearnerPicker", () => ({
  useGuardianLearners: () => ({ list: [], loading: false }),
}));
jest.mock("@mobile/lib/learning-experience/api", () => ({
  endCoLearning: jest.fn(),
  getCoLearningCoach: jest.fn(),
  getCoLearningSession: (...args: unknown[]) => mockSessionRead(...args),
  heartbeatCoLearning: jest.fn(),
  leaveCoLearning: jest.fn(),
  recordCoLearningObservation: jest.fn(),
  sendCoLearningAction: jest.fn(),
}));
jest.mock("@mobile/lib/learning-experience/capabilities", () => ({
  useLearningExperienceAvailability: () => true,
}));

import { ParentCoLearningSession } from "@mobile/screens/ParentCoLearningSession";

test("ParentCoLearningSession presents a loading state while the session read is pending", () => {
  mockSessionRead = () => new Promise(() => undefined);
  render(<ParentCoLearningSession />);
  expect(screen.getByText("Retrieving the latest information.")).toBeTruthy();
});

test("ParentCoLearningSession presents a permission state when access is denied", async () => {
  mockSessionRead = jest.fn().mockResolvedValue({ ok: false, kind: "forbidden", status: 403 });
  render(<ParentCoLearningSession />);
  expect(await screen.findByText("You do not have permission to view this information.")).toBeTruthy();
});
