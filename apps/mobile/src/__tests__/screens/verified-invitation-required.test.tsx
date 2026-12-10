import * as React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import { WelcomeAccept } from "@mobile/screens/WelcomeAccept";

const mockAccept = jest.fn();
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ acceptPasswordInvite: mockAccept }),
}));

test("a password invitation refused by identity returns to sign-in only on request", async () => {
  // acceptInviteWithPassword exposes the 403 body's error in message.
  mockAccept.mockResolvedValueOnce({ ok: false, status: 403, message: "verified_invitation_required" });
  const onBack = jest.fn();
  const ui = render(<WelcomeAccept token="synthetic-invite" invite={null} onBack={onBack} />);
  for (const label of ["Create a password", "Confirm password"]) {
    fireEvent.changeText(ui.getByLabelText(label), "Pebble!North#58River");
  }
  await act(async () => { fireEvent.press(ui.getByText("Create account")); });
  expect(ui.getByText("Sign in to open your invitation")).toBeTruthy();
  expect(ui.queryByText("verified_invitation_required")).toBeNull();
  expect(ui.queryByText("Create account")).toBeNull();
  expect(onBack).not.toHaveBeenCalled();
  fireEvent.press(ui.getByTestId("auth-invite-back-to-sign-in"));
  expect(onBack).toHaveBeenCalledTimes(1);
  expect(mockAccept).toHaveBeenCalledTimes(1);
});
