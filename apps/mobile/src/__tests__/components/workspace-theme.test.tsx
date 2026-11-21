import { NATIVE_TOKENS } from "@aivo/design-tokens";
import { TIER_THEME_DATA_WARM } from "@aivo/brand/tier-themes";

describe("mobile workspace theme module-load selection", () => {
  function loadTheme(cached: string | null) {
    jest.resetModules();
    jest.doMock("expo-secure-store", () => ({ getItem: () => cached }));
    let theme: typeof import("@mobile/theme") | undefined;
    let tierTheme: typeof import("@mobile/tierTheme") | undefined;
    jest.isolateModules(() => {
      theme = require("@mobile/theme") as typeof import("@mobile/theme");
      tierTheme = require("@mobile/tierTheme") as typeof import("@mobile/tierTheme");
    });
    if (!theme || !tierTheme) throw new Error("theme modules did not load");
    return { theme, tierTheme };
  }

  afterEach(() => {
    jest.dontMock("expo-secure-store");
    jest.resetModules();
  });

  it("uses warm colors and gradients by default", () => {
    const { theme, tierTheme } = loadTheme(null);
    expect(theme.ACTIVE_WORKSPACE_THEME).toBe("warm");
    expect(theme.C).toEqual(NATIVE_TOKENS.colorWarm);
    expect(theme.WORKSPACE).toEqual(NATIVE_TOKENS.workspaceWarm);
    expect(theme.GRADIENT).toEqual(NATIVE_TOKENS.gradientWarm.brand);
    expect(theme.FONT).toEqual(NATIVE_TOKENS.fontWarm);
    expect(theme.RADIUS).toEqual(NATIVE_TOKENS.radiusWarm);
    expect(theme.WARM_CHROME?.action).toMatchObject({
      background: NATIVE_TOKENS.colorWarm.actionBg,
      pressed: NATIVE_TOKENS.colorWarm.actionHover,
      font: NATIVE_TOKENS.fontWarm.bodyBold,
      radius: NATIVE_TOKENS.radiusWarm.action,
    });
    expect(theme.radiusAction).toBe(9999);
    expect(theme.radiusCard).toBe(16);
    expect(tierTheme.TIERS.early.bg).toBe(TIER_THEME_DATA_WARM.EARLY.colors.bg);
    expect(tierTheme.TIERS.early.radius).toBe(10);
    expect(tierTheme.TIERS.high.accent).toBe(TIER_THEME_DATA_WARM.HIGH.colors.primary);
    expect(tierTheme.TIERS.middle.bg).toBe("#1F1535");
    expect(tierTheme.TIERS.middle.accent).toBe("#FFB700");
  });

  it("uses classic colors when SecureStore cached classic", () => {
    const { theme, tierTheme } = loadTheme("classic");
    expect(theme.ACTIVE_WORKSPACE_THEME).toBe("classic");
    expect(theme.C).toEqual(NATIVE_TOKENS.color);
    expect(theme.WORKSPACE).toEqual(NATIVE_TOKENS.workspace);
    expect(theme.GRADIENT).toEqual(NATIVE_TOKENS.gradient.brand);
    expect(theme.FONT).toEqual(NATIVE_TOKENS.font);
    expect(theme.RADIUS).toEqual(NATIVE_TOKENS.radius);
    expect(theme.WARM_CHROME).toBeNull();
    expect(theme.radiusAction).toBe(9999);
    expect(theme.radiusCard).toBe(18);
    expect(tierTheme.TIERS.early.bg).toBe("#FFFAEF");
    expect(tierTheme.TIERS.high.accent).toBe("#7C3AED");
  });

  it("creates opacity colors from the active palette", () => {
    const { theme: warm } = loadTheme(null);
    expect(warm.colorWithAlpha(warm.C.primary, 0.75)).toBe("rgba(104, 54, 170, 0.75)");
    expect(warm.colorWithAlpha(warm.C.primaryTint, 0.18)).toBe("rgba(138, 84, 202, 0.18)");

    const { theme: classic } = loadTheme("classic");
    expect(classic.colorWithAlpha(classic.C.primary, 0.75)).toBe("rgba(124, 58, 237, 0.75)");
  });
});
