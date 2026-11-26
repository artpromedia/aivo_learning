import type { ComponentProps } from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { AccountEntry } from "../../screens/AccountEntry";
import { PinPad } from "../../components/PinPad";
import { AccountSecurity } from "../../screens/AccountSecurity";
import { AccountStepUp } from "../../screens/AccountStepUp";

type ClerkCardProps = ComponentProps<typeof import("../../screens/ClerkAuth").ClerkCard>;
type ClerkExchangeProps = ComponentProps<typeof import("../../screens/ClerkAuth").ClerkExchange>;
type OtpProps = ComponentProps<typeof import("@mobile/components/auth/OtpInput").OtpInput>;
type ButtonProps = ComponentProps<typeof import("@mobile/components/mobile-foundation").MobileButton>;
type FieldProps = ComponentProps<typeof import("@mobile/components/mobile-foundation").MobileField>;

const mockGetToken = jest.fn(async () => "proof");
const mockSignOut = jest.fn();
const mockSignIn = { status: "complete", finalize: jest.fn(), reset: jest.fn(), emailCode: { sendCode: jest.fn(), verifyCode: jest.fn() } };
const mockStartHostedAuth = jest.fn();
const mockSession = { startVerification: jest.fn(), attemptSecondFactorVerification: jest.fn() };
jest.mock("@clerk/expo", () => ({ useAuth: () => ({ getToken: mockGetToken, signOut: mockSignOut }), useUser: () => ({ user: { id: "adult" } }), useSession: () => ({ session: mockSession }), useSignIn: () => ({ signIn: mockSignIn }), useSignUp: () => ({}), useSSO: () => ({}) }));
jest.mock("@clerk/expo/hosted-auth", () => ({ useHostedAuth: () => ({ startHostedAuth: mockStartHostedAuth }) }));
jest.mock("expo-auth-session", () => ({ makeRedirectUri: ({ path }: { path: string }) => "aivo://" + path }));
jest.mock("expo-web-browser", () => ({}));
jest.mock("@mobile/familyDevice", () => ({}));
jest.mock("@mobile/AppContext", () => ({ useApp: () => ({ role: "teacher" }), useRouteIntent: () => null }));
jest.mock("../../screens/GuardianPinReset", () => ({ GuardianPinReset: () => null }));
jest.mock("@mobile/nativePasskeys", () => ({ nativePasskeys: () => undefined }));
jest.mock("@/lib/api/wire/base", () => ({ apiUrl: (path: string) => path }));
jest.mock("@mobile/authCapabilities", () => ({ deviceAuthCapabilities: () => ({}), methodAvailable: () => true }));
jest.mock("@mobile/i18n", () => ({ useTranslations: () => (key: string) => key, useLocale: () => ({ locale: "en", dir: "ltr" }) }));
jest.mock("../../screens/ClerkAuth", () => {
  const { Text, View } = require("react-native");
  return {
    ClerkCard: ({ title, children, testID }: ClerkCardProps) => (
      <View testID={testID}><Text>{title}</Text>{children}</View>
    ),
    ClerkExchange: ({ intent }: ClerkExchangeProps) => <Text>{intent}</Text>,
  };
});
jest.mock("@mobile/components/auth/OtpInput", () => {
  const { TextInput } = require("react-native");
  return { OtpInput: ({ value, onChange }: OtpProps) => <TextInput testID="otp" value={value} onChangeText={onChange} /> };
});
jest.mock("@mobile/components/mobile-foundation", () => {
  const { Text, TextInput, View } = require("react-native");
  return {
    MobileThemeProvider: View,
    MobileButton: ({ label, onPress, disabled, testID }: ButtonProps) => (
      <Text accessibilityRole="button" disabled={disabled} testID={testID} onPress={disabled ? undefined : onPress}>{label}</Text>
    ),
    MobileField: ({ label, ...props }: FieldProps) => <TextInput {...props} accessibilityLabel={label} />,
  };
});
const previousFetch = global.fetch;
afterEach(() => { global.fetch = previousFetch; jest.clearAllMocks(); });

test("email-first entry never treats an unknown sign-in as signup and keeps challenge wording neutral", async () => {
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ mode: "password" }) });
  mockSignIn.emailCode.sendCode.mockResolvedValue({ error: { code: "form_identifier_not_found" } });
  const ui = render(<AccountEntry onLearner={jest.fn()} />);
  fireEvent.changeText(ui.getByTestId("auth-entry-email-input"), "+12025550123");
  fireEvent.press(ui.getByTestId("auth-entry-continue"));
  await ui.findByText("invalidEmail"); expect(global.fetch).not.toHaveBeenCalled();
  fireEvent.changeText(ui.getByTestId("auth-entry-email-input"), "adult@example.test");
  fireEvent.press(ui.getByTestId("auth-entry-continue"));
  await ui.findByTestId("auth-entry-password");
  fireEvent.press(ui.getByText("emailCode"));
  await ui.findByText("neutralCode");
  expect(mockStartHostedAuth).not.toHaveBeenCalled();
  expect(mockSignIn.emailCode.sendCode).toHaveBeenCalledWith({ emailAddress: "adult@example.test" });
});

