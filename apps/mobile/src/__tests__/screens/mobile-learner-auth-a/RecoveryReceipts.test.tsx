import { act, fireEvent } from "@testing-library/react-native";
import en from "@messages/en.json";
import { renderMobileScreen } from "./testSupport";

jest.setTimeout(15000);
const original = global.fetch;
const messages = en.mobile.pages.authScreens;
const translations = Object.fromEntries(Object.entries(messages).map(([key, value]) =>
  ["mobile.pages.authScreens." + key, String(value)]));
afterEach(() => { global.fetch = original; });

function setup(name: "ResetPassword" | "ForgotPassword", body: unknown) {
  const request = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => body });
  global.fetch = request as typeof fetch;
  const onDone = jest.fn();
  const ui = renderMobileScreen("../../../screens/AuthScreens", name,
    { token: "synthetic", onDone, onBack: jest.fn() }, { translations });
  if (name === "ResetPassword") {
    for (const id of ["auth-reset-password", "auth-reset-confirm"]) {
      fireEvent.changeText(ui.getByTestId(id), "Cedar!Orbit47Moon");
    }
  } else fireEvent.changeText(ui.getByTestId("auth-forgot-email"), "a@example.test");
  const submit = () => fireEvent.press(ui.getByTestId(name === "ResetPassword" ? "auth-reset-submit" : "auth-forgot-submit"));
  return { ui, onDone, request, submit };
}
for (const name of ["ResetPassword", "ForgotPassword"] as const) {
  for (const body of [{}, { ok: false }, { ok: false, status: "success" }]) {
    test(name + " requires a positive receipt for " + JSON.stringify(body), async () => {
      const { ui, onDone, request, submit } = setup(name, body);
      await act(async () => { submit(); });
      expect(ui.getByTestId("auth-error-banner")).toBeTruthy();
      expect(onDone).not.toHaveBeenCalled();
      request.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ ok: true }) });
      await act(async () => { submit(); });
      if (name === "ResetPassword") expect(onDone).toHaveBeenCalledTimes(1);
      else expect(ui.getByText(messages.checkEmailTitle)).toBeTruthy();
    });
  }
}
test("a dismissed reset cannot complete navigation on a late response", async () => {
  const { ui, onDone, request, submit } = setup("ResetPassword", {});
  let finish!: () => void;
  request.mockImplementationOnce(() => new Promise(resolve => {
    finish = () => resolve({ ok: true, status: 200, json: async () => ({ ok: true }) });
  }));
  submit();
  ui.unmount();
  await act(async () => { finish(); });
  expect(onDone).not.toHaveBeenCalled();
});
