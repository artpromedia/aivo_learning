import { describe, expect, it } from "vitest";
import { LEARNER_STAGE_TOKENS as T } from "./index";

function luminance(hex: string) {
  const rgb = hex.slice(1).match(/../g)!.map((value) => parseInt(value, 16) / 255)
    .map((value) => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
  return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
}
function contrast(a: string, b: string) {
  const values = [luminance(a), luminance(b)].sort((a, b) => b - a);
  return (values[0] + .05) / (values[1] + .05);
}
describe("learner stage tokens", () => {
  it("retains geometry, typography and bounded motion budgets", () => {
    expect(T.geometry.target).toBe(56);
    expect(T.geometry.earlyPrimary).toBe(64);
    expect(T.geometry.workspacePercent + T.geometry.coachPercent).toBe(100);
    expect(T.geometry.gap).toBeGreaterThanOrEqual(12);
    expect(T.type.earlyPrompt).toBe(30);
    expect(T.motion).toEqual({ press: 90, panel: 180, reduced: 80, easing: "cubic-bezier(.2,.8,.2,1)" });
  });
  for (const [theme, palette] of Object.entries(T.themes)) {
    it(`${theme} meets text and component boundary contrast`, () => {
      expect(contrast(palette.ink, palette.card)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(palette.onAccent, palette.accent)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(palette.border, palette.card)).toBeGreaterThanOrEqual(3);
    });
  }
});
