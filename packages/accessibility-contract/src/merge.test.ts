/**
 * Required-support floor + three-layer merge (D4).
 *
 * This file is the home of the "required support overwritten by learner
 * preference" mutation test: if the floor ever stops beating the other two
 * layers, or floorViolations ever stops naming an offending key, these tests
 * fail. A learner may add support instantly; a required support can only be
 * removed by an adult.
 */
import { describe, expect, it } from "vitest";
import {
  ACCESSIBILITY_DEFAULTS,
  ACCESSIBILITY_FIELDS,
  floorViolations,
  mergeLearnerPreferences,
  type AccessibilityProfile,
  type RequiredSupportFloor,
} from "./index";

const NO_FLOOR: RequiredSupportFloor = {};

describe("mergeLearnerPreferences: layer order", () => {
  it("returns the defaults when no layer sets anything", () => {
    expect(
      mergeLearnerPreferences({ floor: NO_FLOOR, persistent: {}, session: {} }),
    ).toEqual(ACCESSIBILITY_DEFAULTS);
  });

  it("always produces a complete profile, every declared field present", () => {
    const merged = mergeLearnerPreferences({
      floor: { readAloud: true },
      persistent: { largeText: true },
      session: { highContrast: true },
    });
    expect(Object.keys(merged).sort()).toEqual([...ACCESSIBILITY_FIELDS].sort());
  });

  it("lets persistent beat defaults", () => {
    const merged = mergeLearnerPreferences({
      floor: NO_FLOOR,
      persistent: { largeText: true, aacScanDelayMs: 2500 },
      session: {},
    });
    expect(merged.largeText).toBe(true);
    expect(merged.aacScanDelayMs).toBe(2500);
    expect(merged.highContrast).toBe(false);
  });

  it("lets session beat persistent, in both directions", () => {
    const merged = mergeLearnerPreferences({
      floor: NO_FLOOR,
      persistent: { largeText: true, reducedMotion: false, aacInputMethod: "switch_1" },
      session: { largeText: false, reducedMotion: true, aacInputMethod: "eye_gaze" },
    });
    expect(merged.largeText).toBe(false);
    expect(merged.reducedMotion).toBe(true);
    expect(merged.aacInputMethod).toBe("eye_gaze");
  });

  it("does not mutate the layers it was handed", () => {
    const persistent: Partial<AccessibilityProfile> = { largeText: true };
    const session: Partial<AccessibilityProfile> = { readAloud: false };
    const floor: RequiredSupportFloor = { readAloud: true };

    mergeLearnerPreferences({ floor, persistent, session });

    expect(persistent).toEqual({ largeText: true });
    expect(session).toEqual({ readAloud: false });
    expect(floor).toEqual({ readAloud: true });
  });
});

describe("mergeLearnerPreferences: the floor wins", () => {
  it("forces a required support back on when the session turned it off", () => {
    const merged = mergeLearnerPreferences({
      floor: { readAloud: true },
      persistent: { readAloud: true },
      session: { readAloud: false },
    });
    expect(merged.readAloud).toBe(true);
  });

  it("forces a required support back on when the stored profile has it off", () => {
    const merged = mergeLearnerPreferences({
      floor: { visualSupports: true },
      persistent: { visualSupports: false },
      session: {},
    });
    expect(merged.visualSupports).toBe(true);
  });

  it("beats BOTH layers at once, for every required field", () => {
    const required: RequiredSupportFloor = {
      readAloud: true,
      visualSupports: true,
      breakReminders: true,
      reducedMotion: true,
      highContrast: true,
      extraWaitTime: true,
      quietCelebration: true,
    };
    const off: Partial<AccessibilityProfile> = {
      readAloud: false,
      visualSupports: false,
      breakReminders: false,
      reducedMotion: false,
      highContrast: false,
      extraWaitTime: false,
      quietCelebration: false,
    };

    const merged = mergeLearnerPreferences({ floor: required, persistent: off, session: off });

    for (const field of Object.keys(required) as (keyof AccessibilityProfile)[]) {
      expect(merged[field], field).toBe(true);
    }
  });

  it("leaves fields the floor does not require entirely to the learner", () => {
    const merged = mergeLearnerPreferences({
      floor: { readAloud: true },
      persistent: { largeText: true, captionsAlwaysOn: true },
      session: { captionsAlwaysOn: false },
    });
    expect(merged.readAloud).toBe(true);
    expect(merged.largeText).toBe(true);
    expect(merged.captionsAlwaysOn).toBe(false);
  });

  it("never forces a non-boolean field: a floor pins presence, not a method or timing", () => {
    const merged = mergeLearnerPreferences({
      // Nonsense floor entries the type technically allows. They must be ignored
      // rather than overwrite the learner's AAC method or scan timing.
      floor: { aacInputMethod: true, aacScanDelayMs: true, aacEnabled: true },
      persistent: { aacInputMethod: "switch_2", aacScanDelayMs: 900, aacEnabled: false },
      session: {},
    });
    expect(merged.aacInputMethod).toBe("switch_2");
    expect(merged.aacScanDelayMs).toBe(900);
    expect(merged.aacEnabled).toBe(true);
  });
});

