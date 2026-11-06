import { fireEvent, render, screen } from "@testing-library/react-native";

let mockCtx: unknown;
jest.mock("@mobile/useData", () => ({ useData: () => mockCtx }));
jest.mock("@mobile/shared", () => ({ api: { getParentOnboardingContext: jest.fn() } }));

import { LearnerDetailsCardNative } from "@mobile/components/home/LearnerDetailsCardNative";

const ctx = (row: Record<string, unknown>) => {
  mockCtx = { status: "success", data: { learners: [{ id: "L1", ...row }] } };
};

test("asks for the date of birth and opens the child's settings", () => {
  ctx({ needsDateOfBirth: true, needsGradeConfirmation: true });
  const onOpen = jest.fn();
  render(<LearnerDetailsCardNative learnerId="L1" name="Maya" onOpen={onOpen} />);
  expect(screen.getByText("Add Maya's date of birth")).toBeTruthy();
  fireEvent.press(screen.getByTestId("learner-details-open"));
  expect(onOpen).toHaveBeenCalled();
});

test("asks only to check the grade when the date is on file", () => {
  ctx({ needsDateOfBirth: false, needsGradeConfirmation: true });
  render(<LearnerDetailsCardNative learnerId="L1" name="Maya" onOpen={jest.fn()} />);
  expect(screen.getByText("Check Maya's grade")).toBeTruthy();
});

test("renders nothing without flags, and hides on Not now", () => {
  ctx({ needsDateOfBirth: false, needsGradeConfirmation: false });
  const { rerender } = render(<LearnerDetailsCardNative learnerId="L1" name="Maya" onOpen={jest.fn()} />);
  expect(screen.queryByTestId("learner-details-card")).toBeNull();
  ctx({ needsDateOfBirth: true });
  rerender(<LearnerDetailsCardNative learnerId="L1" name="Maya" onOpen={jest.fn()} />);
  fireEvent.press(screen.getByTestId("learner-details-later"));
  expect(screen.queryByTestId("learner-details-card")).toBeNull();
});
