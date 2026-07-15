/**
 * Boot guards — production and staging refuse to run on ephemeral storage.
 *
 * These are the fail-closed assertions from the production-readiness
 * remediation, retargeted at the repository+facade architecture: durable
 * object storage (REPORTS_ARTIFACT_S3_BUCKET) is mandatory in production AND
 * staging (staging holds real tenant data), a configured local dir does NOT
 * satisfy the guard, and production additionally requires DATABASE_URL so
 * runs/schedules/quota counters survive restarts.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/server.js";
import { assertReportArtifactStorageConfigured } from "../src/lib/report-artifact-store.js";

afterEach(() => {
  vi.unstubAllEnvs();
});

function stubEnv(env: Record<string, string>) {
  // Explicitly blank the artifact/db vars unless the test sets them, so a
  // developer's shell env can never flip these assertions (the config reader
  // treats an empty value as unset).
  vi.stubEnv("REPORTS_ARTIFACT_S3_BUCKET", "");
  vi.stubEnv("REPORTS_ARTIFACT_LOCAL_DIR", "");
  vi.stubEnv("DATABASE_URL", "");
  vi.stubEnv("AIVO_ENV", "");
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
}

describe("boot guards in production/staging", () => {
  it("production without a durable artifact bucket refuses to boot", () => {
    stubEnv({ NODE_ENV: "production" });
    expect(() => assertReportArtifactStorageConfigured()).toThrow(
      /REPORTS_ARTIFACT_S3_BUCKET is required in production\/staging/,
    );
  });

  it("staging is production-like: no bucket refuses to boot", () => {
    stubEnv({ NODE_ENV: "test", AIVO_ENV: "staging" });
    expect(() => assertReportArtifactStorageConfigured()).toThrow(
      /required in production\/staging/,
    );
  });

  it("a configured LOCAL directory does not satisfy the production guard", () => {
    stubEnv({
      NODE_ENV: "production",
      REPORTS_ARTIFACT_LOCAL_DIR: "/tmp/definitely-not-durable",
    });
    expect(() => assertReportArtifactStorageConfigured()).toThrow(/durable object storage/);
  });

  it("production without DATABASE_URL refuses to boot (in-memory repo loses state)", async () => {
    stubEnv({
      NODE_ENV: "production",
      REPORTS_ARTIFACT_S3_BUCKET: "aivo-reports",
    });
    await expect(buildApp({ db: null })).rejects.toThrow(/DATABASE_URL is required in production/);
  });

  it("dev boots without bucket or DATABASE_URL (in-memory fallback allowed)", async () => {
    stubEnv({ NODE_ENV: "test" });
    const app = await buildApp({ db: null, skipAuth: true });
    const res = await app.inject({ method: "GET", url: "/health" });
    expect(res.statusCode).toBe(200);
    await app.close();
  });
});
