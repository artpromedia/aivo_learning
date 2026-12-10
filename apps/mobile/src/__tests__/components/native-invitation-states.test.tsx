import type { ComponentProps } from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { AccountInvitation } from "../../screens/AccountInvitation";
import { AccountEntry } from "../../screens/AccountEntry";
import { AccountStepUp } from "../../screens/AccountStepUp";
import { NativeJourneyView } from "../../adultJourney/NativeJourneyView";
import { SignedInAdultInvitation } from "../../adultJourney/SignedInAdultInvitation";
import type { ScreenModel } from "@aivo/adult-journeys";

type Card = ComponentProps<typeof import("../../screens/ClerkAuth").ClerkCard>;
type Field = ComponentProps<typeof import("@mobile/components/mobile-foundation").MobileField>;
type Button = ComponentProps<typeof import("@mobile/components/mobile-foundation").MobileButton>;
type Otp = ComponentProps<typeof import("@mobile/components/auth/OtpInput").OtpInput>;
const mockGetToken = jest.fn(async () => "fresh-proof");
const mockSignOut = jest.fn();
const mockBrowser = jest.fn();
const mockPreview = jest.fn();
const mockResolve = jest.fn();
const mockSignIn = {
  reset: jest.fn(), emailCode: { sendCode: jest.fn(), verifyCode: jest.fn() },
  status: "complete", finalize: jest.fn(),
};
const mockSession = { startVerification: jest.fn(), attemptSecondFactorVerification: jest.fn() };
jest.mock("@clerk/expo", () => ({
  useAuth: () => ({ getToken: mockGetToken, signOut: mockSignOut }),
  useUser: () => ({ user: { id: "principal" } }),
  useSession: () => ({ session: mockSession }),
  useSignIn: () => ({ signIn: mockSignIn }), useSignUp: () => ({}), useSSO: () => ({}),
}));
jest.mock("@clerk/expo/hosted-auth", () => ({ useHostedAuth: () => ({}) }));
jest.mock("expo-auth-session", () => ({}));
jest.mock("expo-web-browser", () => ({ openBrowserAsync: (...args: unknown[]) => mockBrowser(...args) }));
jest.mock("@mobile/nativePasskeys", () => ({ nativePasskeys: () => undefined }));
jest.mock("@mobile/authCapabilities", () => ({ deviceAuthCapabilities: () => ({}), methodAvailable: () => false }));
jest.mock("@/lib/api/wire/base", () => ({ apiUrl: (path: string) => path }));
jest.mock("@/lib/api/wire/access", () => ({ resolveInvitationByToken: jest.fn() }));
jest.mock("../../auth", () => ({ previewInvite: (...args: unknown[]) => mockPreview(...args) }));
jest.mock("../../adultJourney/wire", () => ({
  guardianStatus: jest.fn(), readWorkspaceWire: (...args: unknown[]) => mockResolve(...args),
}));
jest.mock("../../adultJourney/AdultJourneyWorkspace", () => ({ AdultJourneyWorkspace: jest.fn(() => null) }));
jest.mock("../../AppContext", () => ({ useApp: () => ({ currentUser: { userId: "recipient" } }) }));
jest.mock("../../components/AivoWordmark", () => ({ AivoWordmark: () => null }));
jest.mock("@mobile/i18n", () => ({ useTranslations: () => (key: string) => key }));
jest.mock("../../screens/ClerkAuth", () => {
  const { Text, View } = require("react-native");
  return {
    ClerkCard: ({ title, children, testID, onBack, backLabel }: Card) => (
      <View testID={testID}><Text>{title}</Text>{children}{onBack && <Text onPress={onBack}>{backLabel}</Text>}</View>
    ),
    ClerkExchange: () => <Text>exchange</Text>,
  };
});
jest.mock("@mobile/components/auth/OtpInput", () => {
  const { TextInput } = require("react-native");
  return { OtpInput: ({ value, onChange }: Otp) => <TextInput testID="otp" value={value} onChangeText={onChange} /> };
});
jest.mock("@mobile/components/mobile-foundation", () => {
  const { Text, TextInput, View } = require("react-native");
  return {
    MobileThemeProvider: View,
    MobileButton: ({ label, onPress, disabled, testID }: Button) => (
      <Text accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} testID={testID}
        onPress={disabled ? undefined : onPress}>{label}</Text>
    ),
    MobileField: ({ label, ...props }: Field) => <TextInput {...props} accessibilityLabel={label} />,
  };
});

