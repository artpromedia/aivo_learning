import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { LearnerDeletion } from "@mobile/components/privacy/LearnerDeletion";
import { useLearnerDeletion } from "@/lib/api/useLearnerDeletion";
import { rememberDeviceFamily } from "@mobile/familyDevice";
import type { Learner } from "@mobile/shared";

jest.mock("@/lib/api/useLearnerDeletion", () => ({ useLearnerDeletion: jest.fn() }));
jest.mock("@mobile/familyDevice", () => ({ rememberDeviceFamily: jest.fn().mockResolvedValue(undefined) }));

test("native privacy limits deletion to the selected child, displays receipts, and refreshes remembered family", async () => {
  const submit = jest.fn().mockResolvedValue(true);
  jest.mocked(rememberDeviceFamily).mockClear();
  jest.mocked(useLearnerDeletion).mockReturnValue({
    history: { status: "success", data: [{ id: "old", learnerId: "removed", status: "completed", receipt: "receipt-7" }], reload: jest.fn() },
    busy: false, failed: false, reasonFor: () => null, submit,
  } as unknown as ReturnType<typeof useLearnerDeletion>);
  const learners = [{ id: "a", firstName: "Ada" }, { id: "b", firstName: "Bo" }] as Learner[];
  render(<LearnerDeletion learners={learners} parentUserId="parent-1" />);
  fireEvent.press(screen.getByRole("button", { name: "Delete one learner’s family data" }));
  expect(screen.getByText("Receipt: receipt-7")).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: "Ada" }));
  fireEvent.changeText(screen.getByLabelText("To request deletion for Ada, type DELETE."), "DELETE");
  fireEvent.press(screen.getByRole("button", { name: "Bo" }));
  const action = screen.getByRole("button", { name: "Request deletion for this learner" });
  expect(action).toBeDisabled();
  fireEvent.changeText(screen.getByLabelText("To request deletion for Bo, type DELETE."), "DELETE");
  fireEvent.press(action);
  await waitFor(() => expect(submit).toHaveBeenCalledWith("b", "DELETE"));
  await waitFor(() => expect(rememberDeviceFamily).toHaveBeenCalledWith("parent-1"));
});
