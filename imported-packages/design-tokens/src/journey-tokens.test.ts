import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Contrast + completeness guard for the `journey` token group
 * (design_handoff_family_journey/handoff/01-TOKEN-MAP.md).
 *
 * The journey design system's whole promise is "status is never colour alone,
 * and a chip means exactly one thing everywhere". That promise dies quietly if
 * a role or status pair is added without its sibling keys, or if a text ink
 * lands below AA on its own wash — chips render at 11.5-13px, so the normal-text
 * 4.5:1 floor applies to every one of them, borders excepted (decorative).
 *
 * References are resolved against the same tokens.json before measuring, so a
 * ref that silently retargets a lighter colour still fails here.
 */

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tokens = JSON.parse(fs.readFileSync(path.join(root, "tokens.json"), "utf8")) as {
  root: Record<string, Record<string, string> | string>;
};

/** Resolve "{a.b}" chains to a literal, exactly like build-tokens.mjs does. */
function literal(value: string, trail: string[] = []): string {
  if (!/^\{[a-zA-Z0-9._-]+\}$/.test(value)) return value;
  const target = value.slice(1, -1);
  expect(trail, `cyclic token reference at ${target}`).not.toContain(target);
  const next = target
    .split(".")
    .reduce<unknown>((node, key) => (node == null ? undefined : (node as Record<string, unknown>)[key]), tokens.root);
  expect(typeof next, `unknown token reference {${target}}`).toBe("string");
  return literal(next as string, [...trail, target]);
}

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

const ROLES = ["parent", "teacher", "caregiver", "therapist", "learner", "school"] as const;
const STATUSES = [
  "complete",
  "progress",
  "waiting",
  "decision",
  "required",
  "optional",
  "blocked",
  "failure",
  "waived",
  "expired",
] as const;

describe("journey design-system tokens", () => {
  const journey = tokens.root.journey as Record<string, string>;

  it("exists as its own group", () => {
    expect(journey, "root.journey").toBeTypeOf("object");
  });

  it("declares fg/bg/border/accent for all six roles", () => {
    for (const role of ROLES) {
      for (const slot of ["fg", "bg", "border", "accent"]) {
        const key = `role-${role}-${slot}`;
        expect(journey[key], key).toBeTypeOf("string");
        expect(literal(journey[key]), key).toMatch(/^#[0-9A-F]{6}$/i);
      }
    }
  });

  it("declares fg/bg/border for all ten status states", () => {
    for (const status of STATUSES) {
      for (const slot of ["fg", "bg", "border"]) {
        const key = `status-${status}-${slot}`;
        expect(journey[key], key).toBeTypeOf("string");
        expect(literal(journey[key]), key).toMatch(/^#[0-9A-F]{6}$/i);
      }
    }
  });

  it("holds AA normal-text contrast for every role chip", () => {
    for (const role of ROLES) {
      const ratio = contrast(literal(journey[`role-${role}-fg`]), literal(journey[`role-${role}-bg`]));
      expect(ratio, `${role} chip ink on wash is ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("holds AA normal-text contrast for every status chip", () => {
    for (const status of STATUSES) {
      const ratio = contrast(literal(journey[`status-${status}-fg`]), literal(journey[`status-${status}-bg`]));
      expect(ratio, `${status} chip ink on wash is ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps the role washes distinguishable from the status washes they sit beside", () => {
    // A role chip must never be mistaken for a status chip of the same colour.
    // The one legitimate pairing is parent/progress (both the violet resumed
    // wash) — they are separated by glyph AND by never appearing as the same
    // element; every OTHER role wash must differ from every status wash.
    const allowed = new Set(["parent:progress"]);
    for (const role of ROLES) {
      for (const status of STATUSES) {
        if (allowed.has(`${role}:${status}`)) continue;
        const roleBg = literal(journey[`role-${role}-bg`]);
        const statusBg = literal(journey[`status-${status}-bg`]);
        if (roleBg.toUpperCase() !== statusBg.toUpperCase()) continue;
        // Same wash is only acceptable when the inks differ enough to read as
        // two different things.
        const ratio = contrast(literal(journey[`role-${role}-fg`]), literal(journey[`status-${status}-fg`]));
        expect(ratio, `${role} role chip is indistinguishable from the ${status} status chip`).toBeGreaterThan(1.4);
      }
    }
  });

  it("keeps the required chip inverse and the optional/waived chips on card white", () => {
    expect(literal(journey["status-required-fg"])).toBe("#FFFFFF");
    expect(literal(journey["status-optional-bg"])).toBe(literal(journey["status-waived-bg"]));
    expect(literal(journey["status-optional-bg"])).toBe("#FFFFFF");
  });

  it("names the canvas, ink, coach, halo, effort and source-highlight surfaces", () => {
    for (const key of ["canvas", "ink", "coach-bg", "halo", "effort-fg", "effort-bg", "source-bg", "source-outline"]) {
      expect(journey[key], key).toBeTypeOf("string");
      expect(literal(journey[key]), key).toMatch(/^#[0-9A-F]{6}$/i);
    }
    // Body ink on the journey canvas carries the page headline.
    expect(contrast(literal(journey.ink), literal(journey.canvas))).toBeGreaterThanOrEqual(4.5);
    // Effort ("Short task") chips are real text.
    expect(contrast(literal(journey["effort-fg"]), literal(journey["effort-bg"]))).toBeGreaterThanOrEqual(4.5);
  });
});
