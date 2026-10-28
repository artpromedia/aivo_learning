import { NATIVE_TOKENS } from "@aivo/design-tokens";

describe("mobile workspace theme module-load selection", () => {
  function loadTheme(cached: string | null) {
    jest.resetModules();
    jest.doMock("expo-secure-store", () => ({ getItem: () => cached }));
    let theme: typeof import("@mobile/theme") | undefined;
    jest.isolateModules(() => {
      theme = require("@mobile/theme") as typeof import("@mobile/theme");
    });
    if (!theme) throw new Error("theme module did not load");
    return theme;
  }

  afterEach(() => {
    jest.dontMock("expo-secure-store");
    jest.resetModules();
  });

  it("uses warm colors and gradients by default", () => {
    const theme = loadTheme(null);
    expect(theme.ACTIVE_WORKSPACE_THEME).toBe("warm");
    expect(theme.C).toEqual(NATIVE_TOKENS.colorWarm);
    expect(theme.WORKSPACE).toEqual(NATIVE_TOKENS.workspaceWarm);
    expect(theme.GRADIENT).toEqual(NATIVE_TOKENS.gradientWarm.brand);
  });

  it("uses classic colors when SecureStore cached classic", () => {
    const theme = loadTheme("classic");
    expect(theme.ACTIVE_WORKSPACE_THEME).toBe("classic");
    expect(theme.C).toEqual(NATIVE_TOKENS.color);
    expect(theme.WORKSPACE).toEqual(NATIVE_TOKENS.workspace);
    expect(theme.GRADIENT).toEqual(NATIVE_TOKENS.gradient.brand);
  });

  it("creates opacity colors from the active palette", () => {
    const warm = loadTheme(null);
    expect(warm.colorWithAlpha(warm.C.primary, 0.75)).toBe("rgba(121, 73, 196, 0.75)");
    expect(warm.colorWithAlpha(warm.C.primaryTint, 0.18)).toBe("rgba(155, 120, 214, 0.18)");

    const classic = loadTheme("classic");
    expect(classic.colorWithAlpha(classic.C.primary, 0.75)).toBe("rgba(124, 58, 237, 0.75)");
  });
});
