import { afterEach, describe, expect, it, vi } from "vitest";
import { controlPlaneEnabled, platformHomeV3Enabled } from "../control-plane";

vi.mock("server-only", () => ({}));

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("platform console rollout gates", () => {
  it("both are off when nothing is set", () => {
    vi.stubEnv("AIVO_PLATFORM_CONTROL_PLANE_V2", undefined);
    vi.stubEnv("AIVO_PLATFORM_HOME_V3", undefined);
    expect(controlPlaneEnabled()).toBe(false);
    expect(platformHomeV3Enabled()).toBe(false);
  });

  it.each(["1", "TRUE", "True", "yes", "on", " true", "true ", "", "false"])(
    "the rebuilt home needs the exact value true, not %j",
    (value) => {
      vi.stubEnv("AIVO_PLATFORM_HOME_V3", value);
      expect(platformHomeV3Enabled()).toBe(false);
    },
  );

  it("the rebuilt home (D14) switches on by itself and leaves the control plane off", () => {
    vi.stubEnv("AIVO_PLATFORM_CONTROL_PLANE_V2", undefined);
    vi.stubEnv("AIVO_PLATFORM_HOME_V3", "true");
    expect(platformHomeV3Enabled()).toBe(true);
    expect(controlPlaneEnabled()).toBe(false);
  });

  it("the control plane does not switch the rebuilt home on", () => {
    vi.stubEnv("AIVO_PLATFORM_CONTROL_PLANE_V2", "true");
    vi.stubEnv("AIVO_PLATFORM_HOME_V3", undefined);
    expect(controlPlaneEnabled()).toBe(true);
    expect(platformHomeV3Enabled()).toBe(false);
  });

  it("neither reads a public build flag", () => {
    vi.stubEnv("NEXT_PUBLIC_AIVO_PLATFORM_HOME_V3", "true");
    vi.stubEnv("NEXT_PUBLIC_AIVO_PLATFORM_CONTROL_PLANE_V2", "true");
    vi.stubEnv("AIVO_PLATFORM_CONTROL_PLANE_V2", undefined);
    vi.stubEnv("AIVO_PLATFORM_HOME_V3", undefined);
    expect(controlPlaneEnabled()).toBe(false);
    expect(platformHomeV3Enabled()).toBe(false);
  });
});
