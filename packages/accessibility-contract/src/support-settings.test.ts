import { describe, expect, it } from "vitest";
import {
  ACCESSIBILITY_FIELDS,
  ACCESS_SUPPORT_BOOLEAN_FIELDS,
  ACCESS_SUPPORT_DEFAULTS,
  ACCESS_SUPPORT_FIELDS,
  ACCESS_SUPPORT_PROTECTIVE_FIELDS,
  COMMON_SIGN_LANGUAGES,
  DEFAULT_DWELL_MS,
  DEFAULT_READ_ALOUD_RATE,
  DEFAULT_TTS_SPEED,
  MAX_DWELL_MS,
  MAX_READ_ALOUD_RATE,
  MAX_TTS_SPEED,
  MIN_DWELL_MS,
  MIN_READ_ALOUD_RATE,
  MIN_TTS_SPEED,
  accessSupportClearViolations,
  clampDwellMs,
  clampReadAloudRate,
  isSignLanguageCode,
  lowStimulationApplies,
  mergeAccessSupportSettings,
} from "./index";
import {
  AccessSupportPatchSchema,
  AccessSupportSettingsSchema,
  applyAccessSupportPatch,
} from "./schema";

describe("access support settings: shape", () => {
  it("declares the eight fields the clients need this round", () => {
    expect([...ACCESS_SUPPORT_FIELDS]).toEqual([
      "lowStimulation",
      "photosensitive",
      "cviPresentation",
      "screenReader",
      "confirmBeforeSubmit",
      "dwellMs",
      "readAloudRate",
      "signLanguage",
    ]);
  });

  it("defaults cover every declared field exactly, with everything off", () => {
    expect(Object.keys(ACCESS_SUPPORT_DEFAULTS).sort()).toEqual([...ACCESS_SUPPORT_FIELDS].sort());
    for (const field of ACCESS_SUPPORT_BOOLEAN_FIELDS) expect(ACCESS_SUPPORT_DEFAULTS[field], field).toBe(false);
    expect(ACCESS_SUPPORT_DEFAULTS.dwellMs).toBe(DEFAULT_DWELL_MS);
    expect(ACCESS_SUPPORT_DEFAULTS.readAloudRate).toBe(DEFAULT_READ_ALOUD_RATE);
    expect(ACCESS_SUPPORT_DEFAULTS.signLanguage).toBeNull();
  });

  it("the boolean field list is exactly the boolean defaults", () => {
    const booleans = ACCESS_SUPPORT_FIELDS.filter((f) => typeof ACCESS_SUPPORT_DEFAULTS[f] === "boolean");
    expect([...ACCESS_SUPPORT_BOOLEAN_FIELDS]).toEqual(booleans);
  });

  it("adds no field to AccessibilityProfile, so no new learner toggle appears", () => {
    for (const field of ACCESS_SUPPORT_FIELDS) {
      expect(ACCESSIBILITY_FIELDS as readonly string[], field).not.toContain(field);
    }
  });

  it("read-aloud rate bounds equal the TTS speed bounds", () => {
    expect(MIN_READ_ALOUD_RATE).toBe(MIN_TTS_SPEED);
    expect(MAX_READ_ALOUD_RATE).toBe(MAX_TTS_SPEED);
    expect(DEFAULT_READ_ALOUD_RATE).toBe(DEFAULT_TTS_SPEED);
  });
});

