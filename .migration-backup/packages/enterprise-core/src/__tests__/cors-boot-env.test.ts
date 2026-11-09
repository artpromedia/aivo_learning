import { describe, expect, it } from "vitest";
import { resolveStrictCorsOrigins } from "../cors.js";
import { assertBootEnv, type EnvRule } from "../boot-env.js";

describe("resolveStrictCorsOrigins", () => {
  it("returns the allowlist in production", () => {
    const origins = resolveStrictCorsOrigins({
      nodeEnv: "production",
      corsOrigins: "https://app.aivolearning.com,https://admin.aivolearning.com",
    });
    expect(origins).toEqual(["https://app.aivolearning.com", "https://admin.aivolearning.com"]);
  });

  it("rejects a wildcard origin in production", () => {
    expect(() => resolveStrictCorsOrigins({ nodeEnv: "production", corsOrigins: "*" })).toThrow(/wildcard/);
  });

  it("rejects a localhost origin in production", () => {
    expect(() =>
      resolveStrictCorsOrigins({ nodeEnv: "production", corsOrigins: "http://localhost:3000" }),
    ).toThrow(/localhost/);
  });

  it("rejects a non-TLS origin in production", () => {
    expect(() =>
      resolveStrictCorsOrigins({ nodeEnv: "production", corsOrigins: "http://app.aivolearning.com" }),
    ).toThrow(/non-TLS/);
  });

  it("refuses an empty allowlist in production", () => {
    expect(() => resolveStrictCorsOrigins({ nodeEnv: "production", corsOrigins: "" })).toThrow(/allowlist/);
  });

  it("staging is treated as production-like", () => {
    expect(() => resolveStrictCorsOrigins({ nodeEnv: "staging", corsOrigins: "*" })).toThrow(/wildcard/);
  });

  it("reflects localhost in development when no allowlist is set", () => {
    expect(resolveStrictCorsOrigins({ nodeEnv: "development", corsOrigins: "" })).toBe(true);
  });

  it("uses APP_URL as the fallback origin", () => {
    const origins = resolveStrictCorsOrigins({
      nodeEnv: "production",
      corsOrigins: "",
      appUrl: "https://app.aivolearning.com",
    });
    expect(origins).toEqual(["https://app.aivolearning.com"]);
  });
});

describe("assertBootEnv", () => {
  const rules: EnvRule[] = [
    { name: "DATABASE_URL", kind: "postgres_url", requiredIn: "always" },
    { name: "REDIS_URL", kind: "redis_url", requiredIn: "production" },
    { name: "APP_URL", kind: "https_url", requiredIn: "production" },
    { name: "SECRET", kind: "secret", requiredIn: "production" },
  ];

  it("passes when all required values are present and well-formed", () => {
    expect(() =>
      assertBootEnv(rules, {
        service: "svc",
        nodeEnv: "production",
        env: {
          DATABASE_URL: "postgres://u:p@h:5432/d",
          REDIS_URL: "redis://h:6379",
          APP_URL: "https://app.example.com",
          SECRET: "a-long-enough-real-secret-value",
        } as NodeJS.ProcessEnv,
      }),
    ).not.toThrow();
  });

  it("throws listing every missing required var in production", () => {
    expect(() =>
      assertBootEnv(rules, {
        service: "svc",
        nodeEnv: "production",
        env: { DATABASE_URL: "postgres://u:p@h:5432/d" } as NodeJS.ProcessEnv,
      }),
    ).toThrow(/REDIS_URL.*APP_URL.*SECRET/s);
  });

  it("rejects a malformed postgres URL", () => {
    expect(() =>
      assertBootEnv(rules, {
        service: "svc",
        nodeEnv: "development",
        env: { DATABASE_URL: "mysql://nope" } as NodeJS.ProcessEnv,
      }),
    ).toThrow(/postgres/);
  });

  it("rejects a placeholder secret", () => {
    expect(() =>
      assertBootEnv([{ name: "SECRET", kind: "secret", requiredIn: "production" }], {
        service: "svc",
        nodeEnv: "production",
        env: { SECRET: "changeme-please-really-now" } as NodeJS.ProcessEnv,
      }),
    ).toThrow(/placeholder/);
  });

  it("production-only rules do not bind in development", () => {
    expect(() =>
      assertBootEnv(rules, {
        service: "svc",
        nodeEnv: "development",
        env: { DATABASE_URL: "postgres://u:p@h:5432/d" } as NodeJS.ProcessEnv,
      }),
    ).not.toThrow();
  });

  it("optional rules validate shape when present, never require", () => {
    const optional: EnvRule[] = [{ name: "OPT", kind: "url", requiredIn: "optional" }];
    expect(() =>
      assertBootEnv(optional, { service: "svc", nodeEnv: "production", env: {} as NodeJS.ProcessEnv }),
    ).not.toThrow();
    expect(() =>
      assertBootEnv(optional, {
        service: "svc",
        nodeEnv: "production",
        env: { OPT: "not a url" } as NodeJS.ProcessEnv,
      }),
    ).toThrow(/valid URL/);
  });
});
