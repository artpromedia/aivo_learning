/**
 * One subject vocabulary for every web and mobile surface: the canonical
 * `SUBJECT_IDS` from @aivo/aivo-intelligence-contracts. Incoming slugs (legacy
 * snake_case, the web `Subject` union, curriculum free text) are normalized
 * before display and labels come from the `subjectNames` catalog, so a raw
 * slug never reaches the screen.
 */
import { SUBJECT_IDS, canonicalizeSubject, type SubjectId } from "@aivo/aivo-intelligence-contracts";

export { SUBJECT_IDS };
export type { SubjectId };

/** `subjectNames.*` catalog leaf for each canonical subject. */
export const SUBJECT_NAME_KEYS: Readonly<Record<SubjectId, string>> = {
  math: "math",
  reading: "reading",
  writing: "writing",
  science: "science",
  "social-studies": "socialStudies",
  coding: "coding",
  speech: "speech",
  social: "social",
  geography: "geography",
  music: "music",
  "physical-education": "physicalEducation",
  "world-languages": "worldLanguages",
  engineering: "engineering",
  "executive-function": "executiveFunction",
  life: "life",
  art: "art",
};

/** Combined ELA placement keeps its "Reading & Writing" label on purpose. */
export const COMBINED_ELA_NAME_KEY = "readingWriting";

/** Web `Subject` union spellings (contracts/types.ts) the contracts alias map doesn't cover. */
const WEB_SUBJECT_ALIASES: Readonly<Record<string, SubjectId>> = {
  history: "social-studies",
  languages: "world-languages",
  stem: "engineering",
  creative: "art",
  lifeskills: "life",
};

export function normalizeSubjectId(raw: string | null | undefined): SubjectId | null {
  if (raw == null) return null;
  const canonical = canonicalizeSubject(raw);
  if (canonical) return canonical;
  return WEB_SUBJECT_ALIASES[raw.trim().toLowerCase()] ?? null;
}

/** `subjectNames.*` leaf for any subject spelling; null when unrecognized. */
export function subjectNameKey(raw: string | null | undefined): string | null {
  if (raw != null && raw.trim().toLowerCase() === "ela") return COMBINED_ELA_NAME_KEY;
  const id = normalizeSubjectId(raw);
  return id ? SUBJECT_NAME_KEYS[id] : null;
}

export function humanizeSubjectKey(subjectKey: string): string {
  const words = subjectKey
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
    .toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : subjectKey;
}

/** Display name for any subject spelling. `t` is `useTranslations("subjectNames")`. */
export function subjectDisplayName(raw: string, t: (key: string) => string): string {
  const key = subjectNameKey(raw);
  return key ? t(key) : humanizeSubjectKey(raw);
}