describe("access support settings: clamps and codes", () => {
  it("clamps dwell time to bounds and tolerates NaN", () => {
    expect(clampDwellMs(10)).toBe(MIN_DWELL_MS);
    expect(clampDwellMs(99_999)).toBe(MAX_DWELL_MS);
    expect(clampDwellMs(1200.4)).toBe(1200);
    expect(clampDwellMs(Number.NaN)).toBe(DEFAULT_DWELL_MS);
  });

  it("clamps read-aloud rate to bounds and tolerates NaN", () => {
    expect(clampReadAloudRate(0.1)).toBe(MIN_READ_ALOUD_RATE);
    expect(clampReadAloudRate(9)).toBe(MAX_READ_ALOUD_RATE);
    expect(clampReadAloudRate(0.8)).toBe(0.8);
    expect(clampReadAloudRate(Number.POSITIVE_INFINITY)).toBe(DEFAULT_READ_ALOUD_RATE);
  });

  it("accepts language codes and refuses free text", () => {
    for (const { code } of COMMON_SIGN_LANGUAGES) expect(isSignLanguageCode(code), code).toBe(true);
    expect(isSignLanguageCode("sgn-US")).toBe(true);
    expect(isSignLanguageCode("American Sign Language")).toBe(false);
    expect(isSignLanguageCode("")).toBe(false);
    expect(isSignLanguageCode(null)).toBe(false);
    expect(isSignLanguageCode(42)).toBe(false);
  });

  it("lists each common sign language once", () => {
    const codes = COMMON_SIGN_LANGUAGES.map((l) => l.code);
    expect(new Set(codes).size).toBe(codes.length);
  });
});

describe("access support settings: merge", () => {
  it("resolves defaults, then persistent, then session", () => {
    const merged = mergeAccessSupportSettings({
      floor: {},
      persistent: { confirmBeforeSubmit: true, dwellMs: 1200 },
      session: { lowStimulation: true, dwellMs: 1500 },
    });
    expect(merged).toEqual({
      ...ACCESS_SUPPORT_DEFAULTS,
      confirmBeforeSubmit: true,
      lowStimulation: true,
      dwellMs: 1500,
    });
  });

  it("a session choice can always ADD a support", () => {
    for (const field of ACCESS_SUPPORT_BOOLEAN_FIELDS) {
      const merged = mergeAccessSupportSettings({ floor: {}, persistent: {}, session: { [field]: true } });
      expect(merged[field], field).toBe(true);
    }
  });

  it("no layer order can remove a floor support", () => {
    for (const field of ACCESS_SUPPORT_BOOLEAN_FIELDS) {
      const merged = mergeAccessSupportSettings({
        floor: { [field]: true },
        persistent: { [field]: false },
        session: { [field]: false },
      });
      expect(merged[field], field).toBe(true);
    }
  });

  it("a session choice cannot turn off a protective setting that is stored on", () => {
    for (const field of ACCESS_SUPPORT_PROTECTIVE_FIELDS) {
      const merged = mergeAccessSupportSettings({
        floor: {},
        persistent: { [field]: true },
        session: { [field]: false },
      });
      expect(merged[field], field).toBe(true);
    }
  });

  it("a session choice can turn off a non-protective setting with no floor", () => {
    const merged = mergeAccessSupportSettings({
      floor: {},
      persistent: { lowStimulation: true, confirmBeforeSubmit: true },
      session: { lowStimulation: false, confirmBeforeSubmit: false },
    });
    expect(merged.lowStimulation).toBe(false);
    expect(merged.confirmBeforeSubmit).toBe(false);
  });

  it("clamps numbers and drops a malformed sign-language code", () => {
    const merged = mergeAccessSupportSettings({
      floor: {},
      persistent: { dwellMs: 5, readAloudRate: 40, signLanguage: "not a code" },
      session: {},
    });
    expect(merged.dwellMs).toBe(MIN_DWELL_MS);
    expect(merged.readAloudRate).toBe(MAX_READ_ALOUD_RATE);
    expect(merged.signLanguage).toBeNull();
  });

  it("never throws on junk layers", () => {
    const junk = { dwellMs: "fast", lowStimulation: "yes", signLanguage: 7 } as never;
    const merged = mergeAccessSupportSettings({ floor: {}, persistent: junk, session: junk });
    expect(merged.dwellMs).toBe(DEFAULT_DWELL_MS);
    expect(merged.lowStimulation).toBe(false);
    expect(merged.signLanguage).toBeNull();
  });
});