const original = global.fetch;
const invite = { email: "recipient@example.test", token: "opaque", role: "CAREGIVER" };
const response = (status: number, body: object) => ({ ok: status < 400, status, json: async () => body });
beforeEach(() => {
  mockSignIn.emailCode.sendCode.mockResolvedValue({});
  mockSignIn.emailCode.verifyCode.mockResolvedValue({});
  mockSignIn.finalize.mockResolvedValue({});
});
afterEach(() => { global.fetch = original; jest.clearAllMocks(); });

async function submit(onClose = jest.fn()) {
  const ui = render(<AccountEntry onLearner={jest.fn()} onClose={onClose} invitation={invite} />);
  expect(ui.getByDisplayValue(invite.email).props.editable).toBe(false);
  fireEvent.press(ui.getByText("acceptInvite"));
  fireEvent.changeText(await ui.findByTestId("otp"), "123456");
  expect(ui.getByText("verifyInvite")).toBeTruthy();
  expect(global.fetch).not.toHaveBeenCalled();
  fireEvent.press(ui.getByText("continue"));
  return ui;
}

test.each([409, 410])("a %i context has no offer or invitation details", async status => {
  global.fetch = jest.fn().mockResolvedValue(response(status, invite));
  const onClose = jest.fn();
  const ui = render(<AccountInvitation token={invite.token} onClose={onClose} onMissingContext={jest.fn()} onAccepted={jest.fn()} />);
  await ui.findByText("unavailableTitle");
  expect(ui.queryByText("invited")).toBeNull();
  expect(ui.queryByDisplayValue(invite.email)).toBeNull();
  expect(ui.queryByText("acceptInvite")).toBeNull();
  fireEvent.press(ui.getByText("returnToSignIn"));
  expect(onClose).toHaveBeenCalledTimes(1);
});

test("a stalled lookup offers retry and ignores the late card", async () => {
  jest.useFakeTimers();
  try {
    let complete!: (value: ReturnType<typeof response>) => void;
    global.fetch = jest.fn().mockReturnValueOnce(new Promise<ReturnType<typeof response>>(resolve => { complete = resolve; }))
      .mockResolvedValueOnce(response(410, {}));
    const ui = render(<AccountInvitation token={invite.token} onClose={jest.fn()} onMissingContext={jest.fn()} onAccepted={jest.fn()} />);
    act(() => { jest.advanceTimersByTime(12_000); });
    fireEvent.press(ui.getByText("retry"));
    await ui.findByText("unavailableTitle");
    await act(async () => complete(response(200, invite)));
    expect(ui.queryByDisplayValue(invite.email)).toBeNull();
    expect(global.fetch).toHaveBeenCalledTimes(2);
  } finally { jest.useRealTimers(); }
});

test("leaving while fresh proof is unavailable never sends a late acceptance", async () => {
  let resolveProof!: (value: string) => void;
  mockGetToken.mockImplementationOnce(() => new Promise<string>(resolve => { resolveProof = resolve; }));
  global.fetch = jest.fn();
  const ui = await submit();
  await ui.findByTestId("auth-invite-accepting");
  ui.unmount();
  await act(async () => resolveProof("late-proof"));
  expect(global.fetch).not.toHaveBeenCalled();
});

test("a pending acceptance hides the code and waits for the receipt", async () => {
  let accept!: (value: ReturnType<typeof response>) => void;
  global.fetch = jest.fn().mockReturnValue(new Promise<ReturnType<typeof response>>(resolve => { accept = resolve; }));
  const ui = await submit();
  await ui.findByTestId("auth-invite-accepting");
  expect(ui.queryByTestId("otp")).toBeNull();
  expect(ui.queryByText("exchange")).toBeNull();
  await act(async () => accept(response(200, { ok: true, learnerId: "learner" })));
  expect(await ui.findByText("exchange")).toBeTruthy();
  expect(global.fetch).toHaveBeenCalledTimes(1);
});

test.each([[403, "account_unavailable"], [409, "invite_already_accepted"], [410, "invite_unavailable"]] as const)(
  "a %i refusal after proof cannot restore a stale offer", async (status, error) => {
    global.fetch = jest.fn().mockResolvedValue(response(status, { error }));
    const ui = await submit();
    await ui.findByTestId("auth-invite-closed");
    expect(ui.queryByDisplayValue(invite.email)).toBeNull();
    expect(ui.queryByText("wrongInvite")).toBeNull();
    expect(ui.queryByText("acceptInvite")).toBeNull();
    expect(ui.queryByText("exchange")).toBeNull();
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  },
);

