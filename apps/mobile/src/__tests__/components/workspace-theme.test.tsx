import { NATIVE_TOKENS } from "@aivo/design-tokens";

// Pin exact color values independently of the generated palette.
const rgb = (red: number, green: number, blue: number) =>
  "#" + [red, green, blue].map((n) => n.toString(16).padStart(2, "0")).join("").toUpperCase();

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

  it("keeps the default warm preference with the approved colors and radii", () => {
    const { theme, tierTheme } = loadTheme(null);
    expect(theme.ACTIVE_WORKSPACE_THEME).toBe("warm");
    expect(theme.C).toEqual(NATIVE_TOKENS.colorWarm);
    expect(theme.WORKSPACE).toEqual(NATIVE_TOKENS.workspaceWarm);
    expect(theme.GRADIENT).toEqual(NATIVE_TOKENS.gradientWarm.brand);
    expect(theme.FONT).toEqual(NATIVE_TOKENS.fontWarm);
    expect(theme.RADIUS).toEqual(NATIVE_TOKENS.radiusWarm);
    expect(theme.radiusAction).toBe(16);
    expect(theme.radiusCard).toBe(20);
    expect(tierTheme.TIERS.early.bg).toBe(rgb(255, 254, 250));
    expect(tierTheme.TIERS.early.radius).toBe(10);
    expect(tierTheme.TIERS.high.accent).toBe(rgb(121, 73, 196));
    expect(tierTheme.TIERS.middle.bg).toBe(rgb(31, 21, 53));
    expect(tierTheme.TIERS.middle.accent).toBe(rgb(255, 183, 0));
  });

  it("keeps the cached classic preference with the approved colors and radii", () => {
    const { theme, tierTheme } = loadTheme("classic");
    expect(theme.ACTIVE_WORKSPACE_THEME).toBe("classic");
    expect(theme.C).toEqual(NATIVE_TOKENS.color);
    expect(theme.WORKSPACE).toEqual(NATIVE_TOKENS.workspace);
    expect(theme.GRADIENT).toEqual(NATIVE_TOKENS.gradient.brand);
    expect(theme.FONT).toEqual(NATIVE_TOKENS.font);
    expect(theme.RADIUS).toEqual(NATIVE_TOKENS.radius);
    expect(theme.radiusAction).toBe(16);
    expect(theme.radiusCard).toBe(20);
    expect(tierTheme.TIERS.early.bg).toBe(rgb(255, 250, 239));
    expect(tierTheme.TIERS.high.accent).toBe(rgb(124, 58, 237));
  });

  it("honors the learner floor, register and personal minimum in both saved themes", () => {
    for (const preference of ["warm", "classic"]) {
      const { theme } = loadTheme(preference);
      expect(theme.learnerTarget("prek2")).toBe(72);
      expect(theme.learnerTarget("g35", 48)).toBe(64);
      expect(theme.learnerTarget("g68", 48)).toBe(64);
      expect(theme.learnerTarget("g912")).toBe(64);
      expect(theme.learnerTarget("g912", 96)).toBe(96);
      expect(theme.learnerTarget("prek2", Number.NaN)).toBe(72);
    }
  });

  it("creates opacity colors from the active palette", () => {
    const { theme: warm } = loadTheme(null);
    expect(warm.colorWithAlpha(warm.C.primary, 0.75)).toBe("rgba(99, 49, 200, 0.75)");
    expect(warm.colorWithAlpha(warm.C.primaryTint, 0.18)).toBe("rgba(167, 139, 250, 0.18)");

    const { theme: classic } = loadTheme("classic");
    expect(classic.colorWithAlpha(classic.C.primary, 0.75)).toBe("rgba(99, 49, 200, 0.75)");
  });
});
