import { describe, expect, it } from "vitest";
import { resolveWorkspaceTheme } from "../workspace-theme";
import config from "../../../../tailwind.config";

describe("resolveWorkspaceTheme", () => {
  it("defaults to warm", () => {
    expect(resolveWorkspaceTheme({})).toBe("warm");
    expect(resolveWorkspaceTheme({ AIVO_WORKSPACE_THEME: "warm" })).toBe("warm");
  });

  it("selects classic only when explicitly requested", () => {
    expect(resolveWorkspaceTheme({ AIVO_WORKSPACE_THEME: "classic" })).toBe("classic");
    expect(resolveWorkspaceTheme({ AIVO_WORKSPACE_THEME: "other" })).toBe("warm");
  });
});

describe("platform-admin Tailwind runtime palettes", () => {
  const colors = config.theme?.extend?.colors as Record<string, Record<string, string>>;

  it("maps neutral and brand aliases to runtime variables", () => {
    expect(colors.plane[50]).toBe("rgb(var(--admin-plane-50-rgb) / <alpha-value>)");
    expect(colors.plane[700]).toBe("rgb(var(--admin-body-rgb) / <alpha-value>)");
    expect(colors.slate[500]).toBe("rgb(var(--slate-500-rgb) / <alpha-value>)");
    expect(colors.gray[700]).toBe("rgb(var(--slate-700-rgb) / <alpha-value>)");
    expect(colors.violet[600]).toBe("rgb(var(--brand-600-rgb) / <alpha-value>)");
    expect(colors.purple[400]).toBe("rgb(var(--brand-400-rgb) / <alpha-value>)");
    expect(colors.indigo[800]).toBe("rgb(var(--brand-800-rgb) / <alpha-value>)");
    expect(colors.aivo.primary).toBe("rgb(var(--brand-600-rgb) / <alpha-value>)");
    expect(colors.ws.surface).toBe("rgb(var(--admin-workspace-surface-rgb) / <alpha-value>)");
  });
});