test.each(["identity_mismatch", "invite_email_mismatch"])("%s signs out and returns to the bound mailbox", async error => {
  global.fetch = jest.fn().mockResolvedValue(response(403, { error }));
  const ui = await submit();
  await ui.findByText("wrongInvite");
  expect(mockSignOut).toHaveBeenCalledTimes(1);
  expect(ui.getByDisplayValue(invite.email).props.editable).toBe(false);
  expect(ui.queryByText("exchange")).toBeNull();
});

test("a temporary outage offers retry without claiming the invitation closed", async () => {
  global.fetch = jest.fn().mockResolvedValue(response(503, {}));
  const ui = await submit();
  await ui.findByText("retryInvite");
  expect(ui.getByText("acceptInvite")).toBeTruthy();
  expect(ui.queryByText("inviteUnavailable")).toBeNull();
});

test("an unenrolled recipient can continue in the browser without accepting from email alone", async () => {
  global.fetch = jest.fn().mockResolvedValue(response(403, { error: "mfa_required" }));
  mockSession.startVerification.mockResolvedValue({ status: "complete", session: { factorVerificationAge: [0, -1] } });
  const ui = await submit();
  await ui.findByText("verifyAccount");
  fireEvent.press(ui.getByText("continue"));
  fireEvent.press(await ui.findByTestId("auth-step-up-browser"));
  expect(ui.getByText("browserInvite")).toBeTruthy();
  expect(mockBrowser).not.toHaveBeenCalled();
  fireEvent.press(ui.getByText("openInvite"));
  await waitFor(() => expect(mockBrowser).toHaveBeenCalledTimes(1));
  expect(new URL(mockBrowser.mock.calls[0]![0]).pathname).toBe("/accept-invite");
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(ui.queryByText("exchange")).toBeNull();
});

test("returning from browser setup requires a new provider challenge", async () => {
  mockSession.startVerification.mockResolvedValueOnce({ status: "needs_second_factor", supportedSecondFactors: [] })
    .mockResolvedValueOnce({ status: "needs_second_factor", supportedSecondFactors: [{ strategy: "totp" }] });
  mockSession.attemptSecondFactorVerification.mockResolvedValueOnce({ status: "complete" });
  const finish = jest.fn();
  const ui = render(<AccountStepUp level="second_factor" onVerified={finish} onCancel={jest.fn()} />);
  fireEvent.press(ui.getByText("continue"));
  const manage = await ui.findByText("manageSecurity");
  await act(async () => { fireEvent.press(manage); });
  expect(mockBrowser).toHaveBeenCalledWith("/account/security");
  expect(finish).not.toHaveBeenCalled();
  fireEvent.press(ui.getByText("continue"));
  fireEvent.changeText(await ui.findByLabelText("mfaProof"), "123456");
  expect(finish).not.toHaveBeenCalled();
  fireEvent.press(ui.getByText("continue"));
  await waitFor(() => expect(finish).toHaveBeenCalledTimes(1));
});

test("the signed-in review announces acceptance only for the selected command", () => {
  const model: ScreenModel = {
    id: "INV5", title: "Review", panels: [{ title: "Your choice", items: [{ kind: "controls", controls: [
      { label: "Accept", action: { kind: "command", name: "invitations.accept" }, tone: "primary" },
      { label: "Decline", action: { kind: "command", name: "invitations.decline" }, tone: "secondary" },
    ] }] }],
  };
  const props = { model, setValue: jest.fn(), values: {}, run: jest.fn() };
  const ui = render(<NativeJourneyView {...props} busy={false} />);
  fireEvent.press(ui.getByText("Accept"));
  ui.rerender(<NativeJourneyView {...props} busy />);
  expect(ui.getByText("accepting")).toBeTruthy();
  expect(ui.getByText("Decline").props.accessibilityState.disabled).toBe(true);
  ui.rerender(<NativeJourneyView {...props} busy={false} />);
  fireEvent.press(ui.getByText("Decline"));
  ui.rerender(<NativeJourneyView {...props} busy />);
  expect(ui.queryByText("accepting")).toBeNull();
});

test.each(["withdrawn", "declined", "consumed", "expired"])("authorized %s links explain the closed state privately", async link => {
  mockPreview.mockResolvedValue({ ok: false, reason: "collaboration" });
  mockResolve.mockResolvedValue({ link, kind: "family-invitation", verifiedRecipientId: "recipient",
    recordId: "f05de4b7-01f4-45ed-b161-78d57142ff87", revision: "2" });
  const ui = render(<SignedInAdultInvitation token={invite.token} webHref="https://example.test" onClose={jest.fn()} />);
  await ui.findByText(link + ".title");
  expect(ui.queryByText("switchAccount")).toBeNull();
  expect(ui.queryByText("continueInBrowser")).toBeNull();
  expect(ui.getByText("backToWorkspace")).toBeTruthy();
});
