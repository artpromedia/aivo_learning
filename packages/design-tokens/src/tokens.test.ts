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
    const external = new Set([
      "--font-fredoka",
      "--font-nunito",
      "--font-quicksand",
      "--font-jetbrains",
      "--font-manrope",
      "--font-dm-sans",
    ]);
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

  it("mirrors warm workspace tokens across web and native", () => {
    const warm = NATIVE_TOKENS.workspaceWarm;
    expect(warm.canvas).toBe("#FFFEFA");
    expect(warm.panel).toBe("#E7EDDF");
    expect(warm.panelStrong).toBe("#D8E3CB");
    expect(warm.border).toBe("#DEE3D9");
    expect(warm.pillActive).toBe("#E7EDDF");
    expect(warm.pillActiveFg).toBe("#203E36");
    expect(warm.pillHover).toBe("#F1F4EC");
    expect(warm.seriesPrimary).toBe("#7949C4");
    expect(warm.seriesSecondary).toBe("#5E7857");
    expect(warm.radiusPanel).toBe(22);
    expect(warm.radiusCard).toBe(16);
    expect(warm.radiusRow).toBe(12);
    expect(warm.ink).toBe("#203E36");
    expect(warm.muted).toBe("#56645C");
    expect(warm.muted).toBe(WEB_VARS["--workspace-warm-fg-3"]);
    expect(warm.primary).toBe("#7949C4");
    expect(warm.primaryDark).toBe("#6336AA");
    expect(warm.primaryLight).toBe("#9B78D6");
    expect(warm.card).toBe("#FFFFFF");
    expect(NATIVE_TOKENS.workspace.canvas).toBe("#FFFFFF");
    expect(NATIVE_TOKENS.workspace.panel).toBe("#F6F5FB");
    expect(WEB_VARS["--workspace-canvas"]).toBe(NATIVE_TOKENS.workspace.canvas);
    expect(css).toContain("--workspace-canvas: var(--workspace-warm-canvas);");
    expect(css).toContain("--workspace-pill-active: var(--workspace-warm-pill-active);");
    expect(css).toContain("--workspace-radius-panel: var(--workspace-warm-radius-panel);");
    expect(css).toContain("--workspace-series-secondary: var(--workspace-warm-series-secondary);");
    expect(css).toContain("--aivo-primary: var(--workspace-warm-primary);");
  });

  it.each(["fg-1", "fg-2", "fg-3", "fg-4"])("keeps warm workspace %s at 4.5:1 on every text surface", (foreground) => {
    const luminance = (hex: string) => {
      const channels = hex.slice(1).match(/.{2}/g)!.map((channel) => parseInt(channel, 16) / 255);
      const linear = channels.map((channel) =>
        channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
      );
      return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
    };
    for (const surface of [
      "canvas", "card", "panel", "panel-strong", "pill-active", "pill-hover",
      "parent-hero-from", "parent-hero-to",
    ]) {
      const foregroundLuminance = luminance(WEB_VARS[`--workspace-warm-${foreground}`]);
      const backgroundLuminance = luminance(WEB_VARS[`--workspace-warm-${surface}`]);
      const ratio =
        (Math.max(foregroundLuminance, backgroundLuminance) + 0.05) /
        (Math.min(foregroundLuminance, backgroundLuminance) + 0.05);
      expect(ratio, `${foreground} on ${surface}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("orders warm contrast and focus overrides after the warm workspace selector", () => {
    const warmIndex = css.indexOf(':root[data-workspace-theme="warm"] .theme-workspace');
    const highContrastIndex = css.indexOf(
      ':root[data-workspace-theme="warm"][data-contrast="high"] .theme-workspace',
    );
    const focusIndex = css.indexOf(
      ':root[data-workspace-theme="warm"][data-sensory="focus"] .theme-workspace',
    );
    expect(warmIndex).toBeGreaterThan(-1);
    expect(highContrastIndex).toBeGreaterThan(warmIndex);
    expect(focusIndex).toBeGreaterThan(highContrastIndex);
    expect(css).toContain("--border-subtle: #0F172A;");
    expect(css).toContain("--border-default: #0F172A;");
    expect(css).toContain("--fg-3: var(--slate-700);");
    expect(css).toContain("--fg-4: var(--slate-600);");
    expect(css).toContain("--canvas: #F6F6F1;");
    expect(css).toContain("--aivo-surface: #EEF0E8;");
    expect(css).toContain("--aivo-surface-hover: #E6E9DF;");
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
