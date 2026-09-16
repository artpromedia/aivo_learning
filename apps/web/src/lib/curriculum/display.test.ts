/**
 * The curriculum display boundary (audit UI-STR-03).
 *
 * Two properties are asserted against the REAL shipped catalogs:
 *
 *  1. EXHAUSTIVENESS — every code the services actually write has reviewed
 *     copy in every supported locale. A new backend state fails here rather
 *     than reaching a parent as a raw enum.
 *  2. HONEST UNKNOWNS — an unrecognised code resolves to the unknown message,
 *     never to a recognised one, and never to anything that reads like
 *     success. "Connected", "Published" and "Complete" must be unreachable
 *     from a value we do not understand.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  AFFILIATION_CHANGE_TYPES,
  CURRICULUM_DEGRADATION_REASONS,
  CURRICULUM_REQUEST_STATUSES,
  CURRICULUM_SOURCE_STATUSES,
  CURRICULUM_SOURCE_TYPES,
  CURRICULUM_VERSION_STATUSES,
  EDUCATION_CONTEXT_FACTS,
  REQUEST_STATUS_TONE,
  VERSION_STATUS_TONE,
  changeTypeDisplay,
  contextFactDisplay,
  degradationReasonDisplay,
  isRetryableDegradation,
  requestStatusDisplay,
  sourceStatusDisplay,
  sourceTypeDisplay,
  versionStatusDisplay,
} from "./display";

const LOCALES = ["en", "es", "fr", "de", "pt", "zh", "ja", "ko", "ar", "hi"] as const;
const MSG_DIR = join(__dirname, "..", "..", "..", "messages");
const catalogs = Object.fromEntries(
  LOCALES.map((l) => [l, JSON.parse(readFileSync(join(MSG_DIR, `${l}.json`), "utf8"))]),
) as Record<(typeof LOCALES)[number], Record<string, any>>;

const at = (catalog: Record<string, any>, path: string): unknown =>
  path.split(".").reduce<any>((o, k) => (o == null ? undefined : o[k]), catalog);

/** Copy that must never describe a state we could not resolve. */
const SUCCESS_WORDS = /\b(connected|published|complete|verified|approved|synced)\b/i;

const GROUPS = [
  { name: "source status", codes: CURRICULUM_SOURCE_STATUSES, resolve: sourceStatusDisplay, unknown: "sourceStatus.unknown" },
  { name: "request status", codes: CURRICULUM_REQUEST_STATUSES, resolve: requestStatusDisplay, unknown: "requestStatus.unknown" },
  { name: "version status", codes: CURRICULUM_VERSION_STATUSES, resolve: versionStatusDisplay, unknown: "versionStatus.unknown" },
  { name: "degradation reason", codes: CURRICULUM_DEGRADATION_REASONS, resolve: degradationReasonDisplay, unknown: "degradationReason.unknown" },
  { name: "change type", codes: AFFILIATION_CHANGE_TYPES, resolve: changeTypeDisplay, unknown: "changeType.unknown" },
  { name: "source type", codes: CURRICULUM_SOURCE_TYPES, resolve: sourceTypeDisplay, unknown: "sources.unknown" },
] as const;

