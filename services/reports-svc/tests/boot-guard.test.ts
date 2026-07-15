/**
 * Production/staging boot enforcement: without REPORTS_S3_BUCKET +
 * REPORTS_KMS_KEY_ID the service must refuse to boot. The in-memory buffer
 * fallback stays available ONLY outside production/staging.
 */
import { describe, expect, it, afterEach, vi } from "vitest";
import { buildApp } from "../src/server.js";
import { createStore, resetStore } from "../src/store.js";
import { prepareRun, executeRun } from "../src/runners/engine.js";
import { enrollmentBySchool } from "../src/registry/district.reports.js";
import { SeedDataSource } from "../src/registry/data-source.js";
import { resetArtifactStore } from "../src/artifact-store.js";

afterEach(() => {
  vi.unstubAllEnvs();
  resetArtifactStore();
  resetStore();
});

function stubEnv(env: Record<string, string>) {
  // Explicitly blank the artifact vars unless the test sets them, so a
  // developer's shell env can never flip these assertions.
  vi.stubEnv("REPORTS_S3_BUCKET", "");
  vi.stubEnv("REPORTS_KMS_KEY_ID", "");
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
}

describe("boot guard in production/staging", () => {
  it("production without bucket + KMS key refuses to boot with a clear message", async () => {
    stubEnv({ NODE_ENV: "production" });
    await expect(buildApp({ db: null })).rejects.toThrow(
      /REPORTS_S3_BUCKET and REPORTS_KMS_KEY_ID are required in production/,
    );
  });

  it("production with a bucket but no KMS key refuses to boot", async () => {
    stubEnv({ NODE_ENV: "production", REPORTS_S3_BUCKET: "aivo-prod-report-artifacts" });
    await expect(buildApp({ db: null })).rejects.toThrow(
      /REPORTS_KMS_KEY_ID is required in production/,
    );
  });

  it("staging is production-like: missing config refuses to boot", async () => {
    stubEnv({ NODE_ENV: "staging" });
    await expect(buildApp({ db: null })).rejects.toThrow(/required in staging/);
  });

  it("an explicitly injected null store is also rejected in production-like envs", async () => {
    stubEnv({ NODE_ENV: "staging" });
    await expect(buildApp({ db: null, artifactStore: null })).rejects.toThrow(
      /artifact store is required in production\/staging/,
    );
  });
});

describe("dev fallback stays available outside production/staging", () => {
  it("boots without bucket/KMS and serves report bytes from memory", async () => {
    stubEnv({ NODE_ENV: "test" });
    const app = await buildApp({ db: null, retentionSweep: false });

    const run = await app.inject({
      method: "POST",
      url: "/api/reports/enrollment-by-school/run",
      headers: { "x-actor-id": "admin-1", "x-actor-role": "district_admin", "x-tenant-id": "tenant-springfield" },
      payload: { params: { tenantId: "tenant-springfield" }, format: "csv" },
    });
    expect(run.statusCode).toBe(202);

    const dl = await app.inject({
      method: "GET",
      url: `/api/reports/runs/${run.json().runId}/download`,
      headers: { "x-actor-id": "admin-1", "x-actor-role": "district_admin", "x-tenant-id": "tenant-springfield" },
    });
    expect(dl.statusCode).toBe(200);
    expect(dl.headers["content-type"]).toContain("text/csv");
  });
});

describe("engine defense in depth", () => {
  it("executeRun refuses the in-memory fallback in production-like envs (run fails, no fabricated success)", async () => {
    stubEnv({ NODE_ENV: "staging" });
    const store = createStore();
    const input = {
      def: enrollmentBySchool,
      rawParams: { tenantId: "tenant-springfield" },
      tenantId: "tenant-springfield",
      allowedTenantIds: ["tenant-springfield"],
      callerScope: "district" as const,
      requestedBy: "u1",
      store,
      dataSource: new SeedDataSource(),
      artifactStore: null, // simulate a mis-configured worker pod
    };
    const prepared = prepareRun(input);
    if (!prepared.ok) throw new Error("prepare failed");
    const run = await executeRun(input, prepared);
    expect(run.status).toBe("failed");
    expect(run.error).toMatch(/artifact store is required in production\/staging/);
    expect(run.artifact).toBeUndefined();
    expect(run.resultBuffer).toBeUndefined();
  });
});
