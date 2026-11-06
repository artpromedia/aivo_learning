/**
 * Onboarding date of birth and grade, on the web BFF side.
 *
 * Every rule here is @aivo/grade-placement's (the same pure package
 * identity-svc runs), so the BFF and the canonical store can never disagree
 * about what a date of birth means: this module only adapts request bodies
 * to the package and the package's answers to typed HTTP errors and DTO
 * fields. Contract: docs/onboarding/dob-grade-wire-contract.md.
 *
 * Privacy: a date of birth goes IN here and only derived facts come out
 * (age in years, the age band, the under-13 consent rule). Nothing in this
 * module logs, and no error message carries the date back.
 */
import { createHash } from "node:crypto";
import {
  ageBandForAge,
  ageYearsOn,
  classifyGradeInput,
  isUnder13,
  parseCalendarDate,
  toStoredGradeLevel,
  todayUtc,
  type AgeBand,
  type GradeResolutionError,
  type GradeSource,
  type LocationInput,
} from "@aivo/grade-placement";
import { failTyped } from "@/server/core/http";
import { EDUCATION_SCHOOLING_MODES } from "@/lib/assessment/constructs";

export const GRADE_SOURCES: readonly GradeSource[] = [
  "suggested_auto",
  "suggested_confirmed",
  "parent_selected",
  "parent_override",
  "legacy_band",
  "legacy_default",
];

export function isGradeSource(value: unknown): value is GradeSource {
  return typeof value === "string" && (GRADE_SOURCES as readonly string[]).includes(value);
}

const AGE_BANDS: readonly AgeBand[] = ["prek2", "g35", "g68", "g912"];

export function isAgeBand(value: unknown): value is AgeBand {
  return typeof value === "string" && (AGE_BANDS as readonly string[]).includes(value);
}

/** Body fields the parent learner routes read for the place the child lives. */
export interface LocationBody {
  zipCode?: unknown;
  zip?: unknown;
  country?: unknown;
  location?: unknown;
}

const nonEmpty = (v: unknown): string | undefined => {
  if (typeof v !== "string") return v === undefined || v === null ? undefined : String(v);
  const t = v.trim();
  return t ? t : undefined;
};

const LEGACY_ZIP = /^\d{5}(?:-\d{4})?$/;
const LEGACY_COUNTRY = /^[A-Za-z]{2}$/;

export type LocationFromBody =
  | { ok: true; location: LocationInput | null }
  | { ok: false; error: Extract<GradeResolutionError, { code: "INVALID_LOCATION" }> };

/**
 * The location the grade rule uses, read exactly as identity-svc reads it
 * (placementLocation in services/identity-svc/src/lib/learner-grade.ts):
 *
 *   - an explicit `location: { zip } | { country }` is strict: a wrong shape
 *     is INVALID_LOCATION/location_shape, and a malformed ZIP or country is
 *     INVALID_LOCATION/zip_format or country_format (from the package);
 *   - without one, the add-learner form's `zipCode` (also `zip`) and
 *     `country` are used only when they are a US ZIP or a two-letter code,
 *     and otherwise ignored, so older clients are never newly refused for a
 *     field that only fed the curriculum lookup before.
 *
 * A ZIP always wins over a country, matching the package's resolveLocation.
 */
export function locationFromBody(body: LocationBody | null | undefined): LocationFromBody {
  const raw = body?.location;
  if (raw !== undefined && raw !== null) {
    const loc = raw as Record<string, unknown>;
    const shapeOk =
      typeof raw === "object" &&
      !Array.isArray(raw) &&
      (loc.zip === undefined || loc.zip === null || typeof loc.zip === "string") &&
      (loc.country === undefined || loc.country === null || typeof loc.country === "string");
    if (!shapeOk) return { ok: false, error: { code: "INVALID_LOCATION", detail: "location_shape" } };
    const zip = nonEmpty(loc.zip);
    if (zip !== undefined) return { ok: true, location: { zip } };
    const country = nonEmpty(loc.country);
    return { ok: true, location: country !== undefined ? { country } : null };
  }
  const zip = nonEmpty(body?.zipCode) ?? nonEmpty(body?.zip);
  if (zip !== undefined && LEGACY_ZIP.test(zip)) return { ok: true, location: { zip } };
  const country = nonEmpty(body?.country);
  if (country !== undefined && LEGACY_COUNTRY.test(country)) return { ok: true, location: { country } };
  return { ok: true, location: null };
}

const DOB_DETAIL_MESSAGE: Record<string, string> = {
  format: "Enter the date of birth as YYYY-MM-DD.",
  not_a_date: "That date does not exist. Check the day and month.",
  in_future: "The date of birth cannot be in the future.",
  too_young: "AIVO starts at age 2. Check the date of birth.",
  too_old: "AIVO is for learners up to age 22. Check the date of birth.",
};

