import { act, fireEvent, waitFor } from "@testing-library/react-native";
import { expectEmojiFree, renderMobileScreen } from "./testSupport";

const translations = {
  "mobile.pages.authScreens.verifyTitle": "Verify it's you",
  "mobile.pages.authScreens.subRecoveryWebauthn": "Passkeys aren't supported in the mobile app yet. Use a recovery code instead.",
  "mobile.pages.authScreens.subRecoveryDefault": "Enter one of your recovery codes.",
  "mobile.pages.authScreens.subOtpEmail": "Enter the 6-digit code we emailed to you.",
  "mobile.pages.authScreens.subOtpTotp": "Enter the 6-digit code from your authenticator app.",
  "mobile.pages.authScreens.recoveryCodeA11y": "Recovery code",
  "mobile.pages.authScreens.recoveryCodePlaceholder": "XXXX-XXXX-XXXX",
  "mobile.pages.authScreens.enter6DigitCode": "Enter 6-digit code",
  "mobile.pages.authScreens.verificationCodeA11y": "Verification code",
  "mobile.pages.authScreens.verifying": "Verifying…",
  "mobile.pages.authScreens.verify": "Verify",
  "mobile.pages.authScreens.useVerificationCodeInstead": "Use a verification code instead",
  "mobile.pages.authScreens.useRecoveryCodeInstead": "Use a recovery code instead",
  "mobile.pages.authScreens.didntGetCode": "Didn't get a code? ",
  "mobile.pages.authScreens.resend": "Resend",
  "mobile.pages.authScreens.newCodeSent": "We sent you a new code.",
  "mobile.pages.authScreens.secureFooter": "Secure sign-in powered by Aivo.",
  "mobile.pages.authScreens.checkEmailTitle": "Check your email",
  "mobile.pages.authScreens.signupSentSub": "We sent a verification link to {email}. Verify your email, then sign in here.",
  "mobile.pages.authScreens.createAccountTitle": "Create your account",
  "mobile.pages.authScreens.createAccountSub": "One account for your whole family.",
  "mobile.pages.authScreens.nameLabel": "Your name",
  "mobile.pages.authScreens.namePlaceholder": "Alex Example",
  "mobile.pages.authScreens.emailLabel": "Email",
  "mobile.pages.authScreens.emailPlaceholder": "Enter your email address",
  "mobile.pages.authScreens.passwordLabel": "Password",
  "mobile.pages.authScreens.atLeastMinChars": "At least {min} characters",
  "mobile.pages.authScreens.creatingAccount": "Creating account…",
  "mobile.pages.authScreens.createAccount": "Create account",
  "mobile.pages.authScreens.signupError": "We couldn't create your account.",
  "mobile.pages.authScreens.backToSignIn": "Back to sign in",
  "mobile.pages.authScreens.forgotTitle": "Reset your password",
  "mobile.pages.authScreens.forgotSub": "Enter your account email and we'll send a link.",
  "mobile.pages.authScreens.forgotSentSub": "If that email is registered, we've sent a link to set a new password.",
  "mobile.pages.authScreens.forgotError": "We couldn't send the reset link.",
  "mobile.pages.authScreens.sending": "Sending…",
  "mobile.pages.authScreens.sendResetLink": "Send reset link",
  "mobile.pages.authScreens.resetTitle": "Choose a new password",
  "mobile.pages.authScreens.resetSub": "Make it at least {min} characters.",
  "mobile.pages.authScreens.cancel": "Cancel",
  "mobile.pages.authScreens.newPasswordLabel": "New password",
  "mobile.pages.authScreens.strongEnough": "Strong enough",
  "mobile.pages.authScreens.confirmPasswordLabel": "Confirm password",
  "mobile.pages.authScreens.passwordsDontMatch": "Passwords don't match",
  "mobile.pages.authScreens.resetting": "Resetting…",
  "mobile.pages.authScreens.resetPassword": "Reset password",
  "mobile.pages.authScreens.resetError": "That reset link is invalid or expired.",
  "mobileFoundation.brand": "Aivo",
  "mobileFoundation.back": "Back",
};

const originalFetch = global.fetch;

function mockFetch(payload: unknown, ok = true) {
  const request = jest.fn().mockResolvedValue({
    ok,
    json: async () => payload,
  });
  global.fetch = request as unknown as typeof fetch;
  return request;
}

