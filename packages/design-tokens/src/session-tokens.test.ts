import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Contrast guard for the Aivo-redesign token groups ratified in Phase 1
 * (W6 §1 "ratify state tints as semantic tokens" + §8 session states).
 *
 * - Every session-state chip/banner pair (fg on bg) must meet WCAG AA for
 *   normal text (>= 4.5:1) — chips render at 12-13px.
 * - Warm learner inks: ink and ink-soft must meet >= 4.5:1 on both the warm
 *   page canvas and white cards (they carry body copy). ink-faint is
 *   restricted to large/decorative use and must hold the 3:1 large-text
 *   floor — the handoff literal #989084 failed even that (2.96:1) and was
 *   deliberately ratified to the existing .theme-warm fg-3 instead
 *   (recorded in docs/design-implementation/aivo-redesign-implementation-report.md).
 */

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tokens = JSON.parse(fs.readFileSync(path.join(root, "tokens.json"), "utf8")) as {
  root: Record<string, Record<string, string>>;
};

function luminance(hex: string): number {
  const c = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => Number.parseInt(c.slice(i, i + 2), 16) / 255);
  const f = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function contrast(a: string, b: string): number {
  const [la, lb] = [luminance(a), luminance(b)];
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

const SESSION_STATES = ["saved", "saving", "offline", "reconnecting", "resumed", "complete"] as const;

describe("session-state tokens", () => {
  const session = tokens.root.session;

  it("declares fg/bg/border for all six session states", () => {
    for (const state of SESSION_STATES) {
      expect(session[`${state}-fg`], `${state}-fg`).toMatch(/^#[0-9A-F]{6}$/i);
      expect(session[`${state}-bg`], `${state}-bg`).toMatch(/^#[0-9A-F]{6}$/i);
      expect(session[`${state}-border`], `${state}-border`).toMatch(/^#[0-9A-F]{6}$/i);
    }
  });

  it("every session chip meets WCAG AA for normal text (>= 4.5:1)", () => {
    for (const state of SESSION_STATES) {
      const ratio = contrast(session[`${state}-fg`], session[`${state}-bg`]);
      expect(ratio, `${state} fg-on-bg`).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("learner-warm tokens", () => {
  const warm = tokens.root["learner-warm"];
  const card = "#FFFFFF";

  it("readable inks meet AA on the warm page and on cards", () => {
    for (const ink of ["ink", "ink-soft"] as const) {
      expect(contrast(warm[ink], warm.page), `${ink} on page`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(warm[ink], card), `${ink} on card`).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(warm["calm-fg"], warm["calm-bg"]), "calm").toBeGreaterThanOrEqual(4.5);
  });

  it("ink-faint holds the 3:1 large-text floor (decorative/large use only)", () => {
    expect(contrast(warm["ink-faint"], warm.page)).toBeGreaterThanOrEqual(3);
    expect(contrast(warm["ink-faint"], card)).toBeGreaterThanOrEqual(3);
  });

  it("toast text (white) on the navy toast surface meets AA", () => {
    expect(contrast("#FFFFFF", warm["toast-bg"])).toBeGreaterThanOrEqual(4.5);
  });
});
