/**
 * The setup catalog is complete and shared.
 *
 * The locks:
 *  1. EVERY boolean preference the contract carries has a row. A field with
 *     no row is a preference the learner cannot see or change.
 *  2. The floor chips come from the SHARED SUPPORT_FLOOR constant, in its
 *     order, and never from a hand-written second list.
 *  3. Analytics keys are bounded identifiers the learner-analytics plane
 *     accepts, so a pref_changed event can never be dropped for its shape.
 */
import { describe, it, expect } from "vitest";
import { ACCESSIBILITY_FIELDS } from "@aivo/accessibility-contract";
import { SUPPORT_FLOOR } from "@/components/home/contract";
import { ALLOWED_EVENT_PROPS } from "@/lib/learner-analytics";
import { FLOOR_CHIP, FLOOR_IDS, ORDERED_PREF_FIELDS, analyticsKeyFor, missingPrefRows } from "./catalog";
import { SESSION_CHOICE_FIELDS } from "./sessionPrefs";

describe("preference rows", () => {
  it("covers every boolean field in the shared contract, exactly once", () => {
    expect(missingPrefRows()).toEqual([]);
    expect(new Set(ORDERED_PREF_FIELDS).size).toBe(ORDERED_PREF_FIELDS.length);
    const booleans = ACCESSIBILITY_FIELDS.filter(
      (f) => f !== "aacInputMethod" && f !== "aacScanDelayMs",
    );
    expect(ORDERED_PREF_FIELDS.length).toBe(booleans.length);
  });

  it("includes the two fields this slice added to the contract", () => {
    expect(ORDERED_PREF_FIELDS).toContain("quietCelebration");
    expect(ORDERED_PREF_FIELDS).toContain("extraWaitTime");
  });
});

describe("support floor chips", () => {
  it("are the shared floor, in the shared order", () => {
    expect(FLOOR_IDS).toEqual(SUPPORT_FLOOR);
    expect(Object.keys(FLOOR_CHIP).sort()).toEqual([...SUPPORT_FLOOR].sort());
  });
});

describe("analytics keys", () => {
  it("are identifiers the learner-analytics contract accepts", () => {
    const isKey = ALLOWED_EVENT_PROPS.key;
    for (const field of [...ACCESSIBILITY_FIELDS, ...SESSION_CHOICE_FIELDS]) {
      expect(isKey(analyticsKeyFor(field)), field).toBe(true);
    }
  });

  it("are snake_case renderings of the contract field names", () => {
    expect(analyticsKeyFor("largeText")).toBe("large_text");
    expect(analyticsKeyFor("aacScanDelayMs")).toBe("aac_scan_delay_ms");
  });
});
