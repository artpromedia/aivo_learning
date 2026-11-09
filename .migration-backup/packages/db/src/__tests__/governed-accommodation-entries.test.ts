/**
 * Governed accommodation entries — tolerant reads (D-D). Pure, no DB.
 *
 * learner_adaptive_profiles is append-only versioned: pre-D-D recommendation
 * applies stored `{ token }` entries and those rows are never rewritten. The
 * readers take an entry's name from `accommodation`, else `token`; writers
 * normalize forward onto the canonical AccommodationEntry shape; required
 * and IEP / school-sourced entries are the never-remove contract.
 */
import { describe, expect, it } from "vitest";
import {
  LEGACY_ACCOMMODATION_ENTRY_CONFIDENCE,
  accommodationKey,
  accommodationNameOf,
  canonicalAccommodationEntry,
  isProtectedAccommodationEntry,
  requiredAccommodationSourcesOf,
} from "../governed-profile.js";

describe("governed accommodation entries", () => {
  it("names an entry by `accommodation`, else the legacy `token`", () => {
    expect(accommodationNameOf({ source: "parent", accommodation: "read_aloud", required: false, confidence: 1 })).toBe("read_aloud");
    expect(accommodationNameOf({ token: "large_print", required: false })).toBe("large_print");
    expect(accommodationNameOf({ required: true })).toBeNull();
    expect(accommodationNameOf({ accommodation: "  " })).toBeNull();
    expect(accommodationNameOf(null)).toBeNull();
  });

  it("matches names across case, spacing and _/- (adult labels vs snake_case tokens)", () => {
    expect(accommodationKey("Read Aloud")).toBe(accommodationKey("read_aloud"));
    expect(accommodationKey(" extra-time ")).toBe(accommodationKey("Extra time"));
    expect(accommodationKey("read_aloud")).not.toBe(accommodationKey("read_aloud_all"));
  });

  it("a legacy required `{ token }` row still governs as a required accommodation", () => {
    expect(
      requiredAccommodationSourcesOf({
        accommodations: [
          { token: "extra_time", required: true },
          { source: "iep", accommodation: "calculator", required: true, confidence: 1 },
          { token: "large_print", source: "parent_approved_recommendation", required: false },
        ],
      }),
    ).toEqual([
      { accommodation: "calculator", authority: "iep" },
      { accommodation: "extra_time", authority: "system" },
    ]);
  });

  it("protects required entries and IEP / teacher / therapist entries, never the removable sources", () => {
    expect(isProtectedAccommodationEntry({ source: "parent", accommodation: "x", required: true })).toBe(true);
    for (const source of ["iep", "teacher", "therapist"]) {
      expect(isProtectedAccommodationEntry({ source, accommodation: "x", required: false }), source).toBe(true);
    }
    for (const source of ["parent", "baseline", "system", "parent_approved_recommendation"]) {
      expect(isProtectedAccommodationEntry({ source, accommodation: "x", required: false }), source).toBe(false);
    }
    expect(isProtectedAccommodationEntry({ token: "large_print", source: "parent_approved_recommendation", required: false })).toBe(false);
  });

  it("normalizes a legacy row forward onto the canonical shape and leaves a canonical one as is", () => {
    const canonical = { source: "teacher", accommodation: "Quiet space", required: false, confidence: 0.5 };
    expect(canonicalAccommodationEntry(canonical)).toBe(canonical);
    expect(
      canonicalAccommodationEntry({ token: "large_print", source: "parent_approved_recommendation", required: false, recommendationId: "r-0" }),
    ).toEqual({
      source: "parent_approved_recommendation",
      accommodation: "large_print",
      required: false,
      confidence: LEGACY_ACCOMMODATION_ENTRY_CONFIDENCE,
      recommendationId: "r-0",
    });
    expect(canonicalAccommodationEntry({ token: "extra_time", required: true })).toEqual({
      source: "system",
      accommodation: "extra_time",
      required: true,
      confidence: LEGACY_ACCOMMODATION_ENTRY_CONFIDENCE,
    });
    expect(canonicalAccommodationEntry({ required: false })).toBeNull();
  });
});
