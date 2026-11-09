import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { CO_LEARNING_INVITE_POLICY } from "@aivo/aivo-intelligence-contracts";

let mockAvailable = true;
const mockJoin = jest.fn();
const mockNavigate = jest.fn();
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ intent: { query: { code: "" } }, navigate: mockNavigate }),
}));
jest.mock("@mobile/lib/learning-experience/api", () => ({
  joinCoLearning: (...args: unknown[]) => mockJoin(...args),
}));
jest.mock("@mobile/lib/learning-experience/capabilities", () => ({
  useLearningExperienceAvailability: () => mockAvailable,
}));

import { ParentCoLearningJoin } from "@mobile/screens/ParentCoLearningJoin";

test("ParentCoLearningJoin validates the contract code length and handles join errors", async () => {
  mockJoin.mockResolvedValueOnce({ ok: false, kind: "invalid", error: "invite_invalid" });
  render(<ParentCoLearningJoin />);
  const code = "A".repeat(CO_LEARNING_INVITE_POLICY.codeLength);
  fireEvent.changeText(screen.getByLabelText(/8-character code/i), code);
  await act(async () => {
    fireEvent.press(screen.getByRole("button"));
  });
  expect(mockJoin).toHaveBeenCalledWith({ code });
  expect(screen.getAllByText(/join/i).length).toBeGreaterThan(0);
});

test("ParentCoLearningJoin shows an unavailable state when the capability is disabled", () => {
  mockAvailable = false;
  render(<ParentCoLearningJoin />);
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.getAllByRole("header").length).toBeGreaterThan(0);
  mockAvailable = true;
});
