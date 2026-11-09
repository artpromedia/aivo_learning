import { describe, expect, it } from "vitest";
import { resolvePlatformEnv } from "@/lib/serve-mode/platform-env";

describe("shell environment chip resolution", () => {
  it("fixture mode is named as fixtures in dev builds only", () => {
    expect(resolvePlatformEnv({ NEXT_PUBLIC_PLATFORM_FIXTURES: "true", NODE_ENV: "development" })).toBe("fixtures");
    expect(resolvePlatformEnv({ NEXT_PUBLIC_PLATFORM_FIXTURES: "true", NODE_ENV: "production" })).toBe("production");
  });

  it("PLATFORM_ENV_LABEL wins over the runtime identity", () => {
    expect(resolvePlatformEnv({ PLATFORM_ENV_LABEL: "Staging", NODE_ENV: "production", AIVO_ENV: "production" })).toBe("staging");
    expect(resolvePlatformEnv({ PLATFORM_ENV_LABEL: "Production", NODE_ENV: "production" })).toBe("production");
  });

  it("falls back to the shared runtime identity (AIVO_ENV / namespace / NODE_ENV)", () => {
    expect(resolvePlatformEnv({ AIVO_ENV: "staging", NODE_ENV: "production" })).toBe("staging");
    expect(resolvePlatformEnv({ SENTRY_ENVIRONMENT: "platform-admin-production", NODE_ENV: "production" })).toBe("production");
    expect(
      resolvePlatformEnv({ NODE_ENV: "production", ADMIN_SVC_URL: "http://admin-svc.aivo-staging.svc.cluster.local:8080" }),
    ).toBe("staging");
    expect(resolvePlatformEnv({ DEPLOY_ENV: "sandbox" })).toBe("sandbox");
    expect(resolvePlatformEnv({ NODE_ENV: "development" })).toBe("development");
    expect(resolvePlatformEnv({ AIVO_ENV: "preprod" })).toBe("staging");
  });

  it("an unidentified production build is labelled Production", () => {
    expect(resolvePlatformEnv({ NODE_ENV: "production" })).toBe("production");
  });
});
