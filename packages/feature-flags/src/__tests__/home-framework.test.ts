import { describe, expect, it } from "vitest";
import {
  HOME_FRAMEWORK_FLAG_ENV_VARS,
  homeFrameworkWaveEnabled,
  resolveHomeFrameworkFlags,
} from "../home-framework.js";

describe("home framework flags", () => {
  it("defaults every wave OFF so the legacy homes render untouched", () => {
    expect(resolveHomeFrameworkFlags({})).toEqual({
      w1: false,
      w2: false,
      w3: false,
      w4: false,
      w5: false,
      w6: false,
    });
  });

  it("reads each wave from its own env var", () => {
    const flags = resolveHomeFrameworkFlags({
      [HOME_FRAMEWORK_FLAG_ENV_VARS.w1]: "true",
      [HOME_FRAMEWORK_FLAG_ENV_VARS.w4]: "1",
    });
    expect(flags.w1).toBe(true);
    expect(flags.w4).toBe(true);
    expect(flags.w2).toBe(false);
    expect(flags.w5).toBe(false);
  });

  it("treats garbage values as the default (off)", () => {
    expect(
      homeFrameworkWaveEnabled("w2", { [HOME_FRAMEWORK_FLAG_ENV_VARS.w2]: "maybe" }),
    ).toBe(false);
    expect(
      homeFrameworkWaveEnabled("w2", { [HOME_FRAMEWORK_FLAG_ENV_VARS.w2]: "on" }),
    ).toBe(true);
  });
});
