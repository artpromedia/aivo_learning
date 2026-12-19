/**
 * Design sweep P1, mobile half. The registry in apps/web/src/i18n/server-enum-keys.ts
 * lists the server value sets screens turn into message keys. Every set a mobile
 * screen renders must resolve in every locale's merged mobile catalog (the shared
 * web catalog with this app's overlay), and `resolveMessage` must never take its
 * defect path ("Unavailable" on a phone) for any registered value.
 *
 * It lives under __tests__/screens so the component jest config runs it: the
 * registry imports through the `@/` alias, which only jest resolves.
 */
import { SUPPORTED_LOCALES, type SupportedLocale } from "@aivo/i18n-contract";
import { lookupIn, mergeCatalogOverlay, resolveMessage } from "@mobile/i18n-resolve";
import { messageKeyFor, SERVER_ENUM_KEY_SETS } from "@/i18n/server-enum-keys";

/* eslint-disable @typescript-eslint/no-require-imports */
const web: Record<SupportedLocale, unknown> = {
  en: require("@messages/en.json"), es: require("@messages/es.json"), fr: require("@messages/fr.json"),
  de: require("@messages/de.json"), pt: require("@messages/pt.json"), zh: require("@messages/zh.json"),
  ja: require("@messages/ja.json"), ko: require("@messages/ko.json"), ar: require("@messages/ar.json"),
  hi: require("@messages/hi.json"),
};
const overlay: Record<SupportedLocale, Record<string, unknown>> = {
  en: require("../../messages/en.json"), es: require("../../messages/es.json"), fr: require("../../messages/fr.json"),
  de: require("../../messages/de.json"), pt: require("../../messages/pt.json"), zh: require("../../messages/zh.json"),
  ja: require("../../messages/ja.json"), ko: require("../../messages/ko.json"), ar: require("../../messages/ar.json"),
  hi: require("../../messages/hi.json"),
};
/* eslint-enable @typescript-eslint/no-require-imports */

const catalogs = Object.fromEntries(
  SUPPORTED_LOCALES.map((locale) => [locale, mergeCatalogOverlay(web[locale], overlay[locale])]),
) as Record<SupportedLocale, unknown>;

const mobileSets = SERVER_ENUM_KEY_SETS.filter((set) => set.platforms.includes("mobile"));

describe("server value sets resolve on mobile", () => {
  it("registers the sets mobile screens render", () => {
    expect(mobileSets.map((set) => set.prefix)).toEqual(expect.arrayContaining([
      "learningExperience.projects.photoStates",
      "learningExperience.voice.requestKeys",
      "learningExperience.voice.cardFields",
      "learningExperience.coLearning.option",
      "learningExperience.supportRequests.audiences",
    ]));
  });

  for (const locale of SUPPORTED_LOCALES) {
    it(`${locale}: every registered value has its own message and never reaches the defect path`, () => {
      const missing: string[] = [];
      for (const set of mobileSets) {
        for (const value of set.values) {
          const key = messageKeyFor(set, value);
          const own = lookupIn(catalogs[locale], key);
          if (typeof own !== "string" || own.trim() === "") missing.push(key);
          // Tests run with the defect path set to throw, so a gap fails here.
          expect(() => resolveMessage(catalogs, locale, key)).not.toThrow();
        }
      }
      expect(missing).toEqual([]);
    });
  }
});

describe("mobile overlay parity", () => {
  const leaves = (value: unknown, prefix = ""): string[] =>
    typeof value === "string"
      ? [prefix]
      : Object.entries((value ?? {}) as Record<string, unknown>).flatMap(([key, child]) => leaves(child, prefix ? `${prefix}.${key}` : key));

  for (const locale of SUPPORTED_LOCALES.filter((code) => code !== "en")) {
    it(`${locale}: carries every evidenceForm key the English overlay has`, () => {
      const english = leaves(overlay.en.evidenceForm, "evidenceForm");
      const own = new Set(leaves(overlay[locale].evidenceForm, "evidenceForm"));
      expect(english.filter((key) => !own.has(key))).toEqual([]);
    });
  }
});
