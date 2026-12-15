import { describe, it, expect } from "vitest";
import {
  ACCESSIBILITY_DEFAULTS,
  parseAccessibilityPatch,
  resolveAccessibilityProfile,
  readingPrefCssVars,
} from "./accessibility-profile";

describe("parseAccessibilityPatch — contract-validated partial", () => {
  it("accepts a valid partial patch and drops nothing valid", () => {
    const patch = parseAccessibilityPatch({ largeText: true, dyslexiaFriendlyFont: true });
    expect(patch).toEqual({ largeText: true, dyslexiaFriendlyFont: true });
  });

  it("rejects unknown keys (strict schema) → null", () => {
    expect(parseAccessibilityPatch({ notARealPref: true })).toBeNull();
  });

  it("rejects wrong-typed values → null", () => {
    expect(parseAccessibilityPatch({ largeText: "yes" })).toBeNull();
  });

  it("enforces the contract's AAC scan-delay bounds", () => {
    // Below MIN_AAC_SCAN_DELAY_MS (300) is invalid per the shared contract.
    expect(parseAccessibilityPatch({ aacScanDelayMs: 10 })).toBeNull();
    expect(parseAccessibilityPatch({ aacScanDelayMs: 1200 })).toEqual({ aacScanDelayMs: 1200 });
  });

  it("treats a non-object payload as invalid", () => {
    expect(parseAccessibilityPatch(null)).toBeNull();
    expect(parseAccessibilityPatch("nope")).toBeNull();
  });
});

describe("resolveAccessibilityProfile", () => {
  it("merges a valid patch onto the shared defaults", () => {
    const p = resolveAccessibilityProfile({ largeText: true });
    expect(p).toEqual({ ...ACCESSIBILITY_DEFAULTS, largeText: true });
  });

  it("falls back to pure defaults for an invalid payload", () => {
    expect(resolveAccessibilityProfile({ bogus: 1 })).toEqual(ACCESSIBILITY_DEFAULTS);
  });

  it("Finding 60: preserves aacInputMethod when stored prefs also carry access-support keys like lowStimulation", () => {
    const p = resolveAccessibilityProfile({
      aacInputMethod: "switch_1",
      aacScanDelayMs: 900,
      lowStimulation: true,
      photosensitive: true,
      cviPresentation: true,
      extraHints: true,
      checkWhenUnresponsive: true,
    });
    expect(p.aacInputMethod).toBe("switch_1");
    expect(p.aacScanDelayMs).toBe(900);
  });
});

describe("readingPrefCssVars — canonical --learner-* mapping", () => {
  it("emits nothing when no reading prefs are on", () => {
    expect(readingPrefCssVars({ largeText: false, dyslexiaFriendlyFont: false })).toEqual({});
  });

  it("scales type + loosens spacing for large text", () => {
    const vars = readingPrefCssVars({ largeText: true, dyslexiaFriendlyFont: false });
    expect(vars["--learner-font-scale"]).toBe("1.25");
    expect(vars["--learner-letter-spacing"]).toBe("0.03em");
    expect(vars["--learner-line-height"]).toBe("1.7");
  });

  it("resolves the dyslexia sentinel to a real web font stack (not the sentinel)", () => {
    const vars = readingPrefCssVars({ largeText: false, dyslexiaFriendlyFont: true });
    expect(vars["--learner-font-family"]).toBeDefined();
    expect(vars["--learner-font-family"]).not.toBe("dyslexia");
    expect(vars["--learner-font-family"]).toContain("Atkinson Hyperlegible");
  });
});
