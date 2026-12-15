import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NATIVE_TOKENS, WEB_VARS, BREAKPOINTS } from "./generated/tokens";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const css = fs.readFileSync(path.join(root, "src/generated/tokens.css"), "utf8");

const selectorBody = (selector: string) => {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) return "";
  const open = css.indexOf("{", start);
  const close = css.indexOf("\n}", open);
  return css.slice(open + 1, close);
};

const variableFrom = (body: string, name: string) =>
  body.match(new RegExp(`${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}:\\s*([^;]+);`))?.[1];

const rootBody = selectorBody(":root");
const warmRootBody = selectorBody(':root[data-workspace-theme="warm"]');
const warmVariable = (name: string, seen = new Set<string>()): string | undefined => {
  if (seen.has(name)) return undefined;
  seen.add(name);
  const value = variableFrom(warmRootBody, name) ?? variableFrom(rootBody, name);
  const referenced = value?.match(/^var\((--[^)]+)\)$/)?.[1];
  return referenced ? warmVariable(referenced, seen) : value;
};

const luminance = (hex: string) => {
  const channels = hex.slice(1).match(/.{2}/g)!.map((channel) => parseInt(channel, 16) / 255);
  const linear = channels.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  );
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
};

const contrastRatio = (foreground: string, background: string) => {
  const foregroundLuminance = luminance(foreground);
  const backgroundLuminance = luminance(background);
  return (
    (Math.max(foregroundLuminance, backgroundLuminance) + 0.05) /
    (Math.min(foregroundLuminance, backgroundLuminance) + 0.05)
  );
};

describe("token build", () => {
  it("committed output matches tokens.json", () => {
    // Fails loudly rather than letting a stale generated file ship.
    execFileSync(process.execPath, [path.join(root, "scripts/build-tokens.mjs"), "--check"], { stdio: "pipe" });
  });

  it("resolves every var() reference it emits", () => {
    const declared = new Set(Array.from(css.matchAll(/^\s*(--[a-z0-9-]+):/gim), (m) => m[1]));
    const referenced = Array.from(css.matchAll(/var\((--[a-z0-9-]+)(?=[,)])/g), (m) => m[1]);
    // Font stacks declare a local fallback if a font has not loaded.
    const external = new Set(["--font-inter", "--font-fredoka", "--font-nunito", "--font-jetbrains", "--font-atkinson-hyperlegible"]);
    const dangling = referenced.filter((v) => !declared.has(v) && !external.has(v));
    expect(dangling).toEqual([]);
  });

  it("exposes the type and radius scales in classic and warm themes", () => {
    expect(variableFrom(rootBody, "--fs-xl")).toBe("1.375rem");
    expect(variableFrom(rootBody, "--fs-2xl")).toBe("1.75rem");
    expect(variableFrom(rootBody, "--fs-3xl")).toBe("2rem");
    expect(variableFrom(rootBody, "--fs-4xl")).toBe("2.5rem");
    expect(variableFrom(rootBody, "--fs-xs")).toBe("0.75rem");
    expect(variableFrom(rootBody, "--fs-sm")).toBe("0.875rem");
    expect(variableFrom(rootBody, "--fs-base")).toBe("1rem");
    expect(variableFrom(rootBody, "--fs-lg")).toBe("1.125rem");
    expect(variableFrom(rootBody, "--fs-5xl")).toBe("3rem");
    expect(variableFrom(rootBody, "--fs-6xl")).toBe("3.5rem");
    expect(variableFrom(rootBody, "--fs-mono")).toBe("0.8125rem");
    expect(variableFrom(rootBody, "--radius-input")).toBe("var(--access-field-radius)");
    expect(variableFrom(rootBody, "--radius-pill")).toBe("9999px");
    expect(warmVariable("--radius-sm")).toBe("6px");
    expect(warmVariable("--radius-md")).toBe("8px");
    expect(warmVariable("--radius-lg")).toBe("12px");
    expect(warmVariable("--radius-xl")).toBe("12px");
    expect(warmVariable("--radius-2xl")).toBe("12px");
    expect(warmVariable("--radius-3xl")).toBe("12px");
    expect(warmVariable("--radius-input")).toBe("14px");
    expect(warmVariable("--radius-pill")).toBe("999px");
    expect(warmVariable("--radius-action")).toBe("16px");
    expect(warmVariable("--radius-card")).toBe("20px");
  });
});

