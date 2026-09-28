import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Modal } from "react-native";

/**
 * The actionable RTL restart prompt (unified-i18n Wave 8):
 *
 *   1. LTR→RTL: committing Arabic renders the prompt IN ARABIC with the
 *      bodyToRtl copy; RTL→LTR picks bodyToLtr.
 *   2. "Restart now" calls the real Updates.reloadAsync (release path).
 *   3. reloadAsync throwing → the honest dev instruction, never a fake success.
 *   4. "Later" persists the pending-direction flag Settings turns into the
 *      discoverable reminder.
 */
const mockReloadAsync = jest.fn(async () => {});
jest.mock(
  "expo-updates",
  () => ({
    get isEnabled() {
      return true;
    },
    reloadAsync: (...args: unknown[]) => mockReloadAsync(...args),
  }),
  { virtual: true },
);

import * as SecureStore from "expo-secure-store";
import { LocaleProvider } from "@mobile/i18n";
import { RestartPrompt } from "@mobile/components/RestartPrompt";
import { RESTART_PENDING_KEY, RESTART_RESUME_KEY } from "@mobile/restartMachine";

const arCatalog = require("../../../../web/messages/ar.json");
const enCatalog = require("../../../../web/messages/en.json");

const flush = () =>
  act(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
const devFlag = global as unknown as { __DEV__?: boolean };
let devBefore: boolean | undefined;

beforeEach(() => {
  jest.clearAllMocks();
  devBefore = devFlag.__DEV__;
});
afterEach(() => {
  devFlag.__DEV__ = devBefore;
});

const renderPrompt = (locale: string, onDismiss = jest.fn()) => {
  render(
    <LocaleProvider initialLocale={locale}>
      <RestartPrompt visible onDismiss={onDismiss} />
    </LocaleProvider>,
  );
  return onDismiss;
};

test("LTR→RTL: the prompt renders in the NEW language with the to-RTL body", () => {
  renderPrompt("ar");
  // Title and body come from the ARABIC catalog — the language just chosen —
  // interpolated with the Arabic endonym.
  const expectedBody = String(arCatalog.language.restart.bodyToRtl).replace("{locale}", "العربية");
  expect(screen.getByText(expectedBody)).toBeTruthy();
  expect(screen.getByText(String(arCatalog.language.restart.now))).toBeTruthy();
  expect(screen.getByText(String(arCatalog.language.restart.later))).toBeTruthy();
  // The prompt says the UI keeps rendering in the CURRENT direction until restart.
  expect(screen.getByText(String(arCatalog.language.restart.laterNote))).toBeTruthy();
});

test("RTL→LTR: an LTR target on this LTR layout needs no prompt copy mix-up (bodyToLtr path)", () => {
  // planRestart("en", nativeIsRTL=false) → not needed; the component still
  // renders what the caller shows it for. Assert the body key choice via a
  // locale whose direction matches the LTR target: English → bodyToLtr.
  renderPrompt("en");
  const expectedBody = String(enCatalog.language.restart.bodyToLtr).replace("{locale}", "English");
  expect(screen.getByText(expectedBody)).toBeTruthy();
});

test("restart-now (release path) writes the resume flag then reloads", async () => {
  devFlag.__DEV__ = false;
  mockReloadAsync.mockImplementationOnce(async () => {
    expect(screen.UNSAFE_getByType(Modal).props.visible).toBe(false);
  });
  renderPrompt("ar");
  fireEvent.press(screen.getByTestId("restart-now"));
  await flush();
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith(RESTART_RESUME_KEY, expect.any(String));
  expect(mockReloadAsync).toHaveBeenCalledTimes(1);
  // No dev instruction — the reload genuinely ran.
  expect(screen.queryByTestId("restart-dev-instruction")).toBeNull();
});

test("reloadAsync throwing shows the honest dev instruction in the new language", async () => {
  devFlag.__DEV__ = false;
  mockReloadAsync.mockRejectedValueOnce(new Error("ERR_UPDATES_DISABLED"));
  renderPrompt("ar");
  fireEvent.press(screen.getByTestId("restart-now"));
  await flush();
  const notice = screen.getByTestId("restart-dev-instruction");
  expect(notice.props.children).toBe(String(arCatalog.language.restart.dev));
  expect(screen.UNSAFE_getByType(Modal).props.visible).toBe(true);
  // The pending reminder stays alive for the manual relaunch.
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith(RESTART_PENDING_KEY, "rtl");
});

test("dev bundles never pretend to restart", async () => {
  devFlag.__DEV__ = true;
  renderPrompt("ar");
  fireEvent.press(screen.getByTestId("restart-now"));
  await flush();
  expect(mockReloadAsync).not.toHaveBeenCalled();
  expect(screen.getByTestId("restart-dev-instruction")).toBeTruthy();
});

test("later persists the pending-direction flag and dismisses", async () => {
  const onDismiss = renderPrompt("ar");
  fireEvent.press(screen.getByTestId("restart-later"));
  await flush();
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith(RESTART_PENDING_KEY, "rtl");
  expect(onDismiss).toHaveBeenCalledTimes(1);
  expect(mockReloadAsync).not.toHaveBeenCalled();
});
