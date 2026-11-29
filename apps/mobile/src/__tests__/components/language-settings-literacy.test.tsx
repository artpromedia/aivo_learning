import * as React from "react";
import { render, screen, waitFor, within } from "@testing-library/react-native";

/**
 * E2E-13: Settings > Language (LanguageSettings) says which language
 * literacy lessons use, to anyone whose languages are not all English.
 * The real section, the real account-locale hook and the real mobile i18n
 * runtime render the shared catalogs; only the network client is replaced.
 */
const mockGetLanguagePreferences = jest.fn();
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
    setLanguagePreference: jest.fn(),
  };
});

import { LanguageSettings } from "@mobile/components/LanguageSettings";
import { LocaleProvider } from "@mobile/i18n";
import { publicLocaleOptions, type SupportedLocale } from "@aivo/i18n-contract";

const payload = (ui: SupportedLocale, content: SupportedLocale | null = null) => ({
  stored: true,
  preferences: {
    uiLocale: ui,
    notificationLocale: null,
    preferredContentLocale: content,
    source: "self",
    explicit: true,
    updatedAt: "2026-11-29T00:00:00Z",
  },
  effective: {
    uiLocale: ui,
    notificationLocale: ui,
    preferredContentLocale: content ?? ui,
    direction: "ltr",
    sources: { ui: "userPreference", notification: "userPreference", content: "userPreference" },
    fallbackApplied: false,
  },
  organizationPolicy: null,
  options: publicLocaleOptions(ui),
  capabilities: { canManageFamilyLanguage: false },
});

beforeEach(() => jest.clearAllMocks());

const mount = async (locale: SupportedLocale, prefs: ReturnType<typeof payload>) => {
  mockGetLanguagePreferences.mockResolvedValue(prefs);
  render(
    <LocaleProvider initialLocale={locale}>
      <LanguageSettings userId="user-1" />
    </LocaleProvider>,
  );
  await waitFor(() => expect(screen.getByTestId("language-row-uiLocale")).toBeTruthy());
};

test("a parent reading the app in Spanish is told, in Spanish, that literacy lessons are taught in English", async () => {
  await mount("es", payload("es"));
  const note = screen.getByTestId("literacy-language-note");
  expect(within(note).getByText("Lecciones de lectoescritura")).toBeTruthy();
  expect(
    within(note).getByText(
      "Las lecciones de lectura, escritura y habla se imparten en inglés. Esto no cambia con los idiomas que elijas aquí. Los menús, los botones y los mensajes siguen tu configuración de idioma.",
    ),
  ).toBeTruthy();
});

test("an English interface with Spanish lesson content still gets the statement, in English", async () => {
  await mount("en", payload("en", "es"));
  expect(
    within(screen.getByTestId("literacy-language-note")).getByText(
      "Reading, writing and speech lessons are taught in English. This does not change with the languages you choose here. Menus, buttons and messages follow your language settings.",
    ),
  ).toBeTruthy();
});

test("in Hindi the statement names English in Hindi", async () => {
  await mount("hi", payload("hi"));
  expect(
    within(screen.getByTestId("literacy-language-note")).getByText(/पढ़ने, लिखने और बोलने के पाठ अंग्रेज़ी में पढ़ाए जाते हैं।/),
  ).toBeTruthy();
});

test("a parent whose languages are all English is told nothing", async () => {
  await mount("en", payload("en"));
  expect(screen.queryByTestId("literacy-language-note")).toBeNull();
});
