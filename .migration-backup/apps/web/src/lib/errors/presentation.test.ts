/**
 * The error display boundary (audit UI-STR-04).
 *
 * The property under test is narrow and total: **`error.message` never reaches
 * the UI**, and every code the module can recognise has reviewed copy in every
 * supported locale. The resilience half matters just as much — an unrecognised
 * failure must still say something specific to what the reader was doing, so
 * the caller's own fallback is used rather than a generic "Error" or a blank.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  ERROR_MESSAGE_KEYS,
  errorMessageKey,
  errorText,
  invalidFields,
  isDenied,
  isRetryable,
  isSignedOut,
  supportRef,
} from "./presentation";

const LOCALES = ["en", "es", "fr", "de", "pt", "zh", "ja", "ko", "ar", "hi"] as const;
const MSG_DIR = join(__dirname, "..", "..", "..", "messages");
const catalogs = Object.fromEntries(
  LOCALES.map((l) => [l, JSON.parse(readFileSync(join(MSG_DIR, `${l}.json`), "utf8"))]),
) as Record<(typeof LOCALES)[number], Record<string, any>>;

/** The translator a component would pass in. */
const t = (locale: (typeof LOCALES)[number]) => (key: string) => {
  const value = catalogs[locale].errors?.[key];
  if (typeof value !== "string") throw new Error(`missing errors.${key} in ${locale}`);
  return value;
};

describe("error presentation", () => {
  it("has reviewed copy for every key it can ask for, in every locale", () => {
    for (const locale of LOCALES) {
      for (const key of ERROR_MESSAGE_KEYS) {
        const value = catalogs[locale].errors?.[key];
        expect(typeof value, `${locale} missing errors.${key}`).toBe("string");
        expect((value as string).trim().length).toBeGreaterThan(0);
      }
    }
  });

  it("never returns the service's message, for any code", () => {
    const leak = "identity-svc: pg: duplicate key value violates unique constraint";
    for (const code of [
      "SVC_400", "SVC_401", "SVC_403", "SVC_404", "SVC_409", "SVC_422", "SVC_429",
      "SVC_500", "SVC_502", "SVC_503", "SVC_504", "NETWORK", "SERVICE_UNREACHABLE",
      "FAMILY_SERVICE_UNAVAILABLE", "IDENTITY_SERVICE_UNCONFIGURED", "SVC_PARSE",
      "STEP_UP_REQUIRED", "SUBSCRIPTION_REQUIRED", "version_hash_mismatch",
      "already_decided", "IEP_CAPABILITY_REQUIRED",
      // …and codes the module has never seen.
      "TOTALLY_NEW_CODE", "", "  ",
    ]) {
      const out = errorText({ code, message: leak, ref: "AIVO-X" }, t("en"), "Couldn’t save.");
      expect(out, code).not.toContain(leak);
      expect(out, code).not.toContain("pg:");
      expect(out.trim().length, code).toBeGreaterThan(0);
    }
  });

  it("uses the CALLER's fallback for an unrecognised code, not a generic error", () => {
    const fallback = "Couldn’t save your learner’s name.";
    expect(errorText({ code: "NEW_THING", message: "boom" }, t("en"), fallback)).toBe(fallback);
    expect(errorText(null, t("en"), fallback)).toBe(fallback);
    expect(errorText(undefined, t("en"), fallback)).toBe(fallback);
    // An envelope with no code at all still gets the screen's own words.
    expect(errorText({ message: "boom" }, t("en"), fallback)).toBe(fallback);
  });

  it("matches service-unavailability codes by SHAPE, so a new service is covered", () => {
    for (const code of [
      "FAMILY_SERVICE_UNAVAILABLE",
      "SOME_BRAND_NEW_SERVICE_UNAVAILABLE",
      "ANOTHER_BACKEND_UNAVAILABLE",
      "WHATEVER_SERVICE_UNCONFIGURED",
    ]) {
      expect(errorMessageKey({ code }), code).toBe("unavailable");
    }
    // An unmapped 4xx/5xx still resolves rather than falling through.
    expect(errorMessageKey({ code: "SVC_418" })).toBe("invalid");
    expect(errorMessageKey({ code: "SVC_507" })).toBe("serverError");
  });

  it("resolves in the reader's language, not English", () => {
    const fallback = "fallback";
    const english = errorText({ code: "SVC_403" }, t("en"), fallback);
    for (const locale of ["es", "fr", "de", "pt", "zh", "ja", "ko", "ar", "hi"] as const) {
      expect(errorText({ code: "SVC_403" }, t(locale), fallback), locale).not.toBe(english);
    }
  });

  it("keeps a real support reference and never invents one", () => {
    expect(supportRef({ code: "SVC_503", ref: "AIVO-IDENTITY-503" })).toBe("AIVO-IDENTITY-503");
    expect(supportRef({ code: "SVC_503" })).toBeNull();
    expect(supportRef({ code: "SVC_503", ref: "   " })).toBeNull();
    expect(supportRef(null)).toBeNull();
  });

  it("offers a retry only where a retry could succeed", () => {
    for (const code of ["NETWORK", "SVC_503", "SVC_504", "SVC_500", "SVC_429", "SERVICE_UNREACHABLE"]) {
      expect(isRetryable({ code }), code).toBe(true);
    }
    // Retrying cannot change a permission, a 404, or a version conflict — the
    // UI must not promise that it might.
    for (const code of ["SVC_403", "SVC_404", "SVC_401", "VERSION_CONFLICT", "already_decided"]) {
      expect(isRetryable({ code }), code).toBe(false);
    }
  });

  it("classifies sign-out and denial so screens can route, not guess", () => {
    expect(isSignedOut({ code: "SVC_401" })).toBe(true);
    expect(isSignedOut({ code: "SVC_403" })).toBe(false);
    expect(isDenied({ code: "SVC_403" })).toBe(true);
    expect(isDenied({ code: "FORBIDDEN" })).toBe(true);
    expect(isDenied({ code: "SVC_404" })).toBe(false);
  });

  it("passes allowlisted field NAMES only — never server prose", () => {
    const error = {
      code: "SVC_422",
      message: "validation failed",
      details: {
        fields: {
          name: "must not be empty",
          ssn: "invalid format",
          internalDbColumn: "constraint violation",
        },
      },
    };
    const fields = invalidFields(error, ["name", "gradeLevel"]);
    expect(fields).toEqual(["name"]);
    // Nothing the service wrote crosses the boundary.
    expect(JSON.stringify(fields)).not.toContain("must not be empty");
    expect(fields).not.toContain("ssn");
    expect(fields).not.toContain("internalDbColumn");
  });

  it("survives a malformed or absent details payload", () => {
    expect(invalidFields({ code: "SVC_422" }, ["name"])).toEqual([]);
    expect(invalidFields({ code: "SVC_422", details: {} }, ["name"])).toEqual([]);
    expect(invalidFields({ code: "SVC_422", details: { fields: "oops" } }, ["name"])).toEqual([]);
    expect(invalidFields({ code: "SVC_422", details: { errors: ["name", "x"] } }, ["name"])).toEqual(["name"]);
    expect(invalidFields(null, ["name"])).toEqual([]);
  });

  it("error copy is translated, not English duplicated across locales", () => {
    for (const key of ERROR_MESSAGE_KEYS) {
      const english = catalogs.en.errors[key] as string;
      for (const locale of ["zh", "ja", "ko", "ar", "hi"] as const) {
        expect(catalogs[locale].errors[key], `${locale} errors.${key}`).not.toBe(english);
      }
    }
  });
});
