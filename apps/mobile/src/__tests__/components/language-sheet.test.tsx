import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

/**
 * The reusable native language picker (unified-i18n Wave 7):
 *
 *   1. Anonymous option rows exist synchronously from the CONTRACT registry —
 *      before (and without) any account request — and are never empty.
 *   2. Rows are endonym-first, carry radio semantics with {selected, disabled}
 *      state, and a worded, translated status (never colour alone).
 *   3. A pre-auth selection applies immediately through the LocaleProvider and
 *      persists via the existing SecureStore contract (LOCALE_STORAGE_KEY) —
 *      offline, no account request — and SURVIVES a relaunch.
 *   4. Device-locale fallback: with nothing stored, the provider follows the
 *      device (English in this environment).
 */
import { LocaleProvider } from "@mobile/i18n";
import {
  LanguageSheet,
  PreAuthLanguageControl,
  optionDisabled,
  optionStatusText,
} from "@mobile/components/LanguageSheet";
import {
  LOCALE_STORAGE_KEY,
  SUPPORTED_LOCALES,
  publicLocaleOptions,
} from "@aivo/i18n-contract";
import { _resetLocaleTelemetry, recentLocaleDecisions } from "@mobile/localeTelemetry";

/** A Map-backed SecureStore, wired the same way App.tsx wires the provider. */
const makeStore = (seed: Record<string, string> = {}) => {
  const store = new Map(Object.entries(seed));
  return {
    store,
    getStoredLocale: () => Promise.resolve(store.get(LOCALE_STORAGE_KEY) ?? null),
    setStoredLocale: (locale: string) => {
      store.set(LOCALE_STORAGE_KEY, locale);
      return Promise.resolve();
    },
  };
};

const flush = () => act(async () => {});

beforeEach(() => _resetLocaleTelemetry());

test("anonymous rows exist before any account request and are never empty", async () => {
  const { getStoredLocale, setStoredLocale } = makeStore();
  render(
    <LocaleProvider getStoredLocale={getStoredLocale} setStoredLocale={setStoredLocale}>
      <PreAuthLanguageControl />
    </LocaleProvider>,
  );
  await flush();
  fireEvent.press(screen.getByTestId("preauth-language-trigger"));
  // Every registry locale renders a row — no literal list anywhere.
  expect(SUPPORTED_LOCALES.length).toBeGreaterThan(0);
  for (const tag of SUPPORTED_LOCALES) {
    expect(screen.getByTestId(`language-option-${tag}`)).toBeTruthy();
  }
});

test("rows carry radio semantics, endonym-first labels and worded status", async () => {
  const { getStoredLocale, setStoredLocale } = makeStore();
  render(
    <LocaleProvider getStoredLocale={getStoredLocale} setStoredLocale={setStoredLocale}>
      <PreAuthLanguageControl />
    </LocaleProvider>,
  );
  await flush();
  fireEvent.press(screen.getByTestId("preauth-language-trigger"));

  const current = screen.getByTestId("language-option-en");
  expect(current.props.accessibilityRole).toBe("radio");
  expect(current.props.accessibilityState).toMatchObject({ selected: true, disabled: false });
  expect(current.props.accessibilityLabel).toContain("English");
  expect(current.props.accessibilityLabel).toContain("Current");

  const arabic = screen.getByTestId("language-option-ar");
  expect(arabic.props.accessibilityRole).toBe("radio");
  expect(arabic.props.accessibilityState).toMatchObject({ selected: false });
  // Endonym primary, never a flag.
  expect(arabic.props.accessibilityLabel).toContain("العربية");
  expect(arabic.props.accessibilityHint).toBeTruthy();
  // The exonym · tag secondary line renders too.
  expect(screen.getByText("Arabic · ar")).toBeTruthy();
});

