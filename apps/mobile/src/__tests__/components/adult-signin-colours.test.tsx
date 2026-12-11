import * as React from "react";
import { StyleSheet, Text, View } from "react-native";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Login } from "@mobile/screens/Login";
import { ClerkPassword } from "@mobile/screens/ClerkAuth";
import { GRADIENT } from "@mobile/theme";
import { ACCESS } from "@mobile/components/auth/accessStyles";

const mockSignIn = jest.fn();
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ signIn: mockSignIn, signInLearner: jest.fn(), verifyMfa: jest.fn() }),
}));
jest.mock("@mobile/authProvider", () => ({
  clerkEnabled: () => false, consumeSignInLinkHint: () => null,
  onSignInLinkHint: () => () => {}, shouldOpenLegacyDoor: () => false,
}));
jest.mock("@mobile/familyDevice", () => ({
  loadDeviceFamily: async () => null, loadDeviceFamilyOutcome: async () => "none",
}));
jest.mock("@mobile/components/LanguageSheet", () => ({ PreAuthLanguageOverlay: () => null }));
jest.mock("@mobile/screens/InviteGate", () => ({ InviteGate: () => null }));
jest.mock("@mobile/screens/PinGate", () => ({ PinGate: () => null }));
jest.mock("@mobile/screens/FocusDeviceSetup", () => ({ FocusDeviceSetup: () => null }));
jest.mock("@mobile/screens/WelcomeAccept", () => ({ WelcomeAccept: () => null }));
jest.mock("@mobile/screens/AuthScreens", () => ({
  MfaVerify: () => null, ForgotPassword: () => null, ResetPassword: () => null, Signup: () => null,
}));
jest.mock("@mobile/sso", () => ({ startSsoForEmail: jest.fn() }));
jest.mock("@clerk/expo", () => ({
  isClerkAPIResponseError: () => false, useAuth: jest.fn(), useSignIn: jest.fn(), useSignUp: jest.fn(), useSSO: jest.fn(),
}));
jest.mock("expo-web-browser", () => ({ maybeCompleteAuthSession: jest.fn() }));
jest.mock("expo-auth-session", () => ({ makeRedirectUri: () => "aivo://sso-callback" }));

beforeEach(() => {
  mockSignIn.mockReset().mockResolvedValue({ ok: false, message: "Sign-in unavailable" });
});

async function renderLogin() {
  render(<Login />);
  await act(async () => {});
}

it("uses the access accent for the adult tab, selected parent, sign-in action and forgot-password link", async () => {
  await renderLogin();
  const tab = screen.getByTestId("auth-mode-adult");
  expect(tab.props.accessibilityState.selected).toBe(true);
  expect(StyleSheet.flatten(within(tab).UNSAFE_getAllByType(View)[0].props.style).backgroundColor).toBe(ACCESS.accent);
  const role = screen.getByTestId("auth-role-parent");
  expect(role.props.accessibilityState.selected).toBe(true);
  expect(StyleSheet.flatten(within(role).UNSAFE_getAllByType(View)[0].props.style).backgroundColor).toBe(ACCESS.accent);
  const submit = screen.getByTestId("auth-legacy-submit");
  expect(within(submit).getByText("Sign in as Parent")).toBeTruthy();
  expect(StyleSheet.flatten(within(submit).UNSAFE_getAllByType(View)[0].props.style).backgroundColor).toBe(ACCESS.accent);
  expect(StyleSheet.flatten(within(screen.getByTestId("auth-legacy-forgot")).UNSAFE_getByType(Text).props.style).color).toBe(ACCESS.accent);
});

it("uses the access accent for each adult role and preserves the sign-in request", async () => {
  await renderLogin();
  for (const role of ["caregiver", "teacher", "therapist", "parent"]) {
    fireEvent.press(screen.getByTestId(`auth-role-${role}`));
    const selected = screen.getByTestId(`auth-role-${role}`);
    expect(selected.props.accessibilityState.selected).toBe(true);
    expect(StyleSheet.flatten(within(selected).UNSAFE_getAllByType(View)[0].props.style).backgroundColor).toBe(ACCESS.accent);
  }
  fireEvent.changeText(screen.getByTestId("auth-email-input"), "parent@example.invalid");
  fireEvent.changeText(screen.getByTestId("auth-password-input"), "test-password");
  await act(async () => { fireEvent.press(screen.getByTestId("auth-legacy-submit")); });
  expect(mockSignIn).toHaveBeenCalledWith("parent@example.invalid", "test-password");
  expect(screen.getByTestId("auth-error-banner")).toBeTruthy();
});

it("preserves the learner gradient and restores the access accent on returning to adult", async () => {
  await renderLogin();
  await act(async () => { fireEvent.press(screen.getByTestId("auth-mode-learner")); });
  const tab = screen.getByTestId("auth-mode-learner");
  expect(tab.props.accessibilityState.selected).toBe(true);
  expect(within(tab).UNSAFE_getByType(LinearGradient).props.colors).toEqual(GRADIENT);
  expect(screen.queryByTestId("auth-legacy-submit")).toBeNull();
  await act(async () => { fireEvent.press(screen.getByTestId("auth-mode-adult")); });
  expect(StyleSheet.flatten(within(screen.getByTestId("auth-mode-adult")).UNSAFE_getAllByType(View)[0].props.style).backgroundColor).toBe(ACCESS.accent);
});

it("uses the access accent for the Clerk password submit and recovery-method link", () => {
  render(<ClerkPassword busy={false} error={null} onSubmit={jest.fn()} onEmailCodeInstead={jest.fn()} onBack={jest.fn()} />);
  expect(StyleSheet.flatten(screen.getByTestId("auth-clerk-password-submit").props.style).backgroundColor).toBe(ACCESS.accent);
  expect(StyleSheet.flatten(within(screen.getByTestId("auth-email-code-instead")).UNSAFE_getByType(Text).props.style).color).toBe(ACCESS.accent);
});
