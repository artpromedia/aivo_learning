/**
 * E2E-13: which language literacy lessons use, said plainly to a parent or
 * learner who reads AIVO in another language.
 *
 * Literacy is option A (`@aivo/content-variants` LITERACY_POLICY): reading,
 * writing and speech lessons keep English learning text, and the interface
 * follows the person's own language settings. Everything below is derived
 * from that constant and the canonical tutor-to-subject map, so the statement
 * cannot drift from the policy. Decision D6 (more literacy languages) is open;
 * nothing here adds a language.
 *
 * Pure and dependency-light: the web components and the mobile screens both
 * use it, with the messages under `language.literacy` in the shared catalogs.
 */
import { LITERACY_POLICY } from "@aivo/content-variants/literacy";
import { TUTOR_SUBJECTS, canonicalizeSubject } from "@aivo/aivo-intelligence-contracts";

const LITERACY_SUBJECTS: readonly string[] = LITERACY_POLICY.subjects;

/** The language literacy lessons are taught in (a base language tag). */
export const LITERACY_LANGUAGE: string = LITERACY_POLICY.targetLanguage;

/**
 * Message keys under `language.literacy`, named after the policy. A policy
 * change that the catalogs do not cover fails the catalog test instead of
 * showing a statement that no longer holds.
 */
export const LITERACY_MESSAGE_KEYS = {
  title: "title",
  statement: `statement.${[...LITERACY_SUBJECTS].sort().join("_")}`,
  languageName: `languageName.${LITERACY_LANGUAGE}`,
  settingsDetail: "settingsDetail",
  lessonDetail: "lessonDetail",
} as const;

/** "es-MX" -> "es". Null for an empty or missing tag. */
export function baseLanguage(locale: string | null | undefined): string | null {
  const base = (locale ?? "").trim().split(/[-_]/)[0]?.toLowerCase();
  return base ? base : null;
}

/** True when a person using `locale` reads AIVO in a language other than the literacy language. */
export function readsAnotherLanguage(locale: string | null | undefined): boolean {
  const base = baseLanguage(locale);
  return base !== null && base !== LITERACY_LANGUAGE;
}

/** True for a subject the policy teaches as literacy (any known spelling: "ela", "reading", "writing"). */
export function isLiteracySubject(subject: string | null | undefined): boolean {
  const canonical = canonicalizeSubject(subject);
  return canonical !== null && LITERACY_SUBJECTS.includes(canonical);
}

/** True for a tutor that teaches a literacy subject (Sage: reading and writing; Echo: speech). */
export function isLiteracyTutor(tutorSlug: string | null | undefined): boolean {
  const subjects = (TUTOR_SUBJECTS as Readonly<Record<string, readonly string[]>>)[tutorSlug ?? ""];
  return !!subjects && subjects.some((subject) => LITERACY_SUBJECTS.includes(subject));
}

/**
 * Whether the settings screen states the literacy language: when any of the
 * person's effective languages (interface, notifications, content) is not
 * the literacy language. A person who uses only English is told nothing.
 */
export function showsLiteracyLanguageInSettings(locales: ReadonlyArray<string | null | undefined>): boolean {
  return locales.some(readsAnotherLanguage);
}

/**
 * Whether a lesson states the literacy language: a literacy lesson, for a
 * learner who reads AIVO in another language. A canonical `subject` wins
 * over the tutor; a subject the vocabulary does not know (a display label)
 * defers to the tutor.
 */
export function showsLiteracyLanguageInLesson(input: {
  tutorSlug?: string | null;
  subject?: string | null;
  locale: string | null | undefined;
}): boolean {
  const literacy =
    canonicalizeSubject(input.subject) !== null ? isLiteracySubject(input.subject) : isLiteracyTutor(input.tutorSlug);
  return literacy && readsAnotherLanguage(input.locale);
}