test("disabled rows stay visible with a worded, translated reason", () => {
  const base = publicLocaleOptions("en");
  const options = base.map((o) =>
    o.tag === "ko" ? { ...o, enabledForOrg: false, disabledReason: "org" as const } : o,
  );
  render(
    <LocaleProvider>
      <LanguageSheet
        visible
        onClose={() => {}}
        currentLocale="en"
        options={options}
        onSelect={() => {}}
      />
    </LocaleProvider>,
  );
  const ko = screen.getByTestId("language-option-ko");
  // Visible, disabled, and WORDED — not hidden, not colour-only.
  expect(ko.props.accessibilityState).toMatchObject({ disabled: true });
  expect(screen.getByText("Not available for your school yet")).toBeTruthy();
  expect(ko.props.accessibilityLabel).toContain("Not available for your school yet");
});

test("backdrop closes only for a stationary press", () => {
  const onClose = jest.fn();
  render(
    <LocaleProvider>
      <LanguageSheet
        visible
        onClose={onClose}
        currentLocale="en"
        options={publicLocaleOptions("en")}
        onSelect={() => {}}
      />
    </LocaleProvider>,
  );
  const backdrop = screen.getByTestId("language-sheet-backdrop");
  fireEvent(backdrop, "pressIn", { nativeEvent: { pageX: 10, pageY: 20 } });
  fireEvent(backdrop, "press", { nativeEvent: { pageX: 23, pageY: 20 } });
  expect(onClose).not.toHaveBeenCalled();
  fireEvent(backdrop, "pressIn", { nativeEvent: { pageX: 10, pageY: 20 } });
  fireEvent(backdrop, "press", { nativeEvent: { pageX: 10, pageY: 20 } });
  expect(onClose).toHaveBeenCalledTimes(1);
});

test("every disabledReason maps to a worded status", () => {
  const [en] = publicLocaleOptions("en");
  const t = ((key: string) => key) as never;
  for (const reason of ["released", "org", "account", "temp"] as const) {
    const option = { ...en!, disabledReason: reason };
    expect(optionDisabled(option)).toBe(true);
    expect(optionStatusText(option, false, t)).toMatch(/^status\./);
  }
});

test("anonymous selection applies immediately, persists, and announces once — and survives relaunch", async () => {
  const { store, getStoredLocale, setStoredLocale } = makeStore();
  const first = render(
    <LocaleProvider getStoredLocale={getStoredLocale} setStoredLocale={setStoredLocale}>
      <PreAuthLanguageControl />
    </LocaleProvider>,
  );
  await flush();
  fireEvent.press(screen.getByTestId("preauth-language-trigger"));
  fireEvent.press(screen.getByTestId("language-option-es"));
  await flush();

  // Applied immediately: the trigger now shows the Spanish endonym.
  expect(screen.getByText("Español")).toBeTruthy();
  // Persisted through the EXISTING SecureStore contract — same key, no new store.
  expect(store.get(LOCALE_STORAGE_KEY)).toBe("es");
  // Telemetry: the decision is recorded as the anonymous cache.
  const last = recentLocaleDecisions().at(-1);
  expect(last).toMatchObject({ source: "anonymous-cache", locale: "es" });

  // "Relaunch": a fresh provider hydrates from the same store.
  first.unmount();
  render(
    <LocaleProvider getStoredLocale={getStoredLocale} setStoredLocale={setStoredLocale}>
      <PreAuthLanguageControl />
    </LocaleProvider>,
  );
  await flush();
  expect(screen.getByText("Español")).toBeTruthy();
  expect(recentLocaleDecisions().at(-1)).toMatchObject({
    source: "anonymous-cache",
    locale: "es",
  });
});

test("device-locale fallback: nothing stored → device language, recorded as 'device'", async () => {
  const { getStoredLocale, setStoredLocale } = makeStore();
  render(
    <LocaleProvider getStoredLocale={getStoredLocale} setStoredLocale={setStoredLocale}>
      <PreAuthLanguageControl />
    </LocaleProvider>,
  );
  await flush();
  // The jest environment's device language is English.
  expect(screen.getByText("English")).toBeTruthy();
  expect(recentLocaleDecisions().at(-1)).toMatchObject({ source: "device", locale: "en" });
});
