// @vitest-environment jsdom
/**
 * E2E-13: Settings > Language & region (/parent/settings, SettingsView)
 * says which language literacy lessons use, to anyone whose languages are
 * not all English.
 *
 * The real panel, the real preferences hook and the real next-intl runtime
 * render the real catalogs. Only the network client is replaced.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { publicLocaleOptions } from "@aivo/i18n-contract";
import enMessages from "../../../messages/en.json";
import esMessages from "../../../messages/es.json";
import arMessages from "../../../messages/ar.json";

const getLanguagePreferences = vi.fn();
vi.mock("@/lib/api/locale", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/locale")>();
  return {
    ...actual,
    getLanguagePreferences: () => getLanguagePreferences(),
    getPublicLocaleOptions: async () => ({ options: [] }),
    setLanguagePreference: vi.fn(),
  };
});

import { LanguagePreferencesPanel } from "./LanguagePreferencesPanel";

type Messages = Record<string, unknown>;
/** The app's own merge (src/i18n/request.ts): the locale over English. */
function overEnglish(base: Messages, over: Messages): Messages {
  const out: Messages = { ...base };
  for (const [k, v] of Object.entries(over)) {
    const b = out[k];
    if (v && typeof v === "object" && !Array.isArray(v) && b && typeof b === "object" && !Array.isArray(b)) {
      out[k] = overEnglish(b as Messages, v as Messages);
    } else if (v !== undefined && v !== null && v !== "") out[k] = v;
  }
  return out;
}

function payload(ui: string, content: string | null = null) {
  return {
    stored: true,
    preferences: { uiLocale: ui, notificationLocale: null, preferredContentLocale: content, source: "self", explicit: true, updatedAt: "2026-11-29T00:00:00Z" },
    effective: {
      uiLocale: ui,
      notificationLocale: ui,
      preferredContentLocale: content ?? ui,
      direction: ui === "ar" ? "rtl" : "ltr",
      sources: { ui: "userPreference", notification: "userPreference", content: "userPreference" },
      fallbackApplied: false,
    },
    organizationPolicy: null,
    options: publicLocaleOptions(ui as never),
    capabilities: { canManageFamilyLanguage: false },
  };
}

async function show(locale: string, messages: Messages, prefs: ReturnType<typeof payload>) {
  getLanguagePreferences.mockResolvedValue(prefs);
  render(
    <NextIntlClientProvider locale={locale} messages={overEnglish(enMessages as Messages, messages) as AbstractIntlMessages} timeZone="UTC">
      <LanguagePreferencesPanel />
    </NextIntlClientProvider>,
  );
  await screen.findByLabelText(/./, { selector: "select#locale-uiLocale" });
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Language & region: the language of literacy lessons", () => {
  it("a parent reading AIVO in Spanish is told, in Spanish, that literacy lessons are taught in English", async () => {
    await show("es", esMessages as Messages, payload("es"));
    const note = screen.getByTestId("literacy-language-note");
    expect(within(note).getByRole("heading", { name: "Lecciones de lectoescritura" })).toBeTruthy();
    expect(note.textContent).toContain("Las lecciones de lectura, escritura y habla se imparten en inglés.");
    expect(note.textContent).toContain("Esto no cambia con los idiomas que elijas aquí.");
    expect(note.textContent).not.toMatch(/[{}]|language\.literacy/);
  });

  it("an English interface with Spanish content still gets the statement, in English", async () => {
    await show("en", {}, payload("en", "es"));
    expect(screen.getByTestId("literacy-language-note").textContent).toContain(
      "Reading, writing and speech lessons are taught in English. This does not change with the languages you choose here.",
    );
  });

  it("in Arabic the statement names English in Arabic", async () => {
    await show("ar", arMessages as Messages, payload("ar"));
    expect(screen.getByTestId("literacy-language-note").textContent).toContain(
      "تُقدَّم دروس القراءة والكتابة والتحدث باللغة الإنجليزية.",
    );
  });

  it("a parent whose languages are all English is told nothing", async () => {
    await show("en", {}, payload("en"));
    expect(screen.queryByTestId("literacy-language-note")).toBeNull();
  });
});
