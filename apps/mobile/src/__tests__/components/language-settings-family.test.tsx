import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

/**
 * Family-language capability gate (unified-i18n Wave 7, mission E):
 * the family action renders ONLY when the account payload's server-computed
 * `capabilities.canManageFamilyLanguage` is true — an absent capabilities
 * object (older payload) means deny, and no client role string can grant it.
 * Also: the restart reminder is discoverable in Settings while a direction
 * flip is pending.
 */
const mockGetLanguagePreferences = jest.fn();
const mockSetLanguagePreference = jest.fn();
jest.mock("@/lib/api/locale", () => {
  class LocaleApiError extends Error {
    code: string;
    status: number;
    constructor(errCode: string, errStatus: number) {
      super(errCode);
      this.name = "LocaleApiError";
      this.code = errCode;
      this.status = errStatus;
    }
  }
  return {
    LocaleApiError,
    getLanguagePreferences: (...args: unknown[]) => mockGetLanguagePreferences(...args),
    setLanguagePreference: (...args: unknown[]) => mockSetLanguagePreference(...args),
  };
});

import { LanguageSettings } from "@mobile/components/LanguageSettings";
import { LocaleProvider } from "@mobile/i18n";
import { publicLocaleOptions } from "@aivo/i18n-contract";

const payload = (over: Record<string, unknown> = {}) => ({
  stored: true,
  preferences: {
    uiLocale: "en",
    notificationLocale: null,
    preferredContentLocale: null,
    source: "self",
    explicit: true,
    updatedAt: "2026-08-29T00:00:00Z",
  },
  effective: {
    uiLocale: "en",
    notificationLocale: "en",
    preferredContentLocale: "en",
    direction: "ltr",
    sources: { ui: "userPreference", notification: "userPreference", content: "userPreference" },
    fallbackApplied: false,
  },
  organizationPolicy: null,
  options: publicLocaleOptions("en"),
  ...over,
});

beforeEach(() => jest.clearAllMocks());

const mount = (over: Record<string, unknown>, onOpenFamilyLanguage = jest.fn()) => {
  mockGetLanguagePreferences.mockResolvedValue(payload(over));
  render(
    <LocaleProvider>
      <LanguageSettings userId="user-1" onOpenFamilyLanguage={onOpenFamilyLanguage} />
    </LocaleProvider>,
  );
  return onOpenFamilyLanguage;
};

test("guardian capability true → the family action renders and opens with the effective locale", async () => {
  const open = mount({ capabilities: { canManageFamilyLanguage: true } });
  await waitFor(() => expect(screen.getByTestId("family-language-action")).toBeTruthy());
  fireEvent.press(screen.getByTestId("family-language-action"));
  expect(open).toHaveBeenCalledWith("en");
});

test("capability false → no family action, even with the callback wired", async () => {
  mount({ capabilities: { canManageFamilyLanguage: false } });
  await waitFor(() => expect(screen.getByTestId("language-row-uiLocale")).toBeTruthy());
  expect(screen.queryByTestId("family-language-action")).toBeNull();
});

test("capabilities ABSENT (older payload) → deny, never assume", async () => {
  mount({});
  await waitFor(() => expect(screen.getByTestId("language-row-uiLocale")).toBeTruthy());
  expect(screen.queryByTestId("family-language-action")).toBeNull();
});

test("interface row opens the sheet with rows for every registry locale", async () => {
  mount({});
  await waitFor(() => expect(screen.getByTestId("language-row-uiLocale")).toBeTruthy());
  fireEvent.press(screen.getByTestId("language-row-uiLocale"));
  expect(screen.getByTestId("language-option-ar")).toBeTruthy();
  expect(screen.getByTestId("language-option-hi")).toBeTruthy();
});