test("only a completed hosted family session carries family creation intent", async () => {
  mockStartHostedAuth.mockResolvedValueOnce({}).mockResolvedValueOnce({ createdSessionId: "sess_test" });
  const ui = render(<AccountEntry onLearner={jest.fn()} />);
  fireEvent.press(ui.getByTestId("auth-create-family")); await ui.findByText("closed");
  expect(ui.queryByText("family_signup")).toBeNull();
  fireEvent.press(ui.getByTestId("auth-create-family")); await ui.findByText("family_signup");
  expect(mockStartHostedAuth).toHaveBeenCalledWith({ mode: "sign-up", redirectUrl: "aivo://account-return" });
});

test("privileged assurance retries only after a verified enrolled backup code", async () => {
  mockSession.startVerification.mockResolvedValue({ status: "needs_second_factor", supportedSecondFactors: [{ strategy: "backup_code" }] });
  mockSession.attemptSecondFactorVerification.mockResolvedValue({ status: "complete" });
  const finish = jest.fn();
  const ui = render(<AccountStepUp level="second_factor" onVerified={finish} onCancel={jest.fn()} />);
  fireEvent.press(ui.getByText("continue")); const field = await ui.findByLabelText("backupProof");
  expect(mockSession.startVerification).toHaveBeenCalledWith({ level: "second_factor" });
  expect(finish).not.toHaveBeenCalled();
  fireEvent.changeText(field, "abc123"); fireEvent.press(ui.getByText("continue"));
  await waitFor(() => expect(finish).toHaveBeenCalledTimes(1));
});

test.each([4, 5, 6])("learner PIN submits exactly %i digits only on Done", async count => {
  const done = jest.fn(); const ui = render(<PinPad variable onComplete={done} />);
  for (let n=1; n<=count; n++) fireEvent.press(ui.getByTestId("auth-pin-key-"+n));
  expect(done).not.toHaveBeenCalled(); fireEvent.press(ui.getByTestId("auth-pin-done"));
  await waitFor(() => expect(done).toHaveBeenCalledWith("123456".slice(0,count)));
});


test("failed invite acceptance retains the locked token flow and never enters the exchange", async () => {
  global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
  mockSignIn.emailCode.sendCode.mockResolvedValue({}); mockSignIn.emailCode.verifyCode.mockResolvedValue({}); mockSignIn.finalize.mockResolvedValue({});
  const accepted = jest.fn();
  const ui = render(<AccountEntry onLearner={jest.fn()} invitation={{email: "invitee@example.test", role:"TEACHER", token:"opaque"}} onInviteAccepted={accepted} />);
  fireEvent.press(ui.getByText("acceptInvite")); await ui.findByTestId("otp");
  fireEvent.changeText(ui.getByTestId("otp"), "123456"); fireEvent.press(ui.getByText("continue"));
  await ui.findByText("inviteUnavailable");
  expect(global.fetch).toHaveBeenCalledWith("/api/mobile/invitations/accept", expect.objectContaining({ headers: expect.objectContaining({authorization:"Bearer proof"}), body:JSON.stringify({token:"opaque"}) }));
  expect(accepted).not.toHaveBeenCalled(); expect(mockSignOut).toHaveBeenCalled(); expect(ui.queryByText("sign_in")).toBeNull();
});

test("recovery phone posts the normalized number and requires the server-specified second factor before retry", async () => {
  const ok = (body: object, status=200) => ({ok:status<400,status,json:async()=>body});
  global.fetch = jest.fn().mockResolvedValueOnce(ok({phone:null,available:true})).mockResolvedValueOnce(ok({error:"reverification_required",clerk_error:{metadata:{reverification:{level:"second_factor"}}}},403)).mockResolvedValueOnce(ok({challengeId:"challenge",ending:"0108"},202));
  mockSession.startVerification.mockResolvedValue({ status:"needs_second_factor",supportedSecondFactors:[{strategy:"totp"}] });
  mockSession.attemptSecondFactorVerification.mockResolvedValue({status:"complete"});
  const ui = render(<AccountSecurity />);
  fireEvent.press(ui.getByText("recoveryPhone")); fireEvent.changeText(await ui.findByLabelText("intlPhone"), "+1 (202) 555-0108"); fireEvent.press(ui.getByText("sendCode"));
  await ui.findByText("verifyAccount"); expect(global.fetch).toHaveBeenCalledTimes(2);
  fireEvent.press(ui.getByText("continue")); fireEvent.changeText(await ui.findByLabelText("mfaProof"),"123456"); fireEvent.press(ui.getByText("continue"));
  await ui.findByLabelText("phoneCode");
  expect(mockSession.startVerification).toHaveBeenCalledWith({level:"second_factor"}); expect(global.fetch).toHaveBeenCalledTimes(3);
  expect(global.fetch).toHaveBeenLastCalledWith("/api/mobile/recovery-contact/phone",expect.objectContaining({headers:expect.objectContaining({authorization:"Bearer proof"}),body:JSON.stringify({phoneNumber:"+12025550108"})}));
  expect(mockGetToken).toHaveBeenCalledWith({skipCache:true});
});
