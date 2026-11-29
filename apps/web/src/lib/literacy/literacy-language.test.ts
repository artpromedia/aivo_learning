/**
 * E2E-13: the literacy-language statement follows the option A policy, and
 * every catalog the apps ship can say it.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LITERACY_POLICY } from "@aivo/content-variants/literacy";
import { SUPPORTED_LOCALES } from "@aivo/i18n-contract";
import {
  LITERACY_LANGUAGE,
  LITERACY_MESSAGE_KEYS,
  isLiteracySubject,
  isLiteracyTutor,
  readsAnotherLanguage,
  showsLiteracyLanguageInLesson,
  showsLiteracyLanguageInSettings,
} from "./literacy-language";

const catalog = (locale: string) =>
  JSON.parse(readFileSync(join(process.cwd(), "messages", `${locale}.json`), "utf8")) as Record<string, unknown>;
const at = (messages: Record<string, unknown>, path: string): unknown =>
  path.split(".").reduce<unknown>((cur, part) => (cur as Record<string, unknown> | undefined)?.[part], messages);

describe("literacy language: derived from the option A policy", () => {
  it("names the policy's language and subject set, and adds no language (D6 is open)", () => {
    expect(LITERACY_POLICY.option).toBe("A");
    expect(LITERACY_LANGUAGE).toBe(LITERACY_POLICY.targetLanguage);
    expect(LITERACY_LANGUAGE).toBe("en");
    expect(LITERACY_MESSAGE_KEYS.statement).toBe(`statement.${[...LITERACY_POLICY.subjects].sort().join("_")}`);
    expect(LITERACY_MESSAGE_KEYS.languageName).toBe(`languageName.${LITERACY_POLICY.targetLanguage}`);
  });

  it("knows the literacy subjects by any spelling, and the tutors that teach them", () => {
    for (const subject of ["reading", "writing", "speech", "ela", "English", "Reading & Writing"]) {
      expect(isLiteracySubject(subject), subject).toBe(true);
    }
    for (const subject of ["math", "world-languages", "science", "", null, "unknown"]) {
      expect(isLiteracySubject(subject), String(subject)).toBe(false);
    }
    expect(isLiteracyTutor("sage")).toBe(true);
    expect(isLiteracyTutor("echo")).toBe(true);
    for (const tutor of ["nova", "lingua", "homework", "", null]) expect(isLiteracyTutor(tutor), String(tutor)).toBe(false);
  });

  it("speaks only to people who read AIVO in another language", () => {
    expect(readsAnotherLanguage("es")).toBe(true);
    expect(readsAnotherLanguage("pt-BR")).toBe(true);
    expect(readsAnotherLanguage("en")).toBe(false);
    expect(readsAnotherLanguage("en-GB")).toBe(false);
    expect(readsAnotherLanguage(null)).toBe(false);
    expect(showsLiteracyLanguageInSettings(["en", "en", "en"])).toBe(false);
    expect(showsLiteracyLanguageInSettings(["en", "es", "en"])).toBe(true);
    expect(showsLiteracyLanguageInSettings([])).toBe(false);
  });

  it("a lesson says it only for a literacy lesson; a canonical subject wins over the tutor", () => {
    expect(showsLiteracyLanguageInLesson({ tutorSlug: "sage", locale: "es" })).toBe(true);
    expect(showsLiteracyLanguageInLesson({ tutorSlug: "sage", locale: "en" })).toBe(false);
    expect(showsLiteracyLanguageInLesson({ tutorSlug: "nova", locale: "es" })).toBe(false);
    expect(showsLiteracyLanguageInLesson({ tutorSlug: "nova", subject: "ela", locale: "ar" })).toBe(true);
    expect(showsLiteracyLanguageInLesson({ tutorSlug: "sage", subject: "math", locale: "ar" })).toBe(false);
    // A display label the vocabulary does not know defers to the tutor.
    expect(showsLiteracyLanguageInLesson({ tutorSlug: "sage", subject: "Lectura y escritura", locale: "es" })).toBe(true);
  });
});

describe("literacy language: every shipped catalog can say it", () => {
  it.each([...SUPPORTED_LOCALES])("%s has every language.literacy message the policy needs", (locale) => {
    const messages = catalog(locale);
    for (const key of Object.values(LITERACY_MESSAGE_KEYS)) {
      const value = at(messages, `language.literacy.${key}`);
      expect(typeof value === "string" && value.trim().length > 0, `${locale}: language.literacy.${key}`).toBe(true);
    }
    expect(at(messages, `language.literacy.${LITERACY_MESSAGE_KEYS.statement}`)).toContain("{language}");
    expect(at(messages, `language.literacy.${LITERACY_MESSAGE_KEYS.lessonDetail}`)).toContain("{yourLanguage}");
  });
});