afterEach(() => {
  global.fetch = originalFetch;
});

test("MfaVerify keeps OTP and recovery entry on the same verify action", async () => {
  const onVerify = jest.fn().mockResolvedValue("That code could not be verified.");
  const screen = renderMobileScreen("../../../screens/AuthScreens", "MfaVerify", {
    method: "webauthn",
    onVerify,
  }, { translations });

  expect(screen.getByText("Passkeys aren't supported in the mobile app yet. Use a recovery code instead.")).toBeTruthy();
  expect(screen.getByTestId("auth-mfa-backup-input")).toBeTruthy();
  fireEvent.changeText(screen.getByTestId("auth-mfa-backup-input"), "abcd-efgh-jklm");
  await act(async () => {
    fireEvent.press(screen.getByTestId("auth-mfa-submit"));
  });
  await waitFor(() => expect(onVerify).toHaveBeenCalledWith("abcd-efgh-jklm"));
  expect(screen.getByText("That code could not be verified.")).toBeTruthy();

  fireEvent.press(screen.getByTestId("auth-mfa-mode-toggle"));
  expect(screen.getByTestId("auth-mfa-code-input")).toBeTruthy();
  expect(screen.getByTestId("auth-mfa-submit")).toBeTruthy();
  expectEmojiFree(screen.toJSON());
});

test("Signup and ForgotPassword distinguish pristine forms from server-confirmed email notices", async () => {
  const signupFetch = mockFetch({ status: "success" });
  const signup = renderMobileScreen("../../../screens/AuthScreens", "Signup", {}, { translations });
  expect(signup.getByText("Create your account")).toBeTruthy();
  fireEvent.changeText(signup.getByTestId("auth-signup-name"), "Alex Example");
  fireEvent.changeText(signup.getByTestId("auth-signup-email"), "alex@example.invalid");
  fireEvent.changeText(signup.getByTestId("auth-signup-password"), "Cedar!Orbit47Moon");
  await act(async () => {
    fireEvent.press(signup.getByTestId("auth-signup-submit"));
  });
  await waitFor(() => expect(signup.getByText("Check your email")).toBeTruthy());
  expect(JSON.parse(signupFetch.mock.calls[0][1].body as string)).toMatchObject({
    name: "Alex Example",
    email: "alex@example.invalid",
    role: "PARENT",
  });
  expect(signup.getByText("We sent a verification link to alex@example.invalid. Verify your email, then sign in here.")).toBeTruthy();
  signup.unmount();

  const forgotFetch = mockFetch({ status: "success" });
  const forgot = renderMobileScreen("../../../screens/AuthScreens", "ForgotPassword", {}, { translations });
  fireEvent.changeText(forgot.getByTestId("auth-forgot-email"), "alex@example.invalid");
  await act(async () => {
    fireEvent.press(forgot.getByTestId("auth-forgot-submit"));
  });
  await waitFor(() => expect(forgot.getByText("Check your email")).toBeTruthy());
  expect(JSON.parse(forgotFetch.mock.calls[0][1].body as string)).toEqual({ email: "alex@example.invalid" });
  expect(forgot.getByText("If that email is registered, we've sent a link to set a new password.")).toBeTruthy();
});

test("ResetPassword preserves server errors for expired links and only enables matching passwords", async () => {
  const request = mockFetch({ status: "failure", error: { message: "This reset link has expired." } }, false);
  const screen = renderMobileScreen("../../../screens/AuthScreens", "ResetPassword", { token: "reset-token" }, { translations });

  fireEvent.changeText(screen.getByTestId("auth-reset-password"), "Cedar!Orbit47Moon");
  fireEvent.changeText(screen.getByTestId("auth-reset-confirm"), "Cedar!Orbit47Moon");
  await act(async () => {
    fireEvent.press(screen.getByTestId("auth-reset-submit"));
  });
  await waitFor(() => expect(screen.getByTestId("auth-error-banner")).toBeTruthy());
  expect(screen.getByText("This reset link has expired.")).toBeTruthy();
  expect(JSON.parse(request.mock.calls[0][1].body as string)).toEqual({
    token: "reset-token",
    newPassword: "Cedar!Orbit47Moon",
  });
});
