import { act, fireEvent } from "@testing-library/react-native";
import en from "@messages/en.json";
import { renderMobileScreen } from "./testSupport";

// The first render loads the native password-policy and accessibility components.
jest.setTimeout(15_000);

const originalFetch = global.fetch;
const messages = en.mobile.pages.authScreens;
const translations = {
  ...Object.fromEntries(Object.entries(messages).map(([key, value]) => [`mobile.pages.authScreens.${key}`, String(value)])),
  "auth.passwordPolicy.breached": en.auth.passwordPolicy.breached,
};
const email = "alex@example.invalid";
const receipt = { status: "success", data: { next: "check_email" } };

afterEach(() => { global.fetch = originalFetch; });

function setup(response: Promise<{ status: number; body: unknown }>) {
  const request = jest.fn(async () => {
    const { status, body } = await response;
    return { status, ok: status === 200, json: async () => body };
  });
  global.fetch = request as unknown as typeof fetch;
  const onDone = jest.fn();
  const ui = renderMobileScreen("../../../screens/AuthScreens", "Signup", { onDone, onBack: jest.fn() }, { translations });
  fireEvent.changeText(ui.getByTestId("auth-signup-name"), "Alex Example");
  fireEvent.changeText(ui.getByTestId("auth-signup-email"), ` ${email} `);
  fireEvent.changeText(ui.getByTestId("auth-signup-password"), "Cedar!Orbit47Moon");
  return { ui, request, onDone };
}

test.each([
  ["private receipt", 200, receipt],
  ["legacy new account", 200, { status: "success", data: { userId: "private-id", accessToken: "private-token" } }],
  ["legacy existing account", 409, { status: "error", error: { code: "EMAIL_TAKEN", message: "Email already registered" } }],
] as const)("signup shows the same receipt and awaits explicit sign-in for %s", async (_, status, body) => {
  const { ui, request, onDone } = setup(Promise.resolve({ status, body }));
  await act(async () => { fireEvent.press(ui.getByTestId("auth-signup-submit")); });
  expect(ui.getByText(messages.checkEmailTitle)).toBeTruthy();
  expect(messages.signupSentSub).toContain("If you already have an account, sign in.");
  expect(ui.getByText(messages.signupSentSub.replace("{email}", email))).toBeTruthy();
  expect(ui.queryByTestId("auth-error-banner")).toBeNull();
  expect(ui.queryByTestId("auth-signup-password")).toBeNull();
  expect(onDone).not.toHaveBeenCalled();
  expect(request).toHaveBeenCalledTimes(1);
  fireEvent.press(ui.getByText(messages.backToSignIn));
  expect(onDone).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledTimes(1);
});

test("the registration receipt identifies the submitted address even if the form changes during the request", async () => {
  let complete!: (value: { status: number; body: unknown }) => void;
  const { ui } = setup(new Promise((resolve) => { complete = resolve; }));
  fireEvent.press(ui.getByTestId("auth-signup-submit"));
  fireEvent.changeText(ui.getByTestId("auth-signup-email"), "second@example.invalid");
  await act(async () => { complete({ status: 200, body: receipt }); });
  expect(ui.getByText(messages.signupSentSub.replace("{email}", email))).toBeTruthy();
});

test.each([
  [200, {}],
  [200, { status: "success", data: { next: "unexpected" } }],
  [409, { status: "error", error: { code: "REGISTER_FAILED", message: "Other conflict" } }],
  [409, { status: "error", error: { code: "EMAIL_TAKEN", message: "Other conflict" } }],
  [503, { status: "error", error: { code: "IDENTITY_UNCONFIGURED", message: "Identity unavailable" } }],
] as const)("signup refuses ambiguous or failed receipts (%s, %j)", async (status, body) => {
  const { ui, onDone } = setup(Promise.resolve({ status, body }));
  await act(async () => { fireEvent.press(ui.getByTestId("auth-signup-submit")); });
  expect(ui.getByText(messages.signupError)).toBeTruthy();
  expect(ui.queryByText(messages.checkEmailTitle)).toBeNull();
  expect(onDone).not.toHaveBeenCalled();
});

test("safe password-policy feedback remains actionable without exposing gateway messages", async () => {
  const { ui } = setup(Promise.resolve({
    status: 400,
    body: { status: "error", error: { code: "REGISTER_FAILED", message: "Internal detail", details: ["breached"] } },
  }));
  await act(async () => { fireEvent.press(ui.getByTestId("auth-signup-submit")); });
  expect(ui.getByText(en.auth.passwordPolicy.breached)).toBeTruthy();
  expect(ui.queryByText("Internal detail")).toBeNull();
  expect(ui.queryByText(messages.checkEmailTitle)).toBeNull();
});
