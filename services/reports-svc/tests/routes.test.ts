import { describe, expect, it, beforeEach, vi } from "vitest";
import { buildApp } from "../src/index.js";
import { DAILY_QUOTA, quotaDay } from "../src/domain.js";
import { InMemoryReportsRepository } from "../src/repository.js";
import type { FastifyInstance } from "fastify";

// The enterprise auth hook (non-prod) accepts x-actor-* headers.
function hdr(role: string, tenantId = "tenant-springfield", actorId = "admin-1") {
  return { "x-actor-id": actorId, "x-actor-role": role, "x-tenant-id": tenantId };
}

let app: FastifyInstance;
let repo: InMemoryReportsRepository;
beforeEach(async () => {
  // db: null + injected in-memory repository — these tests stage state
  // directly on the repository instance (e.g. the quota counter below).
  repo = new InMemoryReportsRepository();
  app = await buildApp({ db: null, repository: repo });
});

it("serves the running build SHA on public reports probes", async () => {
  vi.stubEnv("GIT_SHA", "reports-image-commit");
  try {
    for (const url of ["/health", "/healthz"]) {
      const response = await app.inject({ method: "GET", url });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({ status: "ok", service: "reports-svc", sha: "reports-image-commit" });
    }
  } finally {
    vi.unstubAllEnvs();
  }
});

describe("catalog scope filtering", () => {
  it("school admin sees only school reports", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/reports",
      headers: hdr("school_admin"),
    });
    expect(res.statusCode).toBe(200);
    const ids = res.json().reports.map((r: any) => r.id);
    expect(ids).toContain("enrollment");
    expect(ids).not.toContain("enrollment-by-school");
    expect(ids).not.toContain("mrr-by-plan");
  });

  it("district admin sees district + school reports but not platform reports", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/reports",
      headers: hdr("district_admin"),
    });
    expect(res.statusCode).toBe(200);
    const ids = res.json().reports.map((r: any) => r.id);
    expect(ids).toEqual(expect.arrayContaining(["enrollment-by-school", "enrollment"]));
    expect(ids).not.toContain("mrr-by-plan");
  });

  it("legacy platform_admin customer-realm role has no reporting scope (platform staff use the workforce catalog)", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/reports",
      headers: hdr("platform_admin"),
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().reports).toBeUndefined();
  });
});

describe("district admin runs enrollment-by-school → CSV → download", () => {
  it("runs, polls status, and downloads a CSV", async () => {
    const run = await app.inject({
      method: "POST",
      url: "/api/reports/enrollment-by-school/run",
      headers: hdr("district_admin"),
      payload: { params: { tenantId: "tenant-springfield" }, format: "csv" },
    });
    expect(run.statusCode).toBe(202);
    const { runId } = run.json();

    const status = await app.inject({
      method: "GET",
      url: `/api/reports/runs/${runId}`,
      headers: hdr("district_admin"),
    });
    expect(status.json().status).toBe("succeeded");
    expect(status.json().downloadUrl).toBe(`/api/reports/runs/${runId}/download`);
    expect(status.json().lineage.sources[0].service).toBe("identity-svc");

    const dl = await app.inject({
      method: "GET",
      url: `/api/reports/runs/${runId}/download`,
      headers: hdr("district_admin"),
    });
    expect(dl.statusCode).toBe(200);
    expect(dl.headers["content-type"]).toContain("text/csv");
    expect(dl.headers["content-disposition"]).toContain("enrollment-by-school");
    // Springfield + Shelbyville are in district-springfield.
    expect(dl.body).toContain("School");
    expect(dl.body).toContain("Springfield Elementary");
  });

  // Recipient verification is resolved in the database (verified, active,
  // same-workspace users) — a request header carries no authority, and the
  // route fails closed (503) without a database.
  function recipientAuthorityDb(verifiedEmails: string[]) {
    return {
      select: () => {
        throw new Error("schedule recipient verification must not use select");
      },
      execute: async () => verifiedEmails.map((email) => ({ email })),
    };
  }

  const schedulePayload = {
    reportId: "enrollment-by-school",
    params: { tenantId: "tenant-springfield" },
    cron: "0 7 * * 1",
    recipients: ["lead@springfield.example"],
    format: "csv",
  };

  it("schedules a weekly delivery to a verified recipient", async () => {
    const withDb = await buildApp({
      db: recipientAuthorityDb(["lead@springfield.example"]),
      repository: repo,
    });
    const res = await withDb.inject({
      method: "POST",
      url: "/api/reports/schedules",
      headers: hdr("district_admin"),
      payload: schedulePayload,
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().schedule.cron).toBe("0 7 * * 1");
    await withDb.close();
  });

  it("rejects unverified recipients", async () => {
    const withDb = await buildApp({
      db: recipientAuthorityDb([]), // nobody in this workspace verifies
      repository: repo,
    });
    const res = await withDb.inject({
      method: "POST",
      url: "/api/reports/schedules",
      headers: hdr("district_admin"),
      payload: { ...schedulePayload, recipients: ["stranger@evil.example"] },
    });
    expect(res.statusCode).toBe(422);
    expect(res.json().error).toBe("UNVERIFIED_RECIPIENTS");
    await withDb.close();
  });

  it("fails closed without a recipient-authority database", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/reports/schedules",
      headers: hdr("district_admin"),
      payload: schedulePayload,
    });
    expect(res.statusCode).toBe(503);
    expect(res.json().error).toBe("RECIPIENT_AUTHORITY_UNAVAILABLE");
  });
});

describe("RBAC: school admin attempting a district report", () => {
  it("hides it from catalog and 404s the schema (no existence leak)", async () => {
    const schema = await app.inject({
      method: "GET",
      url: "/api/reports/enrollment-by-school/schema",
      headers: hdr("school_admin"),
    });
    expect(schema.statusCode).toBe(404);
  });

  it("403s a direct run of a district report", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/reports/enrollment-by-school/run",
      headers: hdr("school_admin"),
      payload: { params: { tenantId: "tenant-springfield" } },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toBe("SCOPE_FORBIDDEN");
  });
});

describe("tenant access", () => {
  it("403s a district admin requesting a tenant outside their district", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/reports/enrollment-by-school/run",
      headers: hdr("district_admin", "tenant-springfield"),
      payload: { params: { tenantId: "tenant-riverdale" } },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toBe("TENANT_FORBIDDEN");
  });
});

describe("quota", () => {
  it("returns 429 when the daily quota is exceeded", async () => {
    // Pre-fill the quota counter to the limit via the repository.
    for (let i = 0; i < DAILY_QUOTA; i++) {
      await repo.incrementQuota("tenant-springfield", quotaDay(), DAILY_QUOTA);
    }
    const res = await app.inject({
      method: "POST",
      url: "/api/reports/seat-utilization/run",
      headers: hdr("district_admin"),
      payload: { params: { tenantId: "tenant-springfield" } },
    });
    expect(res.statusCode).toBe(429);
    expect(res.json().error).toBe("QUOTA_EXCEEDED");
  });
});