describe("web ↔ native parity", () => {
  // Preserve each historical name and pin its approved resolved value.
  const LEGACY_NATIVE_COLORS: Record<string, string> = {
    bg: "#F9F8FE",
    bgRadial: "#F9F8FE",
    ink: "#28233F",
    ink2: "#28233F",
    muted: "#5D5671",
    muted2: "#5D5671",
    headerName: "#28233F",
    card: "#FFFFFF",
    border: "#E4E0EC",
    borderSoft: "#E4E0EC",
    divider: "#E4E0EC",
    primary: "#6331C8",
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
    slateBg: "#F9F8FE",
    slateSurface: "#FFFFFF",
    slateInk: "#28233F",
    slateInk2: "#28233F",
    slateMuted: "#5D5671",
    slateMutedLight: "#475569",
    slateBorder: "#E4E0EC",
    slateBorderSoft: "#E4E0EC",
  };

  it("emits the approved colours under legacy names", () => {
    for (const [name, value] of Object.entries(LEGACY_NATIVE_COLORS)) {
      expect(
        (NATIVE_TOKENS.color as Record<string, string>)[name],
        `native colour "${name}" drifted from the approved value`,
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

  it("keeps protected semantic web variables identical in warm and classic", () => {
    const protectedVariable = (name: string) =>
      /^--(?:role|journey|status|session|tutor|dataviz|data-viz|danger|env|perm|permission|audit)-/.test(name) ||
      /^--aivo-(?:success|danger|warning|info)-/.test(name) ||
      /^--admin-(?:env|perm|permission|audit|danger|freshness|status|role|chart)-/.test(name) ||
      /^--(?:workspace|admin-workspace)-series-/.test(name);
    const variables = Array.from(rootBody.matchAll(/^\s*(--[a-z0-9-]+):/gim), (match) => match[1])
      .filter((name) => protectedVariable(name) && !name.startsWith("--journey-canvas"));

    expect(variables.length).toBeGreaterThan(0);
    for (const name of variables) {
      expect(warmVariable(name), name).toBe(WEB_VARS[name]);
    }
  });

  it("keeps protected native role, tutor, journey, status, and data-series colors aligned", () => {
    const toKebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
    for (const [id, value] of Object.entries(NATIVE_TOKENS.tutorColor)) {
      expect(warmVariable(`--tutor-${id}`), `tutor ${id}`).toBe(value);
    }
    for (const [key, value] of Object.entries(NATIVE_TOKENS.journey).filter(([key]) => key !== "canvas")) {
      expect(warmVariable(`--journey-${toKebab(key)}`), `journey ${key}`).toBe(value);
    }

    const rolePairs: Array<[keyof typeof NATIVE_TOKENS.roleBadge, string]> = [
      ["learner", "learner"],
      ["parent", "parent"],
      ["teacher", "teacher"],
      ["therapist", "therapist"],
      ["caregiver", "caregiver"],
      ["platform_admin", "parent"],
      ["district_admin", "parent"],
      ["school_admin", "parent"],
      ["sped_lead", "parent"],
    ];
    for (const [nativeRole, webRole] of rolePairs) {
      const badge = NATIVE_TOKENS.roleBadge[nativeRole];
      expect(warmVariable(`--role-${webRole}`), `${nativeRole} role color`).toBe(badge.color);
      expect(warmVariable(`--role-${webRole}-wash`), `${nativeRole} role wash`).toBe(badge.bg);
    }

    const avatarVars = {
      learner: "--role-learner-avatar-bg",
      parent: "--aivo-success",
      teacher: "--role-teacher",
      caregiver: "--role-caregiver-accent",
      therapist: "--role-therapist",
    } as const satisfies Record<keyof typeof NATIVE_TOKENS.roleAvatarBg, string>;
    for (const role of Object.keys(avatarVars) as (keyof typeof avatarVars)[]) {
      const variable = avatarVars[role];
      expect(warmVariable(variable), `${role} avatar`).toBe(NATIVE_TOKENS.roleAvatarBg[role]);
    }

    expect(NATIVE_TOKENS.workspaceWarm.seriesPrimary).toBe(NATIVE_TOKENS.workspace.seriesPrimary);
    expect(NATIVE_TOKENS.workspaceWarm.seriesSecondary).toBe(NATIVE_TOKENS.workspace.seriesSecondary);
    const classicColors = NATIVE_TOKENS.color as Record<string, string>;
    const warmColors = NATIVE_TOKENS.colorWarm as Record<string, string>;
    const protectedNativeColorKeys = Object.keys(classicColors).filter((key) =>
      /^(?:teal|tealDot|tealWash|amber|blue|blueWash|pink|green|success|danger|warn|info|session|state|calm|focusScope)/.test(
        key,
      ),
    );
    expect(protectedNativeColorKeys.length).toBeGreaterThan(0);
    for (const key of protectedNativeColorKeys) {
      expect(warmColors[key] ?? classicColors[key], `native semantic color ${key}`).toBe(classicColors[key]);
    }
  });

  it("mirrors warm workspace tokens across web and native", () => {
    const warm = NATIVE_TOKENS.workspaceWarm;
    expect(warm.canvas).toBe(WEB_VARS["--workspace-warm-canvas"]);
    expect(warm.panel).toBe(WEB_VARS["--workspace-warm-panel"]);
    expect(warm.panelStrong).toBe(WEB_VARS["--workspace-warm-panel-strong"]);
    expect(warm.border).toBe(WEB_VARS["--workspace-warm-border"]);
    expect(warm.pillActive).toBe(WEB_VARS["--workspace-warm-pill-active"]);
    expect(warm.pillActiveFg).toBe(WEB_VARS["--workspace-warm-pill-active-fg"]);
    expect(warm.pillHover).toBe(WEB_VARS["--workspace-warm-pill-hover"]);
    expect(warm.seriesPrimary).toBe("#6331C8");
    expect(warm.seriesSecondary).toBe("#DB2777");
    expect(warm.radiusPanel).toBe(20);
    expect(warm.radiusCard).toBe(20);
    expect(warm.radiusRow).toBe(10);
    expect(warm.ink).toBe(WEB_VARS["--workspace-warm-fg-1"]);
    expect(warm.muted).toBe(WEB_VARS["--workspace-warm-fg-3"]);
    expect(warm.primary).toBe(WEB_VARS["--workspace-warm-primary"]);
    expect(warm.primaryDark).toBe(WEB_VARS["--workspace-warm-primary-dark"]);
    expect(warm.primaryLight).toBe(WEB_VARS["--workspace-warm-primary-light"]);
    expect(warm.card).toBe("#FFFFFF");
    expect(NATIVE_TOKENS.workspace.canvas).toBe("#F9F8FE");
    expect(NATIVE_TOKENS.workspace.panel).toBe("#FFFFFF");
    expect(WEB_VARS["--workspace-canvas"]).toBe(NATIVE_TOKENS.workspace.canvas);
    expect(css).toContain("--workspace-canvas: var(--workspace-warm-canvas);");
    expect(css).toContain("--workspace-pill-active: var(--workspace-warm-pill-active);");
    expect(css).toContain("--workspace-radius-panel: var(--workspace-warm-radius-panel);");
    expect(css).toContain("--workspace-series-secondary: var(--workspace-warm-series-secondary);");
    expect(css).toContain("--aivo-primary: var(--workspace-warm-primary);");
  });

  it("deep-merges native warm colors without changing their public key set", () => {
    expect(Object.keys(NATIVE_TOKENS.colorWarm).sort()).toEqual(Object.keys(NATIVE_TOKENS.color).sort());
    expect(NATIVE_TOKENS.colorWarm.teal).toBe(NATIVE_TOKENS.color.teal);
    expect(NATIVE_TOKENS.colorWarm.pink).toBe(NATIVE_TOKENS.color.pink);
    expect(NATIVE_TOKENS.gradientWarm.journey).toEqual(NATIVE_TOKENS.gradient.journey);
    expect(NATIVE_TOKENS.gradientWarm.homework).toEqual(NATIVE_TOKENS.gradient.homework);
    expect(NATIVE_TOKENS.illustrationWarm.purple500).toBe("#8A5FCF");
    expect(NATIVE_TOKENS.illustrationWarm.fuchsia500).toBe(NATIVE_TOKENS.illustration.fuchsia500);
  });

  it("keeps warm web and native neutral/brand values in parity", () => {
    expect(warmVariable("--canvas")).toBe(NATIVE_TOKENS.colorWarm.bg);
    expect(warmVariable("--fg-1")).toBe(NATIVE_TOKENS.colorWarm.ink);
    expect(warmVariable("--brand-400")).toBe(NATIVE_TOKENS.colorWarm.primaryTint);
    expect(warmVariable("--brand-500")).toBe(NATIVE_TOKENS.colorWarm.primaryLight);
    expect(warmVariable("--workspace-warm-primary")).toBe(NATIVE_TOKENS.colorWarm.primary);
    expect(warmVariable("--brand-wash")).toBe(NATIVE_TOKENS.colorWarm.primaryWash);
    expect(warmVariable("--journey-ink")).toBe(WEB_VARS["--journey-ink"]);
    expect(warmVariable("--fg-3")).toBe(NATIVE_TOKENS.colorWarm.muted);
    expect(warmVariable("--fg-4")).toBe(NATIVE_TOKENS.colorWarm.muted2);
    expect(warmVariable("--marketing-footer-surface")).toBe("#F9F8FE");
    expect(warmVariable("--admin-plane-50")).toBe("#F9F8FE");
  });

  it.each(["fg-1", "fg-2", "fg-3", "fg-4"])("keeps warm workspace %s at 4.5:1 on every text surface", (foreground) => {
    const foregroundValue = warmVariable(`--${foreground}`);
    expect(foregroundValue).toBeDefined();
    for (const surface of [
      "canvas", "card", "panel", "panel-strong", "pill-active", "pill-hover",
      "parent-hero-from", "parent-hero-to",
    ]) {
      const ratio = contrastRatio(foregroundValue!, WEB_VARS[`--workspace-warm-${surface}`]);
      expect(ratio, `${foreground} on workspace-warm ${surface}`).toBeGreaterThanOrEqual(4.5);
    }
    for (const surface of [
      "--canvas",
      "--aivo-surface",
      "--aivo-surface-hover",
      "--learner-warm-page",
      "--marketing-footer-surface",
      "--admin-plane-50",
    ]) {
      const background = warmVariable(surface);
      expect(background).toBeDefined();
      const ratio = contrastRatio(foregroundValue!, background!);
      expect(ratio, `${foreground} on ${surface}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each([
    ["fg-3", "--fg-3"],
    ["fg-4", "--fg-4"],
    ["slate-500", "--slate-500"],
    ["slate-600", "--slate-600"],
  ])("keeps warm %s at AA on the sage panel and panel-strong", (_label, variable) => {
    const foreground = warmVariable(variable);
    expect(foreground).toBeDefined();
    for (const background of ["#E7EDDF", "#D8E3CB"]) {
      expect(contrastRatio(foreground!, background), `${variable} on ${background}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps every native muted equivalent at AA on both sage panels", () => {
    for (const key of ["muted", "muted2", "slateMuted", "slateMutedLight"] as const) {
      for (const background of ["#E7EDDF", "#D8E3CB"]) {
        expect(
          contrastRatio(NATIVE_TOKENS.colorWarm[key], background),
          `native colorWarm.${key} on ${background}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(luminance(NATIVE_TOKENS.colorWarm.slateMutedLight)).toBeLessThan(
      luminance(NATIVE_TOKENS.colorWarm.slateMuted),
    );
  });

  it("keeps learner, marketing-footer, and admin muted text at AA on warm surfaces", () => {
    const warmMuted = warmVariable("--fg-3")!;
    expect(contrastRatio(warmVariable("--learner-warm-ink-faint")!, "#FFFEFA")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(warmVariable("--marketing-footer-fg")!, "#FAFBF7")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(warmVariable("--admin-muted")!, "#FAFBF7")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(warmVariable("--admin-faint")!, "#FAFBF7")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(warmMuted, "#E7EDDF")).toBeGreaterThanOrEqual(4.5);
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

  it("emits global warm and shell selectors before accessibility overrides", () => {
    const warmRoot = css.indexOf(':root[data-workspace-theme="warm"] {');
    const warmShell = css.indexOf(':root[data-workspace-theme="warm"] .theme-warm {');
    const lowStim = css.indexOf('[data-lowstim="on"] {');
    const focus = css.indexOf(':root[data-sensory="focus"] {');
    const contrast = css.indexOf(':root[data-contrast="high"] {');
    expect(warmRoot).toBeGreaterThan(-1);
    expect(warmShell).toBeGreaterThan(warmRoot);
    expect(lowStim).toBeGreaterThan(warmShell);
    expect(focus).toBeGreaterThan(lowStim);
    expect(contrast).toBeGreaterThan(focus);
  });

  it("uses the approved warm action palette and shape tokens", () => {
    expect(warmVariable("--action-bg")).toBe("#6331C8");
    expect(warmVariable("--action-hover")).toBe("#5B21B6");
    expect(warmVariable("--action-fg")).toBe("#FFFFFF");
    expect(warmVariable("--radius-action")).toBe("16px");
    expect(warmVariable("--radius-chip")).toBe("12px");
    expect(warmVariable("--workspace-warm-radius-panel")).toBe("20px");
    expect(warmVariable("--workspace-warm-radius-card")).toBe("20px");
    expect(warmVariable("--workspace-warm-radius-row")).toBe("10px");
    expect(NATIVE_TOKENS.colorWarm.actionBg).toBe(warmVariable("--action-bg"));
    expect(NATIVE_TOKENS.colorWarm.actionHover).toBe(warmVariable("--action-hover"));
    expect(NATIVE_TOKENS.colorWarm.actionFg).toBe(warmVariable("--action-fg"));
    expect(NATIVE_TOKENS.color.actionBg).toBe("#6331C8");
    expect(NATIVE_TOKENS.color.actionHover).toBe("#5B21B6");
    expect(NATIVE_TOKENS.color.actionFg).toBe("#FFFFFF");
    expect(warmVariable("--marketing-home-hero-surface-warm")).toBe("#F1F0F6");
    expect(NATIVE_TOKENS.radiusWarm.action).toBe(16);
    expect(NATIVE_TOKENS.radiusWarm.chip).toBe(12);
    expect(NATIVE_TOKENS.radiusWarm.card).toBe(20);
  });

  it("keeps warm action and focus-ring contrast above WCAG thresholds", () => {
    const actionBackground = warmVariable("--action-bg")!;
    const actionForeground = warmVariable("--action-fg")!;
    const actionHover = warmVariable("--action-hover")!;
    const focusRing = warmVariable("--focus-ring-color")!;
    expect(contrastRatio(actionForeground, actionBackground)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(actionForeground, actionHover)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(focusRing, "#FFFEFA")).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(focusRing, "#E7EDDF")).toBeGreaterThanOrEqual(3);
  });

  it("keeps warm typography before accessibility-mode selectors", () => {
    const warmFont = css.indexOf(
      ':root[data-workspace-theme="warm"]:not([lang="zh"]):not([lang="ja"]):not([lang="ko"]):not([lang="ar"]):not([lang="hi"]) {',
    );
    const lowStim = css.indexOf('[data-lowstim="on"] {');
    const focus = css.indexOf(':root[data-sensory="focus"] .theme-warm {');
    expect(warmFont).toBeGreaterThan(-1);
    expect(lowStim).toBeGreaterThan(warmFont);
    expect(focus).toBeGreaterThan(lowStim);
    expect(css).toContain("--font-body-learner: var(--font-inter, Inter)");
    expect(css).toContain("--font-rounded: var(--font-nunito, Nunito)");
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

describe("the shared access palette", () => {
  const expected = {
    page: "#F9F8FE", ink: "#28233F", muted: "#5D5671", accent: "#6331C8",
    focus: "#1649AD", control: "#817D94", surface: "#FFFFFF", mark: "#7C3AED",
  } as const;

  it("keeps each shell on the approved palette regardless of the saved theme", () => {
    for (const [slot, color] of Object.entries(expected)) {
      expect(WEB_VARS[`--access-${slot}`], slot).toBe(color);
      expect(warmVariable(`--access-${slot}`), slot).toBe(color);
      expect(NATIVE_TOKENS.access[slot as keyof typeof expected], slot).toBe(color);
    }
    for (const palette of [NATIVE_TOKENS.color, NATIVE_TOKENS.colorWarm]) {
      expect(palette.actionBg).toBe(expected.accent);
      expect(palette.bg).toBe(expected.page);
      expect(palette.focus).toBe(expected.focus);
    }
    for (const workspace of [NATIVE_TOKENS.workspace, NATIVE_TOKENS.workspaceWarm]) {
      expect(workspace.actionBg).toBe(expected.ink);
      expect(workspace.canvas).toBe(expected.page);
      expect(workspace.panel).toBe(expected.surface);
    }
    expect(WEB_VARS["--access-adult-action"]).toBe(expected.ink);
    expect(WEB_VARS["--focus-ring-color"]).toBe(expected.focus);
    expect(WEB_VARS["--admin-workspace-canvas"]).toBe(expected.page);
    expect(WEB_VARS["--admin-workspace-surface"]).toBe(expected.surface);
    expect(WEB_VARS["--admin-ink"]).toBe(expected.ink);
  });

  it("keeps text, focus and control boundaries legible on white, page and soft fills", () => {
    for (const background of [expected.surface, expected.page, WEB_VARS["--access-soft"]]) {
      for (const key of ["ink", "muted", "accent", "success", "warning", "danger"]) {
        expect(contrastRatio(WEB_VARS[`--access-${key}`], background), key).toBeGreaterThanOrEqual(4.5);
      }
      for (const color of [expected.focus, expected.control]) {
        expect(contrastRatio(color, background)).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("reserves rounded faces for opt-in reading and preserves script-aware stacks", () => {
    expect(WEB_VARS["--font-display"]).toContain("Inter");
    expect(WEB_VARS["--font-body-learner"]).toContain("Inter");
    expect(WEB_VARS["--font-reading"]).toContain("Atkinson Hyperlegible");
    expect(NATIVE_TOKENS.font.body).toBe("Inter_400Regular");
    expect(NATIVE_TOKENS.fontWarm.heading).toBe("Inter_700Bold");
    expect(NATIVE_TOKENS.fontRounded.heading).toBe("Fredoka_700Bold");
    expect(NATIVE_TOKENS.fontRounded.body).toContain("Nunito");
    expect(NATIVE_TOKENS.fontReading.regular).toContain("AtkinsonHyperlegible");
    for (const lang of ["ar", "hi", "ja", "ko", "zh"]) {
      expect(variableFrom(selectorBody(`:root[lang="${lang}"]`), "--font-body-learner")).toContain("Noto");
    }
  });
});