describe("mergeLearnerPreferences: adding support always works", () => {
  it("accepts a session-only addition with no floor and no stored profile", () => {
    const merged = mergeLearnerPreferences({
      floor: NO_FLOOR,
      persistent: {},
      session: { readAloud: true, extraHints: true, extraWaitTime: true },
    });
    expect(merged.readAloud).toBe(true);
    expect(merged.extraHints).toBe(true);
    expect(merged.extraWaitTime).toBe(true);
  });

  it("turns every boolean support on from either layer", () => {
    const allOn = Object.fromEntries(
      ACCESSIBILITY_FIELDS.filter(
        (field) => typeof ACCESSIBILITY_DEFAULTS[field] === "boolean",
      ).map((field) => [field, true]),
    ) as Partial<AccessibilityProfile>;

    const fromSession = mergeLearnerPreferences({
      floor: NO_FLOOR,
      persistent: {},
      session: allOn,
    });
    const fromPersistent = mergeLearnerPreferences({
      floor: NO_FLOOR,
      persistent: allOn,
      session: {},
    });

    for (const [field, value] of Object.entries(allOn)) {
      expect(fromSession[field as keyof AccessibilityProfile], field).toBe(value);
      expect(fromPersistent[field as keyof AccessibilityProfile], field).toBe(value);
    }
  });

  it("keeps an addition that the floor also requires", () => {
    const merged = mergeLearnerPreferences({
      floor: { breakReminders: true },
      persistent: {},
      session: { breakReminders: true, quietCelebration: true },
    });
    expect(merged.breakReminders).toBe(true);
    expect(merged.quietCelebration).toBe(true);
  });
});

describe("floorViolations", () => {
  const floor: RequiredSupportFloor = {
    readAloud: true,
    visualSupports: true,
    breakReminders: true,
  };

  it("names exactly the required keys a patch tries to turn off", () => {
    expect(floorViolations({ readAloud: false, breakReminders: false }, floor)).toEqual([
      "readAloud",
      "breakReminders",
    ]);
  });

  it("reports nothing for a patch that only adds support", () => {
    expect(
      floorViolations({ largeText: true, readAloud: true, extraWaitTime: true }, floor),
    ).toEqual([]);
  });

  it("ignores fields the floor does not require, even when switched off", () => {
    expect(floorViolations({ largeText: false, quietCelebration: false }, floor)).toEqual([]);
  });

  it("ignores an absent key: not sending a field is not turning it off", () => {
    expect(floorViolations({}, floor)).toEqual([]);
  });

  it("reports nothing when there is no floor at all", () => {
    const everythingOff = Object.fromEntries(
      ACCESSIBILITY_FIELDS.filter(
        (field) => typeof ACCESSIBILITY_DEFAULTS[field] === "boolean",
      ).map((field) => [field, false]),
    ) as Partial<AccessibilityProfile>;
    expect(floorViolations(everythingOff, NO_FLOOR)).toEqual([]);
  });

  it("returns keys in the canonical field order, without duplicates", () => {
    const wideFloor: RequiredSupportFloor = {
      breakReminders: true,
      readAloud: true,
      reducedMotion: true,
    };
    const violations = floorViolations(
      { breakReminders: false, readAloud: false, reducedMotion: false },
      wideFloor,
    );
    const canonical = ACCESSIBILITY_FIELDS.filter((field) => violations.includes(field));
    expect(violations).toEqual([...canonical]);
    expect(new Set(violations).size).toBe(violations.length);
  });

  it("does not treat a non-boolean value as a switch-off", () => {
    expect(
      floorViolations({ aacInputMethod: "touch", aacScanDelayMs: 300 }, {
        aacInputMethod: true,
        aacScanDelayMs: true,
      }),
    ).toEqual([]);
  });

  it("is the refusal signal the merge deliberately does not raise", () => {
    const patch: Partial<AccessibilityProfile> = { readAloud: false };
    // The server rejects with adult_approval_required using these keys...
    expect(floorViolations(patch, floor)).toEqual(["readAloud"]);
    // ...and if the patch were applied anyway, the merge still refuses to
    // let the required support disappear.
    expect(
      mergeLearnerPreferences({ floor, persistent: patch, session: patch }).readAloud,
    ).toBe(true);
  });
});
