import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NATIVE_TOKENS, WEB_VARS, BREAKPOINTS } from "./generated/tokens";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const css = fs.readFileSync(path.join(root, "src/generated/tokens.css"), "utf8");

describe("token build", () => {
  it("committed output matches tokens.json", () => {
    // Fails loudly rather than letting a stale generated file ship.
    execFileSync(process.execPath, [path.join(root, "scripts/build-tokens.mjs"), "--check"], { stdio: "pipe" });
  });

  it("resolves every var() reference it emits", () => {
    const declared = new Set(Array.from(css.matchAll(/^\s*(--[a-z0-9-]+):/gim), (m) => m[1]));
    const referenced = Array.from(css.matchAll(/var\((--[a-z0-9-]+)\)/g), (m) => m[1]);
    // next/font injects --font-fredoka / --font-nunito / --font-quicksand /
    // --font-jetbrains at runtime; everything else must be declared here.
    const external = new Set(["--font-fredoka", "--font-nunito", "--font-quicksand", "--font-jetbrains"]);
    const dangling = referenced.filter((v) => !declared.has(v) && !external.has(v));
    expect(dangling).toEqual([]);
  });
});

describe("web ↔ native parity", () => {
  /**
   * The values apps/mobile/src/theme.ts used to hand-maintain. Two entries are
   * deliberate RECONCILIATIONS the token package exists to make (design-system
   * decision record 03, "current drift examples this closes"):
   *   bg           #F8F7FD → #F4F1FA  (== web --canvas-cool)
   *   primaryLight #8B5CF6 stays, while web's --aivo-primary-light tint
   *                (#A78BFA) is now the separate, named brand.400 step.
   * Everything else must round-trip byte-identical, which is what makes the
   * theme.ts rewrite a pure re-export rather than a restyle.
   */
  const LEGACY_NATIVE_COLORS: Record<string, string> = {
    bg: "#F4F1FA",
    bgRadial: "#EEE9FB",
    ink: "#1C1733",
    ink2: "#5B5470",
    muted: "#6B6384",
    muted2: "#5B5470",
    headerName: "#3A352E",
    card: "#FFFFFF",
    border: "#ECE7F6",
    borderSoft: "#E4DDF4",
    divider: "#F4F2FB",
    primary: "#7C3AED",
    primaryLight: "#8B5CF6",
    primaryDeep: "#6D28D9",
    primaryDeeper: "#5B21B6",
    primaryWash: "#F3EEFE",
    primaryWash2: "#F4F1FB",
    teal: "#0D9488",
    tealDot: "#14B8A6",
    tealWash: "#E4F6F0",
    amber: "#F59E0B",
    blue: "#2563EB",
    blueWash: "#EAF4FE",
    pink: "#EC4899",
    green: "#10B981",
    slateBg: "#FFFFFF",
    slateSurface: "#F8FAFC",
    slateInk: "#0F172A",
    slateInk2: "#334155",
    slateMuted: "#64748B",
    slateMutedLight: "#94A3B8",
    slateBorder: "#E2E8F0",
    slateBorderSoft: "#F1F5F9",
  };

  it("emits the same colour values the mobile theme shipped", () => {
    // Every legacy name must still resolve to its exact original value — that
    // is the guarantee this block exists for, and a changed hex still fails
    // here loudly.
    //
    // It is deliberately a SUBSET check rather than `toEqual`. Exact equality
    // also forbade ever ADDING a token, which is a stricter claim than the
    // round-trip guarantee above and is not what the package is for: the
    // apps/mobile colour-literal migration added ~120 semantic tokens without
    // touching any of these values. `toEqual` would have forced that additive
    // work to either edit this list (defeating it as a frozen record of what
    // shipped) or weaken it wholesale.
    for (const [name, value] of Object.entries(LEGACY_NATIVE_COLORS)) {
      expect(
        (NATIVE_TOKENS.color as Record<string, string>)[name],
        `native colour "${name}" drifted from the value apps/mobile shipped`,
      ).toBe(value);
    }
  });

  it("never drops a colour the mobile theme shipped", () => {
    // The other half of the subset check: additions are fine, removals are not
    // — a deleted token is a screen that stops rendering its colour.
    const missing = Object.keys(LEGACY_NATIVE_COLORS).filter(
      (name) => !(name in (NATIVE_TOKENS.color as Record<string, string>)),
    );
    expect(missing).toEqual([]);
  });

  it("shares the brand ramp and tutor palette with the web variables", () => {
    expect(NATIVE_TOKENS.color.primary).toBe(WEB_VARS["--aivo-primary"]);
    expect(NATIVE_TOKENS.color.bg).toBe(WEB_VARS["--canvas-cool"]);
    for (const [id, value] of Object.entries(NATIVE_TOKENS.tutorColor)) {
      expect(value).toBe(WEB_VARS[`--tutor-${id}`]);
    }
  });

  it("keeps every role badge on its web role accent", () => {
    expect(NATIVE_TOKENS.roleBadge.teacher.color).toBe(WEB_VARS["--role-teacher"]);
    expect(NATIVE_TOKENS.roleBadge.therapist.bg).toBe(WEB_VARS["--role-therapist-wash"]);
    expect(NATIVE_TOKENS.roleBadge.caregiver.color).toBe(WEB_VARS["--role-caregiver"]);
  });
});

describe("accessibility minimums (03 type scale)", () => {
  it("never lets a nav label fall below 11px/sp", () => {
    expect(NATIVE_TOKENS.type.navLabelMin).toBeGreaterThanOrEqual(11);
    expect(NATIVE_TOKENS.type.navLabelLearnerMin).toBeGreaterThanOrEqual(13);
    expect(WEB_VARS["--nav-label-min"]).toBe("11px");
  });

  it("keeps hit targets at 44px web / 48dp native", () => {
    expect(WEB_VARS["--nav-tap-min"]).toBe("44px");
    expect(NATIVE_TOKENS.target.min).toBeGreaterThanOrEqual(48);
  });

  it("declares the responsive breakpoint ladder the shells switch on", () => {
    expect(Object.values(BREAKPOINTS)).toEqual([320, 375, 390, 768, 820, 1024, 1280, 1440]);
  });
});
