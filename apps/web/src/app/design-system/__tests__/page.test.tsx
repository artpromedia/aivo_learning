import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("../DesignSystemView", () => ({ default: () => null }));

import DesignSystemPage, { metadata } from "../page";
import { designSystemVisible } from "../visibility";

afterEach(() => vi.unstubAllEnvs());

describe("/design-system gate", () => {
  it("404s in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AIVO_SHOW_DESIGN_SYSTEM", "");
    expect(() => DesignSystemPage()).toThrow("NEXT_NOT_FOUND");
  });

  it("renders in production only when AIVO_SHOW_DESIGN_SYSTEM=1", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AIVO_SHOW_DESIGN_SYSTEM", "1");
    expect(() => DesignSystemPage()).not.toThrow();
    expect(designSystemVisible({ NODE_ENV: "production", AIVO_SHOW_DESIGN_SYSTEM: "true" } as NodeJS.ProcessEnv)).toBe(false);
  });

  it("renders outside production", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(() => DesignSystemPage()).not.toThrow();
  });

  it("is never indexed", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });
});
