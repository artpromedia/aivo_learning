import { describe, expect, it } from "vitest";

import { NATIVE_TOKENS, WEB_VARS } from "./generated/tokens";

const bands = ["prek2", "g35", "g68", "g912"] as const;
type Band = (typeof bands)[number];

const nativeKeys = {
  "type-prompt": "typePrompt",
  "type-body": "typeBody",
  "type-label": "typeLabel",
  target: "target",
  gap: "gap",
  pad: "pad",
  coach: "coach",
  "motion-budget": "motionBudget",
  "celebration-cap": "celebrationCap",
  density: "density",
  "max-choices": "maxChoices",
} as const;

describe("learner register tokens", () => {
  it("emits the designed values to CSS and the native mirror", () => {
    const expected = {
      prek2: {
        "type-prompt": "1.75rem",
        "type-body": "1.25rem",
        "type-label": "1.125rem",
        target: "4.5rem",
        gap: "1.5rem",
        pad: "1.5rem",
        coach: "6rem",
        "motion-budget": "full",
        "celebration-cap": 26,
        density: "spacious",
        "max-choices": 4,
      },
      g35: {
        "type-prompt": "1.5rem",
        "type-body": "1.125rem",
        "type-label": "1rem",
        target: "4rem",
        gap: "1.25rem",
        pad: "1.25rem",
        coach: "6rem",
        "motion-budget": "full",
        "celebration-cap": 26,
        density: "comfortable",
        "max-choices": 6,
      },
      g68: {
        "type-prompt": "1.25rem",
        "type-body": "1.125rem",
        "type-label": "0.875rem",
        target: "3rem",
        gap: "1rem",
        pad: "1rem",
        coach: "6rem",
        "motion-budget": "structured",
        "celebration-cap": 26,
        density: "structured",
        "max-choices": 8,
      },
      g912: {
        "type-prompt": "1.125rem",
        "type-body": "1.125rem",
        "type-label": "0.875rem",
        target: "2.75rem",
        gap: "0.75rem",
        pad: "1rem",
        coach: "3.625rem",
        "motion-budget": "quiet",
        "celebration-cap": 10,
        density: "compact",
        "max-choices": 10,
      },
    } satisfies Record<Band, Record<string, string | number>>;

    for (const band of bands) {
      const native = NATIVE_TOKENS.register[band] as Record<string, string | number>;
      for (const [token, value] of Object.entries(expected[band])) {
        expect(WEB_VARS[`--register-${band}-${token}`]).toBe(String(value));
        const nativeValue = native[nativeKeys[token as keyof typeof nativeKeys]];
        if (typeof value === "string" && value.endsWith("rem")) {
          expect(nativeValue).toBe(Number.parseFloat(value) * 16);
        } else {
          expect(nativeValue).toBe(value);
        }
      }
    }
  });

  it("keeps learner labels at 12px or above and target floors by band", () => {
    const targets: number[] = [];
    for (const band of bands) {
      const label = Number.parseFloat(WEB_VARS[`--register-${band}-type-label`]) * 16;
      const target = Number.parseFloat(WEB_VARS[`--register-${band}-target`]) * 16;
      expect(label, `${band} label`).toBeGreaterThanOrEqual(12);
      targets.push(target);
    }
    expect(targets.slice(0, 2).every((target) => target >= 64)).toBe(true);
    expect(targets.slice(2).every((target) => target >= 44)).toBe(true);
  });
});
