import { act, fireEvent, waitFor } from "@testing-library/react-native";
import { expectEmojiFree, renderMobileScreen } from "./testSupport";

const changePassword = jest.fn();
jest.doMock("@mobile/shared", () => ({ api: { changePassword } }));

const translations = {
  "mobileLearnerAuthA.changePassword.title": "Change password",
  "mobile.pages.changePassword.settings": "Settings",
  "mobile.pages.changePassword.sub": "Use at least {min} characters.",
  "mobile.pages.changePassword.current": "Current password",
  "mobile.pages.changePassword.new": "New password",
  "mobile.pages.changePassword.confirm": "Confirm new password",
  "mobile.pages.changePassword.strong": "Password length is sufficient.",
  "mobile.pages.changePassword.minChars": "At least {min} characters.",
  "mobile.pages.changePassword.noMatch": "The passwords do not match.",
  "mobile.pages.changePassword.updated": "Password updated.",
  "mobile.pages.changePassword.updating": "Updating password",
  "mobile.pages.changePassword.update": "Update password",
  "mobile.pages.changePassword.failed": "We couldn't update the password.",
  "errors.denied": "Access denied.",
};

beforeEach(() => changePassword.mockReset());

function renderChangePassword() {
  return renderMobileScreen("../../../screens/ChangePassword", "ChangePassword", {}, { translations });
}

function fillValidPassword(screen: ReturnType<typeof renderChangePassword>) {
  fireEvent.changeText(screen.getByTestId("change-password-current"), "current-secret");
  fireEvent.changeText(screen.getByTestId("change-password-new"), "a-strong-password");
  fireEvent.changeText(screen.getByTestId("change-password-confirm"), "a-strong-password");
}

test("ChangePassword validates confirmation before enabling the update action", () => {
  const screen = renderChangePassword();
  expect(screen.getByTestId("change-password-submit").props.accessibilityState.disabled).toBe(true);
  fireEvent.changeText(screen.getByTestId("change-password-current"), "current-secret");
  fireEvent.changeText(screen.getByTestId("change-password-new"), "a-strong-password");
  fireEvent.changeText(screen.getByTestId("change-password-confirm"), "different-password");
  expect(screen.getByText("The passwords do not match.")).toBeTruthy();
  expect(screen.getByTestId("change-password-submit").props.accessibilityState.disabled).toBe(true);
  expectEmojiFree(screen.toJSON());
});

test("ChangePassword submits only valid values and shows server-confirmed success", async () => {
  changePassword.mockResolvedValue({ status: "success" });
  const screen = renderChangePassword();
  fillValidPassword(screen);
  expect(screen.getByTestId("change-password-submit").props.accessibilityState.disabled).toBe(false);

  await act(async () => {
    fireEvent.press(screen.getByTestId("change-password-submit"));
  });
  await waitFor(() => expect(screen.getByText("Password updated.")).toBeTruthy());
  expect(changePassword).toHaveBeenCalledWith("current-secret", "a-strong-password");
  expect(screen.getByTestId("change-password-current").props.value).toBe("");
  expectEmojiFree(screen.toJSON());
});

test("ChangePassword presents access denial separately from other unclassified failures", async () => {
  changePassword.mockResolvedValueOnce({ status: "error", error: { code: "FORBIDDEN" } });
  let screen = renderChangePassword();
  fillValidPassword(screen);
  await act(async () => {
    fireEvent.press(screen.getByTestId("change-password-submit"));
  });
  await waitFor(() => expect(screen.getByText("Access denied.")).toBeTruthy());
  screen.unmount();

  changePassword.mockResolvedValueOnce({ status: "error", error: { code: "CURRENT_PASSWORD_INVALID" } });
  screen = renderChangePassword();
  fillValidPassword(screen);
  await act(async () => {
    fireEvent.press(screen.getByTestId("change-password-submit"));
  });
  await waitFor(() => expect(screen.getByText("We couldn't update the password.")).toBeTruthy());
  expect(screen.queryByText("Access denied.")).toBeNull();
});
