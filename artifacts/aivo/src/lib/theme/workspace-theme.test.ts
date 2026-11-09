import { describe, expect, it } from "vitest";
import { resolveWorkspaceTheme } from "./workspace-theme";

describe("resolveWorkspaceTheme", () => {
  it("defaults to warm when the environment is unset or unknown", () => {
    expect(resolveWorkspaceTheme({})).toBe("warm");
    expect(resolveWorkspaceTheme({ AIVO_WORKSPACE_THEME: "unknown" })).toBe("warm");
  });

  it("keeps classic available as the rollback theme", () => {
    expect(resolveWorkspaceTheme({ AIVO_WORKSPACE_THEME: "classic" })).toBe("classic");
  });

  it("accepts an explicit warm setting", () => {
    expect(resolveWorkspaceTheme({ AIVO_WORKSPACE_THEME: "warm" })).toBe("warm");
  });
});