/** Plain-language server message for each rule error (clients show their own copy by code). */
export function gradeErrorMessage(error: GradeResolutionError): string {
  switch (error.code) {
    case "INVALID_DATE_OF_BIRTH":
      return DOB_DETAIL_MESSAGE[error.detail] ?? "Check the date of birth.";
    case "GRADE_OR_DOB_REQUIRED":
      return "Give the child's date of birth or their grade.";
    case "INVALID_GRADE":
      return "Choose a grade from PreK, K or 1–12.";
    case "GRADE_RANGE_NOT_ACCEPTED":
      return "A grade range is not accepted. Send the child's date of birth or an exact grade.";
    case "INVALID_LOCATION":
      return "Enter a 5-digit US ZIP code, or the two-letter country code outside the US.";
  }
}

/** 400 typed, non-retryable: the request itself is wrong; nothing was written. */
export function gradeErrorResponse(error: GradeResolutionError) {
  return failTyped(error.code, gradeErrorMessage(error), 400, {
    retryable: false,
    ...("detail" in error && error.detail ? { detail: error.detail } : {}),
  });
}

export type SchoolingModeInput = { ok: true; value: string | null; stored: string | null } | { ok: false };

/**
 * The closed vocabulary the education-context section and identity-svc use.
 * `value` is what is forwarded; `stored` is what the web keeps, which, as in
 * identity-svc, is null for `unknown` (an answer that says nothing yet).
 */
export function parseSchoolingMode(raw: unknown): SchoolingModeInput {
  if (raw === undefined || raw === null || raw === "") return { ok: true, value: null, stored: null };
  if (typeof raw === "string" && (EDUCATION_SCHOOLING_MODES as readonly string[]).includes(raw)) {
    return { ok: true, value: raw, stored: raw === "unknown" ? null : raw };
  }
  return { ok: false };
}

export function invalidSchoolingModeResponse() {
  return failTyped("INVALID_SCHOOLING_MODE", `Choose a schooling mode: ${EDUCATION_SCHOOLING_MODES.join(", ")}.`, 400, { retryable: false });
}

/**
 * The `gradeLevel` forwarded to identity-svc: the grade AS THE PARENT GAVE
 * IT, normalized. An exact grade travels as its stored spelling; a legacy
 * band travels as its band code; with only a date of birth nothing is sent.
 * identity-svc runs the same resolveGradeForCreate, so forwarding the
 * already-chosen grade for a date-only create would turn `suggested_auto`
 * into `suggested_confirmed` there (a confirmation the parent never gave),
 * and forwarding a band's lowest grade would drop `legacy_band`.
 */
export function forwardedGradeLevel(raw: unknown): string | undefined {
  const input = classifyGradeInput(raw);
  if (input.kind === "exact") return toStoredGradeLevel(input.grade);
  if (input.kind === "legacy_band") return input.band;
  return undefined;
}

/** Completed years of age today from a stored `YYYY-MM-DD` date; null when absent or unreadable. */
export function ageFromDateOfBirth(dateOfBirth: string | null | undefined, today: string = todayUtc()): number | null {
  if (!dateOfBirth) return null;
  const dob = parseCalendarDate(dateOfBirth);
  const on = parseCalendarDate(today);
  if (!dob.ok || !on.ok) return null;
  return ageYearsOn(dob.date, on.date);
}

export interface AgeFacts {
  /** Legacy `age`: the real age when a date is on file, else the grade-derived estimate. */
  age: number;
  ageYears: number | null;
  ageBand: AgeBand | null;
  /** COPPA: under 13 on the date of birth; no date on file counts as under 13. */
  requiresParentConsent: boolean;
  needsDateOfBirth: boolean;
}

/**
 * Everything derived from the date of birth. Falls back to the grade only for
 * the legacy `age` number, and only when no date is on file; the age band is
 * never guessed from a grade here (callers that need a band without a date
 * keep their own grade-band rule).
 */
export function ageFacts(dateOfBirth: string | null | undefined, gradeAgeFallback: number, today?: string): AgeFacts {
  const ageYears = ageFromDateOfBirth(dateOfBirth, today);
  return {
    age: ageYears ?? gradeAgeFallback,
    ageYears,
    ageBand: ageYears === null ? null : ageBandForAge(ageYears),
    requiresParentConsent: ageYears === null ? true : isUnder13(dateOfBirth as string, today),
    needsDateOfBirth: ageYears === null,
  };
}

/**
 * Stable sha256 of a learner-create request body (keys sorted recursively),
 * so the LOCAL store can tell a same-key replay from a different save under
 * the same Idempotency-Key without storing the body — the date of birth
 * never lands in the operations table
 * (docs/onboarding/part-b-frontend-requests.md item 4).
 */
export function hashLearnerCreateBody(body: unknown): string {
  const stable = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(stable)
      : v && typeof v === "object"
        ? Object.fromEntries(
            Object.entries(v as Record<string, unknown>)
              .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
              .map(([k, val]) => [k, stable(val)]),
          )
        : v;
  return createHash("sha256").update(JSON.stringify(stable(body ?? null))).digest("hex");
}
