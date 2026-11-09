import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NATIVE_TOKENS, WEB_VARS } from "./generated/tokens";

/**
 * Learner-redesign handoff §8 token additions.
 *
 * §8 names packages/brand/tokens/semantic/color.json as the target file, but
 * apps/web imports @aivo/design-tokens/tokens.css (apps/web/src/app/layout.tsx)
 * and never @aivo/brand/tokens.css, and the brand pipeline emits
 * --aivo-semantic-color-* names rather than the bare names §8 specifies. The
 * variables that actually render therefore live here, and the same values are
 * mirrored as semantic aliases in the brand package. This file is the guard on
 * that reconciliation:
 *
 *   1. the exact variable names §8 asks for are emitted, with the exact values
 *   2. every fg-on-bg pair meets WCAG AA for normal text (chips render 11-13px)
 *   3. the native mirror resolves to the identical literals, so apps/mobile and
 *      apps/web cannot drift on a state colour
 *   4. the brand semantic aliases still carry the same hexes (case-insensitive:
 *      brand token files are lowercase, design-tokens are uppercase)
 */

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const css = fs.readFileSync(path.join(root, "src/generated/tokens.css"), "utf8");

const brandSemanticColor = JSON.parse(
  fs.readFileSync(path.resolve(root, "..", "brand", "tokens", "semantic", "color.json"), "utf8"),
).semantic.color as Record<string, string | Record<string, string>>;

const brandSensoryCalm = JSON.parse(
  fs.readFileSync(path.resolve(root, "..", "brand", "tokens", "modes", "sensory.json"), "utf8"),
).modes.sensory.calm as Record<string, string | number>;

/**
 * WCAG 2.1 relative luminance. The sRGB channels MUST be linearized first:
 * src/session-tokens.test.ts declares the same `f` and then never applies it,
 * which is why its ratios do not match packages/brand/src/contrast-guard.ts.
 * That is a pre-existing bug in that file (its pairs still pass, because the
 * unlinearized number is the pessimistic one for light-on-light chips); this
 * file computes the real ratio so the numbers quoted in tokens.json are the
 * numbers an auditor would measure.
 */