describe("access support settings: what needs an adult", () => {
  it("turning off a protective setting that is on needs an adult", () => {
    expect(accessSupportClearViolations({ photosensitive: true }, { photosensitive: false })).toEqual(["photosensitive"]);
    expect(accessSupportClearViolations({ cviPresentation: true }, { cviPresentation: false })).toEqual(["cviPresentation"]);
  });

  it("turning off a floor support needs an adult", () => {
    expect(accessSupportClearViolations({}, { lowStimulation: false }, { lowStimulation: true })).toEqual(["lowStimulation"]);
  });

  it("adding support, or leaving a setting alone, never needs an adult", () => {
    expect(accessSupportClearViolations({ photosensitive: true }, { photosensitive: true })).toEqual([]);
    expect(accessSupportClearViolations({ photosensitive: true }, { lowStimulation: true, dwellMs: 2000 })).toEqual([]);
    expect(accessSupportClearViolations({}, { photosensitive: false })).toEqual([]);
    expect(accessSupportClearViolations({ lowStimulation: true }, { lowStimulation: false })).toEqual([]);
  });

  it("reports violations in field order, once each", () => {
    expect(
      accessSupportClearViolations(
        { cviPresentation: true, photosensitive: true },
        { cviPresentation: false, photosensitive: false, lowStimulation: false },
        { lowStimulation: true },
      ),
    ).toEqual(["lowStimulation", "photosensitive", "cviPresentation"]);
  });
});

describe("access support settings: low stimulation", () => {
  it("applies for the setting, for photosensitivity and for CVI presentation", () => {
    expect(lowStimulationApplies(ACCESS_SUPPORT_DEFAULTS)).toBe(false);
    expect(lowStimulationApplies({ ...ACCESS_SUPPORT_DEFAULTS, lowStimulation: true })).toBe(true);
    expect(lowStimulationApplies({ ...ACCESS_SUPPORT_DEFAULTS, photosensitive: true })).toBe(true);
    expect(lowStimulationApplies({ ...ACCESS_SUPPORT_DEFAULTS, cviPresentation: true })).toBe(true);
  });
});

describe("access support settings: schema", () => {
  it("accepts the defaults and a full valid object", () => {
    expect(AccessSupportSettingsSchema.safeParse(ACCESS_SUPPORT_DEFAULTS).success).toBe(true);
    expect(
      AccessSupportSettingsSchema.safeParse({
        lowStimulation: true,
        photosensitive: true,
        cviPresentation: false,
        screenReader: true,
        confirmBeforeSubmit: true,
        dwellMs: 1200,
        readAloudRate: 0.8,
        signLanguage: "ase",
      }).success,
    ).toBe(true);
  });

  it("refuses unknown keys, out-of-range numbers and free-text sign languages", () => {
    expect(AccessSupportSettingsSchema.safeParse({ ...ACCESS_SUPPORT_DEFAULTS, diagnosis: "x" }).success).toBe(false);
    expect(AccessSupportSettingsSchema.safeParse({ ...ACCESS_SUPPORT_DEFAULTS, dwellMs: 10 }).success).toBe(false);
    expect(AccessSupportSettingsSchema.safeParse({ ...ACCESS_SUPPORT_DEFAULTS, readAloudRate: 3 }).success).toBe(false);
    expect(AccessSupportSettingsSchema.safeParse({ ...ACCESS_SUPPORT_DEFAULTS, signLanguage: "sign language" }).success).toBe(false);
  });

  it("the patch schema takes any subset and still refuses unknown keys", () => {
    expect(AccessSupportPatchSchema.safeParse({}).success).toBe(true);
    expect(AccessSupportPatchSchema.safeParse({ lowStimulation: true }).success).toBe(true);
    expect(AccessSupportPatchSchema.safeParse({ signLanguage: null }).success).toBe(true);
    expect(AccessSupportPatchSchema.safeParse({ reducedMotion: true }).success).toBe(false);
  });

  it("applies a patch over stored settings and defaults", () => {
    expect(applyAccessSupportPatch(undefined, { lowStimulation: true })).toEqual({
      ...ACCESS_SUPPORT_DEFAULTS,
      lowStimulation: true,
    });
    const stored = { ...ACCESS_SUPPORT_DEFAULTS, dwellMs: 1500 };
    expect(applyAccessSupportPatch(stored, { signLanguage: "bfi" })).toEqual({ ...stored, signLanguage: "bfi" });
  });
});
