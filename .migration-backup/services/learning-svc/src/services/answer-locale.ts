/**
 * K-T3: the locale a lesson's answer keys are written in, and the language the
 * learner answers in — read from the fields the lesson already carries, never
 * from the client.
 *
 *   answerLocale  ← lesson.languages.instructionLanguage
 *                 ← quality_gate_result.languageContext.instructionLanguage
 *   inputLocale   ← lesson.languages.responseLanguage
 *                 ← quality_gate_result.languageContext.responseLanguage
 *
 * The same two places family-svc reads the response language for speech
 * capture (speech-capture-policy.ts). Today both are always "en" (content is
 * served in English), so every grader keeps its English path. When K-T0
 * serves a certified locale it sets these fields and the graders read typed
 * numbers in that locale with no further change here.
 */
import { normalizeToSupported } from "@aivo/i18n-contract";
import type { NumeralLocaleContext } from "@aivo/i18n-contract/numerals";

function readString(record: unknown, ...path: string[]): string | null {
  let cur: unknown = record;
  for (const key of path) {
    if (!cur || typeof cur !== "object") return null;
    cur = (cur as Record<string, unknown>)[key];
  }
  return typeof cur === "string" && cur.trim() ? cur : null;
}

/** Supported base locales only; anything else reads as absent (English path). */
export function answerNumeralLocale(lesson: unknown, qualityGateResult: unknown): NumeralLocaleContext {
  const answerLocale = normalizeToSupported(
    readString(lesson, "languages", "instructionLanguage") ??
      readString(qualityGateResult, "languageContext", "instructionLanguage"),
  );
  const inputLocale = normalizeToSupported(
    readString(lesson, "languages", "responseLanguage") ??
      readString(qualityGateResult, "languageContext", "responseLanguage"),
  );
  return {
    ...(answerLocale ? { answerLocale } : {}),
    ...(inputLocale ? { inputLocale } : {}),
  };
}