function luminance(hex: string): number {
  const c = hex.replace("#", "");
  const f = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const [r, g, b] = [0, 2, 4].map((i) => f(Number.parseInt(c.slice(i, i + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [la, lb] = [luminance(a), luminance(b)];
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** The §8 list, verbatim. Adding a value here without adding it to tokens.json fails. */
const HANDOFF_VARS: Record<string, string> = {
  "--learner-floor-bg": "#ECFDF5",
  "--learner-floor-border": "#A7F3D0",
  "--learner-floor-fg": "#065F46",
  "--focus-scope-bg": "#F0FDFA",
  "--focus-scope-border": "#99F6E4",
  "--focus-scope-fg": "#0F766E",
  "--state-degraded-bg": "#FFFBEB",
  "--state-degraded-fg": "#92400E",
  "--state-recovery-bg": "#FEF2F2",
  "--state-recovery-fg": "#991B1B",
  "--lowstim-page": "#EFF0F2",
};

/** Chip pairs: text colour on its own tint. */
const CHIP_PAIRS = [
  ["learner floor", "--learner-floor-fg", "--learner-floor-bg"],
  ["focus scope", "--focus-scope-fg", "--focus-scope-bg"],
  ["state degraded", "--state-degraded-fg", "--state-degraded-bg"],
  ["state recovery", "--state-recovery-fg", "--state-recovery-bg"],
] as const;

/** CSS var name to the native colour key that must resolve to the same literal. */
const NATIVE_MIRROR: Record<string, string> = {
  "--learner-floor-bg": "learnerFloorBg",
  "--learner-floor-border": "learnerFloorBorder",
  "--learner-floor-fg": "learnerFloorFg",
  "--focus-scope-bg": "focusScopeBg",
  "--focus-scope-border": "focusScopeBorder",
  "--focus-scope-fg": "focusScopeFg",
  "--state-degraded-bg": "stateDegradedBg",
  "--state-degraded-fg": "stateDegradedFg",
  "--state-recovery-bg": "stateRecoveryBg",
  "--state-recovery-fg": "stateRecoveryFg",
  "--lowstim-page": "lowstimPage",
};

/** CSS var name to its packages/brand semantic alias path. */
const BRAND_ALIAS: Record<string, readonly [string, string?]> = {
  "--learner-floor-bg": ["learnerFloor", "bg"],
  "--learner-floor-border": ["learnerFloor", "border"],
  "--learner-floor-fg": ["learnerFloor", "fg"],
  "--focus-scope-bg": ["focusScope", "bg"],
  "--focus-scope-border": ["focusScope", "border"],
  "--focus-scope-fg": ["focusScope", "fg"],
  "--state-degraded-bg": ["stateDegraded", "bg"],
  "--state-degraded-fg": ["stateDegraded", "fg"],
  "--state-recovery-bg": ["stateRecovery", "bg"],
  "--state-recovery-fg": ["stateRecovery", "fg"],
  "--lowstim-page": ["lowstimPage"],
};

describe("learner-experience tokens (handoff §8)", () => {
  it("emits every §8 variable under the exact name the handoff specifies", () => {
    for (const [name, value] of Object.entries(HANDOFF_VARS)) {
      expect(css, `${name} missing from the generated :root block`).toContain(`  ${name}: ${value};`);
      expect(WEB_VARS[name], name).toBe(value);
    }
  });

  it("every chip pair meets WCAG AA for normal text (>= 4.5:1)", () => {
    for (const [label, fg, bg] of CHIP_PAIRS) {
      expect(contrast(HANDOFF_VARS[fg], HANDOFF_VARS[bg]), `${label} fg-on-bg`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps the focus-scope chip visually distinct from the support-floor chip", () => {
    // A scope claim ("this tab only") must not read as a success/floor chip.
    // Same-hue tints at chip size are the failure mode this guards.
    expect(HANDOFF_VARS["--focus-scope-bg"]).not.toBe(HANDOFF_VARS["--learner-floor-bg"]);
    expect(HANDOFF_VARS["--focus-scope-fg"]).not.toBe(HANDOFF_VARS["--learner-floor-fg"]);
  });

  it("gives the native mirror the identical literal for every value", () => {
    const color = NATIVE_TOKENS.color as Record<string, string>;
    for (const [name, key] of Object.entries(NATIVE_MIRROR)) {
      expect(color[key], `native "${key}" drifted from ${name}`).toBe(HANDOFF_VARS[name]);
    }
  });

  it("keeps the packages/brand semantic aliases carrying the same hexes", () => {
    for (const [name, [group, leaf]] of Object.entries(BRAND_ALIAS)) {
      const node = brandSemanticColor[group];
      const actual = leaf === undefined ? node : (node as Record<string, string>)[leaf];
      expect(typeof actual, `brand semantic.color.${group}${leaf ? `.${leaf}` : ""} is missing`).toBe("string");
      expect(
        (actual as string).toLowerCase(),
        `brand semantic.color.${group}${leaf ? `.${leaf}` : ""} drifted from ${name}`,
      ).toBe(HANDOFF_VARS[name].toLowerCase());
    }
  });

  it("keeps --lowstim-page inside the brand sensory calm ramp without claiming to be it", () => {
    // §8 says the low-stim ground "maps to sensory.calm". It is a neutral cool
    // grey in the same luminance band as that ramp, not a copy of any single
    // value in it, and this asserts exactly that much and no more.
    const page = luminance(HANDOFF_VARS["--lowstim-page"]);
    const calmPage = luminance(String(brandSensoryCalm.bgPage));
    const calmRaised = luminance(String(brandSensoryCalm.bgRaised));
    expect(page).toBeGreaterThan(calmPage);
    expect(page).toBeLessThan(calmRaised);
    expect(HANDOFF_VARS["--lowstim-page"].toLowerCase()).not.toBe(String(brandSensoryCalm.bgPage).toLowerCase());
  });

  it("stays readable for body ink at the low-stim page ground", () => {
    expect(contrast("#0F172A", HANDOFF_VARS["--lowstim-page"])).toBeGreaterThanOrEqual(4.5);
  });
});