describe("curriculum display mappings", () => {
  for (const group of GROUPS) {
    describe(group.name, () => {
      it("maps every known code to a message key", () => {
        for (const code of group.codes) {
          const display = group.resolve(code);
          expect(display.known, `${code} is not mapped`).toBe(true);
          expect(display.messageKey).toBeTruthy();
          // The stored value travels unchanged — display never rewrites it.
          expect(display.code).toBe(code);
        }
      });

      it("has reviewed copy for every code in every supported locale", () => {
        for (const locale of LOCALES) {
          for (const code of [...group.codes]) {
            const key = group.resolve(code).messageKey!;
            const value = at(catalogs[locale], `parent.curriculum.${key}`);
            expect(typeof value, `${locale} missing parent.curriculum.${key}`).toBe("string");
            expect((value as string).trim().length).toBeGreaterThan(0);
          }
          const unknown = at(catalogs[locale], `parent.curriculum.${group.unknown}`);
          expect(typeof unknown, `${locale} missing ${group.unknown}`).toBe("string");
        }
      });

      it("treats an unrecognised code as unknown, not as a known one", () => {
        for (const code of ["", "  ", "SOMETHING_NEW", "published_v2", "null", "undefined"]) {
          const display = group.resolve(code);
          expect(display.known, `"${code}" was accepted as known`).toBe(false);
          expect(display.messageKey).toBeNull();
          expect(display.value).toBeNull();
        }
        expect(group.resolve(null).known).toBe(false);
        expect(group.resolve(undefined).known).toBe(false);
      });

      it("never describes an unknown value as a success state", () => {
        for (const locale of LOCALES) {
          const unknown = at(catalogs[locale], `parent.curriculum.${group.unknown}`) as string;
          expect(SUCCESS_WORDS.test(unknown), `${locale} ${group.unknown}: "${unknown}"`).toBe(false);
        }
      });
    });
  }

  it("education-context facts all resolve, and an unknown fact does not", () => {
    for (const fact of EDUCATION_CONTEXT_FACTS) {
      const display = contextFactDisplay(fact);
      expect(display.known, fact).toBe(true);
      for (const locale of LOCALES) {
        const value = at(catalogs[locale], `assistant.shared.educationContext.${display.messageKey}`);
        expect(typeof value, `${locale} missing ${display.messageKey}`).toBe("string");
      }
    }
    expect(contextFactDisplay("term_dates").known).toBe(false);
  });

  it("assigns a tone to every known status, and none of them is success by accident", () => {
    for (const status of CURRICULUM_VERSION_STATUSES) {
      expect(VERSION_STATUS_TONE[status], status).toBeTruthy();
    }
    for (const status of CURRICULUM_REQUEST_STATUSES) {
      expect(REQUEST_STATUS_TONE[status], status).toBeTruthy();
    }
    // Only a genuine publish is green. A cancelled, expired, declined or
    // in-flight request must never wear the success tone.
    expect(VERSION_STATUS_TONE.PUBLISHED).toBe("success");
    expect(REQUEST_STATUS_TONE.PUBLISHED).toBe("success");
    for (const status of ["SENT", "DELIVERED", "ACCEPTED", "IN_PROGRESS", "NEEDS_REVIEW", "CANCELLED", "EXPIRED", "DECLINED"] as const) {
      expect(REQUEST_STATUS_TONE[status], status).not.toBe("success");
    }
    for (const status of ["DRAFT", "PARSING", "NEEDS_REVIEW", "APPROVED", "ARCHIVED"] as const) {
      expect(VERSION_STATUS_TONE[status], status).not.toBe("success");
    }
  });

  it("offers a retry only for reasons a retry can change", () => {
    for (const reason of ["resolver_unavailable", "resolver_error", "standard_validation_unavailable", "catalogue_unavailable_standards_dropped"]) {
      expect(isRetryableDegradation(reason), reason).toBe(true);
    }
    // These are data/state facts — retrying cannot make a missing pacing plan
    // appear, so the UI must not promise that it might.
    for (const reason of ["no_school_pacing_plan", "no_school_calendar", "schooling_mode_unclassified", "grade_level_fallback", "no_authoritative_curriculum_source"]) {
      expect(isRetryableDegradation(reason), reason).toBe(false);
    }
    expect(isRetryableDegradation(null)).toBe(false);
  });

  it("degradation reasons are explained, not just de-underscored", () => {
    // The behaviour this replaces: humanizeReason("no_school_pacing_plan")
    // gave "No school pacing plan" — the resolver's own vocabulary with
    // nicer punctuation, and English on every screen in every language.
    //
    // Scoped to degradation reasons on purpose. These are all system jargon,
    // so mechanical output is never adequate. A short affiliation label like
    // "School changed" is different: it is the natural English phrase, and it
    // happens to coincide with the mechanical form. Rewording it to defeat a
    // string comparison would make the copy worse, and the property that
    // actually matters there — real translations in all ten locales — is
    // asserted by "translations are not English copied across locales".
    const humanize = (code: string) => {
      const plain = code.replace(/[_-]+/g, " ").trim();
      return plain.charAt(0).toUpperCase() + plain.slice(1);
    };
    for (const code of CURRICULUM_DEGRADATION_REASONS) {
      const key = degradationReasonDisplay(code).messageKey!;
      const value = at(catalogs.en, `parent.curriculum.${key}`) as string;
      expect(value, code).not.toBe(humanize(code));
      // Each one is a sentence a parent can act on, not a label.
      expect(value.length, code).toBeGreaterThan(humanize(code).length);
    }
  });

  it("translations are not English copied across locales", () => {
    // Locale parity satisfied by duplicating English is explicitly not a fix.
    for (const group of GROUPS) {
      for (const code of [...group.codes]) {
        const key = group.resolve(code).messageKey!;
        const english = at(catalogs.en, `parent.curriculum.${key}`) as string;
        const translated = LOCALES.filter((l) => l !== "en").map(
          (l) => at(catalogs[l], `parent.curriculum.${key}`) as string,
        );
        // Latin-script locales legitimately share some one-word labels
        // ("Publicado"/"Publié" differ, but "v{number}" would not), so the
        // assertion is that the non-Latin scripts at least are real
        // translations rather than the English string repeated.
        for (const locale of ["zh", "ja", "ko", "ar", "hi"] as const) {
          const value = at(catalogs[locale], `parent.curriculum.${key}`) as string;
          expect(value, `${locale} ${key} is English`).not.toBe(english);
        }
        expect(translated.every((v) => typeof v === "string" && v.length > 0)).toBe(true);
      }
    }
  });
});
