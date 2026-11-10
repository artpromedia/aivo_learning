/**
 * Packet A6 — policy-checked export jobs, both surfaces, end to end through
 * the real routes (in-memory job store, local-fs artifact storage under a
 * temp dir, drizzle stubbed with table-keyed fixture rows like
 * internal-reports.test.ts):
 *
 *   create   → policy re-derived server-side (role, reference, reason,
 *              VERIFIED step-up), queued → generating → ready with a real
 *              CSV artifact, or failed 'generator_unavailable' — never a
 *              fake file
 *   estimate → real count for table-backed datasets, 422 generator_unavailable otherwise
 *   cancel/retry → status-gated lifecycle
 *   download-sign → expiring token; the public download appends { at, by }
 *
 * Pure-logic units (CSV, field selection, role mapping, wire status) run
 * without any app.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import { registerEnterpriseAuthHook } from "@aivo/enterprise-core";
import { signJWT } from "@aivo/security";
import { adminAuditLog, learners, tenants, users } from "@aivo/db";
import { buildApp } from "../server.js";
import {
  jobToWire,
  platformPolicyRole,
  registerExportJobRoutes,
  selectExportFields,
  toCsv,
} from "../routes/export-jobs.js";
import {
  clearExportJobStoreForTest,
  exportJobStore,
  type ExportJobRecord,
} from "../services/export-job-store.js";

const TENANT = "11111111-1111-4111-8111-111111111111";
const OTHER_TENANT = "22222222-2222-4222-8222-222222222222";

const DA = { "x-actor-id": "da-1", "x-actor-role": "district_admin", "x-tenant-id": TENANT };
const DA_OTHER = {
  "x-actor-id": "da-2",
  "x-actor-role": "district_admin",
  "x-tenant-id": OTHER_TENANT,
};
const SA = { "x-actor-id": "sa-1", "x-actor-role": "school_admin", "x-tenant-id": TENANT };
const TEACHER = { "x-actor-id": "t-1", "x-actor-role": "teacher", "x-tenant-id": TENANT };
const PA = { "x-actor-id": "op-1", "x-actor-role": "platform_admin", "x-tenant-id": TENANT };

const STAFF_ROWS = [
  {
    name: "Ada Staff",
    email: "ada@district.org",
    role: "TEACHER",
    schoolId: "school-1",
    lastLoginAt: new Date("2026-01-02T00:00:00.000Z"),
    mfaEnabled: true,
  },
  {
    name: 'Bob "B" Admin',
    email: "bob@district.org",
    role: "SCHOOL_ADMIN",
    schoolId: null,
    lastLoginAt: null,
    mfaEnabled: false,
  },
];
const LEARNER_ROWS = [
  {
    name: "Lea Learner",
    schoolId: "school-1",
    gradeLevel: "3",
    schoolingMode: "in_school",
    createdAt: new Date("2026-02-01T00:00:00.000Z"),
  },
];
const TENANT_ROWS = [
  {
    id: TENANT,
    name: "Springfield USD",
    type: "B2B_DISTRICT",
    licensingTier: "B2B_SEAT_LICENSED",
    seatLimit: 500,
    status: "active",
    createdAt: new Date("2025-06-01T00:00:00.000Z"),
  },
];
const AUDIT_ROWS = [
  {
    actorEmail: "da@district.org",
    action: "seat_grant",
    resourceType: "seat",
    resourceId: "seat-9",
    tenantId: TENANT,
    createdAt: new Date("2026-03-01T00:00:00.000Z"),
  },
];

/** Table-keyed drizzle stub (internal-reports.test.ts convention). A `{ n }`
 *  projection resolves the row count so estimates go through the same path. */
function fakeDb(opts: { countOverride?: number; countFails?: boolean } = {}) {
  const byTable = new Map<unknown, any[]>([
    [users, STAFF_ROWS],
    [learners, LEARNER_ROWS],
    [tenants, TENANT_ROWS],
    [adminAuditLog, AUDIT_ROWS],
  ]);
  return {
    select(projection?: Record<string, unknown>) {
      const q: any = {
        _rows: [] as any[],
        from(table: unknown) {
          q._rows = byTable.get(table) ?? [];
          return q;
        },
        where() {
          return q;
        },
        orderBy() {
          return q;
        },
        limit() {
          return q;
        },
        then(resolve: any, reject: any) {
          if (opts.countFails && projection && "n" in projection) {
            return Promise.reject(new Error("count source down")).then(resolve, reject);
          }
          const rows =
            projection && "n" in projection
              ? [{ n: opts.countOverride ?? q._rows.length }]
              : q._rows;
          return Promise.resolve(rows).then(resolve, reject);
        },
      };
      return q;
    },
  };
}

async function makeApp(db: unknown): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  registerEnterpriseAuthHook(app, {
    sourceService: "data-governance-svc",
    skipPaths: ["/api/governance/exports/download"],
  });
  registerExportJobRoutes(app as any, db);
  await app.ready();
  return app;
}

async function waitForStatus(
  id: string,
  statuses: string[],
  timeoutMs = 3000,
): Promise<ExportJobRecord> {
  const t0 = Date.now();
  for (;;) {
    const job = await exportJobStore.getById(id);
    if (job && statuses.includes(job.status)) return job;
    if (Date.now() - t0 > timeoutMs) {
      throw new Error(`timed out waiting for ${statuses.join("|")}; status=${job?.status}`);
    }
    await new Promise((r) => setTimeout(r, 10));
  }
}

let tmpDir: string;
let stepUp: string;
let stepUpWrongScope: string;
let stubIdentity: FastifyInstance | undefined;

beforeAll(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "export-jobs-"));
  process.env.DGOV_EXPORT_LOCAL_DIR = tmpDir;
  delete process.env.DGOV_EXPORT_S3_BUCKET;

  // Round 9: the export step-up gate now DELEGATES to identity-svc
  // verify-internal (single-use jti + sub + sid + stepUpCtx). Stand up a
  // stub that verifies the token's signature + step_up family + exact
  // scope — enough for these accept/reject assertions; the real binding is
  // covered by identity-svc's own suite.
  stubIdentity = Fastify({ logger: false });
  stubIdentity.post("/api/auth/step-up/verify-internal", async (req: any) => {
    const b = (req.body || {}) as { token?: string; scope?: string; callerSub?: string };
    if (!b.token || !b.scope || !b.callerSub) return { valid: false, reason: "missing-fields" };
    let p: any;
    try {
      p = await (await import("@aivo/security")).verifyJWT(b.token, { tokenUse: "exchange" });
    } catch {
      return { valid: false, reason: "invalid-or-expired" };
    }
    if (p?.purpose !== "step-up" || p?.token_use !== "step_up") {
      return { valid: false, reason: "wrong-purpose" };
    }
    if (p?.scope !== b.scope) return { valid: false, reason: "scope-mismatch" };
    return { valid: true, jti: p.jti, scope: p.scope };
  });
  await stubIdentity.listen({ port: 0, host: "127.0.0.1" });
  const addr = stubIdentity.server.address() as { port: number };
  process.env.IDENTITY_SVC_URL = `http://127.0.0.1:${addr.port}`;
  process.env.INTERNAL_SERVICE_KEY = process.env.INTERNAL_SERVICE_KEY || "aivo-internal-dev-key";
  stepUp = await signJWT({
    sub: "da-1",
    tenantId: TENANT,
    role: "DISTRICT_ADMIN",
    purpose: "step-up",
        token_use: "step_up",
    scope: "data:export",
  } as any);
  stepUpWrongScope = await signJWT({
    sub: "da-1",
    tenantId: TENANT,
    role: "DISTRICT_ADMIN",
    purpose: "step-up",
        token_use: "step_up",
    scope: "config:update",
  } as any);
});
afterAll(async () => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
  await stubIdentity?.close();
});
beforeEach(() => {
  clearExportJobStoreForTest();
});

// ── Pure logic (always runs, no app, no db) ─────────────────────────────────

describe("csv + policy helpers", () => {
  it("toCsv escapes quotes, commas and newlines and terminates lines with CRLF", () => {
    const csv = toCsv(["a", "b"], [['x "quoted"', "1,2"], ["plain", "line\nbreak"]]);
    expect(csv).toBe('a,b\r\n"x ""quoted""","1,2"\r\nplain,"line\nbreak"\r\n');
  });

  it("selectExportFields intersects with honest keys and strips removed fields", () => {
    expect(selectExportFields(["email", "ssnClass", "bogus"], ["name", "email"], ["ssnClass"])).toEqual([
      "email",
    ]);
    // Empty intersection falls back to every allowed key, never to nothing.
    expect(selectExportFields([], ["name", "email"], [])).toEqual(["name", "email"]);
    expect(selectExportFields(["bogus"], ["name"], [])).toEqual(["name"]);
  });

  it("platformPolicyRole maps the JWT role families and refuses the rest", () => {
    expect(platformPolicyRole("platform_admin")).toBe("super");
    expect(platformPolicyRole("PLATFORM_ADMIN")).toBe("super");
    expect(platformPolicyRole("SECURITY")).toBe("security");
    expect(platformPolicyRole("FINANCE")).toBe("finance");
    expect(platformPolicyRole("SUPPORT")).toBe("support");
    expect(platformPolicyRole("district_admin")).toBeNull();
    expect(platformPolicyRole(null)).toBeNull();
  });

  it("jobToWire maps awaiting_review and past-expiry ready to the wire statuses", async () => {
    const held = await exportJobStore.create({
      surface: "customer",
      dataset: "org.learners",
      tenantId: TENANT,
      requestedBy: "da-1",
      requestedByRole: "district_admin",
      scopeSummary: "Springfield USD",
      fields: [],
      filters: "",
      reason: "board request",
      reference: null,
      status: "awaiting_review",
      policyFlagged: true,
    });
    expect(jobToWire(held).status).toBe("awaiting-review");
    const stale = await exportJobStore.update(held.id, {
      status: "ready",
      expiresAt: new Date(Date.now() - 1000),
    });
    expect(jobToWire(stale!).status).toBe("expired");
  });
});

// ── Customer surface ────────────────────────────────────────────────────────

describe("customer surface /api/governance/org/exports", () => {
  it("requires an authenticated exporter role", async () => {
    const app = await makeApp(fakeDb());
    expect((await app.inject({ method: "GET", url: "/api/governance/org/exports" })).statusCode).toBe(
      401,
    );
    const asTeacher = await app.inject({
      method: "GET",
      url: "/api/governance/org/exports",
      headers: TEACHER,
    });
    expect(asTeacher.statusCode).toBe(403);
    await app.close();
  });

  it("validates dataset, role policy, reason and reference on create", async () => {
    const app = await makeApp(fakeDb());
    const post = (headers: Record<string, string>, payload: unknown) =>
      app.inject({ method: "POST", url: "/api/governance/org/exports", headers, payload: payload as any });

    expect((await post(DA, { dataset: "org.bogus", reason: "long enough" })).statusCode).toBe(400);
    // school_admin may not request the district-only dataset; platform
    // datasets are off-surface for everyone here.
    const wrongRole = await post(SA, { dataset: "org.learners", reason: "long enough" });
    expect(wrongRole.statusCode).toBe(403);
    expect(wrongRole.json().error).toBe("dataset not permitted for role");
    expect((await post(DA, { dataset: "platform.tenants", reason: "long enough" })).statusCode).toBe(403);
    expect((await post(DA, { dataset: "org.staff", reason: "abc" })).statusCode).toBe(400);
    // org.audit requires a ticket reference.
    const noRef = await post(DA, { dataset: "org.audit", reason: "incident review" });
    expect(noRef.statusCode).toBe(400);
    await app.close();
  });

  it("demands a VERIFIED data:export step-up for step-up datasets", async () => {
    const app = await makeApp(fakeDb());
    const payload = { dataset: "org.learners", fields: [], filters: "", reason: "board request" };
    const missing = await app.inject({
      method: "POST",
      url: "/api/governance/org/exports",
      headers: DA,
      payload,
    });
    expect(missing.statusCode).toBe(401);
    expect(missing.json().error).toBe("step_up_required");

    for (const bad of ["not-a-jwt", stepUpWrongScope]) {
      const res = await app.inject({
        method: "POST",
        url: "/api/governance/org/exports",
        headers: { ...DA, "x-step-up-token": bad },
        payload,
      });
      expect(res.statusCode).toBe(401);
    }
    const ok = await app.inject({
      method: "POST",
      url: "/api/governance/org/exports",
      headers: { ...DA, "x-step-up-token": stepUp },
      payload,
    });
    expect(ok.statusCode).toBe(201);
    await app.close();
  });

  it("generates a real CSV from db rows: ready status, row count, checksum, artifact bytes", async () => {
    const app = await makeApp(fakeDb());
    const created = await app.inject({
      method: "POST",
      url: "/api/governance/org/exports",
      headers: DA,
      payload: {
        dataset: "org.staff",
        fields: ["name", "email", "authSecrets", "nope"],
        filters: "",
        reason: "staff roster for the board",
        reference: null,
      },
    });
    expect(created.statusCode).toBe(201);
    const { id } = created.json() as { id: string };
    const job = await waitForStatus(id, ["ready", "failed"]);
    expect(job.status).toBe("ready");
    expect(job.rowCount).toBe(2);
    expect(job.errorClass).toBeNull();
    expect(job.expiresAt).toBeTruthy();

    const bytes = fs.readFileSync(job.storageRef as string);
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(job.checksum);
    expect(job.sizeBytes).toBe(bytes.length);
    // Requested fields intersected with the honest columns — the policy
    // field and the unknown key are gone, header included.
    expect(bytes.toString("utf8")).toBe(
      'name,email\r\nAda Staff,ada@district.org\r\n"Bob ""B"" Admin",bob@district.org\r\n',
    );

    const list = await app.inject({ method: "GET", url: "/api/governance/org/exports", headers: DA });
    const wire = (list.json() as { jobs: any[] }).jobs;
    expect(wire).toHaveLength(1);
    expect(wire[0]).toMatchObject({
      id,
      dataset: "org.staff",
      status: "ready",
      requestedBy: "da-1",
      scopeSummary: "Springfield USD",
      rowCount: 2,
      downloads: [],
    });
    await app.close();
  });

  it("estimate returns a real count for table-backed datasets and 422 otherwise", async () => {
    const app = await makeApp(fakeDb());
    const staff = await app.inject({
      method: "POST",
      url: "/api/governance/org/exports/estimate",
      headers: DA,
      payload: { dataset: "org.staff", fields: [], filters: "" },
    });
    expect(staff.json()).toEqual({ rows: 2 });
    const school = await app.inject({
      method: "POST",
      url: "/api/governance/org/exports/estimate",
      headers: SA,
      payload: { dataset: "school.reports", fields: [], filters: "" },
    });
    expect(school.json()).toEqual({ rows: 1 });
    const compliance = await app.inject({
      method: "POST",
      url: "/api/governance/org/exports/estimate",
      headers: DA,
      payload: { dataset: "org.compliance", fields: [], filters: "" },
    });
    expect(compliance.statusCode).toBe(422);
    expect(compliance.json().error).toBe("generator_unavailable");
    await app.close();
  });

  it("holds over-threshold estimates in awaiting_review without generating", async () => {
    const app = await makeApp(fakeDb({ countOverride: 60_001 }));
    const created = await app.inject({
      method: "POST",
      url: "/api/governance/org/exports",
      headers: { ...DA, "x-step-up-token": stepUp },
      payload: { dataset: "org.learners", fields: [], filters: "", reason: "annual archive" },
    });
    expect(created.statusCode).toBe(201);
    const { id } = created.json() as { id: string };
    await new Promise((r) => setTimeout(r, 50));
    const job = await exportJobStore.getById(id);
    expect(job?.status).toBe("awaiting_review");
    expect(job?.policyFlagged).toBe(true);
    expect(job?.storageRef).toBeNull();
    const list = await app.inject({ method: "GET", url: "/api/governance/org/exports", headers: DA });
    expect((list.json() as { jobs: any[] }).jobs[0].status).toBe("awaiting-review");
    await app.close();
  });

  it("fails closed into awaiting_review when the row estimate cannot be computed (PD-04)", async () => {
    const app = await makeApp(fakeDb({ countFails: true }));
    const created = await app.inject({
      method: "POST",
      url: "/api/governance/org/exports",
      headers: { ...DA, "x-step-up-token": stepUp },
      payload: { dataset: "org.learners", fields: [], filters: "", reason: "annual archive" },
    });
    expect(created.statusCode).toBe(201);
    const { id } = created.json() as { id: string };
    await new Promise((r) => setTimeout(r, 50));
    const job = await exportJobStore.getById(id);
    expect(job?.status).toBe("awaiting_review");
    expect(job?.policyFlagged).toBe(true);
    expect(job?.storageRef).toBeNull();
    await app.close();
  });

  it("fails honestly with generator_unavailable and retry re-runs the generator", async () => {
    const app = await makeApp(fakeDb());
    // org.compliance has no honest source table — the job must fail, not
    // invent rows.
    const created = await app.inject({
      method: "POST",
      url: "/api/governance/org/exports",
      headers: DA,
      payload: { dataset: "org.compliance", fields: [], filters: "", reason: "audit binder" },
    });
    const { id } = created.json() as { id: string };
    const failed = await waitForStatus(id, ["ready", "failed"]);
    expect(failed.status).toBe("failed");
    expect(failed.errorClass).toBe("generator_unavailable");

    const retried = await app.inject({
      method: "POST",
      url: `/api/governance/org/exports/${id}/retry`,
      headers: DA,
    });
    expect(retried.json()).toEqual({ ok: true });
    const again = await waitForStatus(id, ["ready", "failed"]);
    expect(again.status).toBe("failed");
    expect(again.errorClass).toBe("generator_unavailable");
    await app.close();
  });

  it("gates cancel/retry on status and pins every action to the tenant", async () => {
    const app = await makeApp(fakeDb());
    const queued = await exportJobStore.create({
      surface: "customer",
      dataset: "org.staff",
      tenantId: TENANT,
      requestedBy: "da-1",
      requestedByRole: "district_admin",
      scopeSummary: "Springfield USD",
      fields: [],
      filters: "",
      reason: "roster snapshot",
      reference: null,
    });
    // Another tenant's admin neither sees nor touches the job.
    const foreign = await app.inject({
      method: "POST",
      url: `/api/governance/org/exports/${queued.id}/cancel`,
      headers: DA_OTHER,
    });
    expect(foreign.statusCode).toBe(404);
    const foreignList = await app.inject({
      method: "GET",
      url: "/api/governance/org/exports",
      headers: DA_OTHER,
    });
    expect((foreignList.json() as { jobs: any[] }).jobs).toHaveLength(0);

    const cancelled = await app.inject({
      method: "POST",
      url: `/api/governance/org/exports/${queued.id}/cancel`,
      headers: DA,
    });
    expect(cancelled.json()).toEqual({ ok: true });
    expect((await exportJobStore.getById(queued.id))?.status).toBe("cancelled");
    // Terminal jobs cannot be cancelled or retried.
    expect(
      (
        await app.inject({
          method: "POST",
          url: `/api/governance/org/exports/${queued.id}/cancel`,
          headers: DA,
        })
      ).statusCode,
    ).toBe(400);
    expect(
      (
        await app.inject({
          method: "POST",
          url: `/api/governance/org/exports/${queued.id}/retry`,
          headers: DA,
        })
      ).statusCode,
    ).toBe(400);
    expect(
      (
        await app.inject({
          method: "POST",
          url: "/api/governance/org/exports/nope/cancel",
          headers: DA,
        })
      ).statusCode,
    ).toBe(404);
    await app.close();
  });

  it("download-sign mints an expiring link; each download appends { at, by } and is token-gated", async () => {
    const app = await makeApp(fakeDb());
    const created = await app.inject({
      method: "POST",
      url: "/api/governance/org/exports",
      headers: DA,
      payload: { dataset: "org.staff", fields: ["name"], filters: "", reason: "roster snapshot" },
    });
    const { id } = created.json() as { id: string };
    const ready = await waitForStatus(id, ["ready", "failed"]);
    expect(ready.status).toBe("ready");

    // Not-ready jobs cannot be signed.
    const held = await exportJobStore.create({
      surface: "customer",
      dataset: "org.staff",
      tenantId: TENANT,
      requestedBy: "da-1",
      requestedByRole: "district_admin",
      scopeSummary: "Springfield USD",
      fields: [],
      filters: "",
      reason: "roster snapshot",
      reference: null,
    });
    expect(
      (
        await app.inject({
          method: "POST",
          url: `/api/governance/org/exports/${held.id}/download-sign`,
          headers: DA,
        })
      ).statusCode,
    ).toBe(400);

    const signed = await app.inject({
      method: "POST",
      url: `/api/governance/org/exports/${id}/download-sign`,
      headers: DA,
    });
    expect(signed.statusCode).toBe(200);
    const { url } = signed.json() as { url: string };
    expect(url).toMatch(/^\/api\/governance\/exports\/download\?job=.+&token=[0-9a-f]{64}$/);

    // Public route: token authenticates, no session required.
    const dl = await app.inject({ method: "GET", url });
    expect(dl.statusCode).toBe(200);
    expect(dl.headers["content-type"]).toContain("text/csv");
    expect(dl.headers["content-disposition"]).toContain("attachment");
    expect(createHash("sha256").update(dl.rawPayload).digest("hex")).toBe(ready.checksum);

    // Not single-use — but every download appends and names the signer.
    const dl2 = await app.inject({ method: "GET", url });
    expect(dl2.statusCode).toBe(200);
    const after = await exportJobStore.getById(id);
    expect(after?.downloads.filter((d) => !d.pending)).toEqual([
      { at: expect.any(String), by: "da-1" },
      { at: expect.any(String), by: "da-1" },
    ]);
    const list = await app.inject({ method: "GET", url: "/api/governance/org/exports", headers: DA });
    expect((list.json() as { jobs: any[] }).jobs.find((j) => j.id === id).downloads).toHaveLength(2);

    // Wrong token, missing params, expired link.
    expect(
      (await app.inject({ method: "GET", url: url.replace(/token=[0-9a-f]+/, `token=${"0".repeat(64)}`) }))
        .statusCode,
    ).toBe(403);
    expect(
      (await app.inject({ method: "GET", url: "/api/governance/exports/download" })).statusCode,
    ).toBe(400);
    await exportJobStore.update(id, { downloadExpiresAt: new Date(Date.now() - 1000) });
    expect((await app.inject({ method: "GET", url })).statusCode).toBe(403);
    await app.close();
  });
});

// ── Platform surface ────────────────────────────────────────────────────────

describe("platform surface /api/governance/exports", () => {
  it("refuses customer roles", async () => {
    const app = await makeApp(fakeDb());
    const res = await app.inject({ method: "GET", url: "/api/governance/exports", headers: DA });
    expect(res.statusCode).toBe(403);
    await app.close();
  });

  it("platform_admin maps to 'super' and exports platform.tenants with step-up", async () => {
    const app = await makeApp(fakeDb());
    const noStepUp = await app.inject({
      method: "POST",
      url: "/api/governance/exports",
      headers: PA,
      payload: { dataset: "platform.tenants", fields: [], filters: "", reason: "board deck" },
    });
    expect(noStepUp.statusCode).toBe(401);

    const created = await app.inject({
      method: "POST",
      url: "/api/governance/exports",
      headers: { ...PA, "x-step-up-token": stepUp },
      payload: { dataset: "platform.tenants", fields: ["name", "plan"], filters: "", reason: "board deck" },
    });
    expect(created.statusCode).toBe(201);
    const { id } = created.json() as { id: string };
    const job = await waitForStatus(id, ["ready", "failed"]);
    expect(job.status).toBe("ready");
    expect(job.rowCount).toBe(1);
    expect(job.tenantId).toBeNull();
    expect(job.scopeSummary).toBe("Platform · all tenants");
    expect(fs.readFileSync(job.storageRef as string, "utf8")).toBe(
      "name,plan\r\nSpringfield USD,B2B_SEAT_LICENSED\r\n",
    );
    const list = await app.inject({ method: "GET", url: "/api/governance/exports", headers: PA });
    expect((list.json() as { jobs: any[] }).jobs[0].id).toBe(id);
    await app.close();
  });

  it("platform.operators requires a ticket reference", async () => {
    const app = await makeApp(fakeDb());
    const res = await app.inject({
      method: "POST",
      url: "/api/governance/exports",
      headers: { ...PA, "x-step-up-token": stepUp },
      payload: { dataset: "platform.operators", fields: [], filters: "", reason: "access review" },
    });
    expect(res.statusCode).toBe(400);
    await app.close();
  });

  it("datasets without an honest source fail the job and 422 the estimate", async () => {
    const app = await makeApp(fakeDb());
    const created = await app.inject({
      method: "POST",
      url: "/api/governance/exports",
      headers: { ...PA, "x-step-up-token": stepUp },
      payload: {
        dataset: "platform.learners",
        fields: [],
        filters: "",
        reason: "legal discovery",
        reference: "LEGAL-4411",
      },
    });
    expect(created.statusCode).toBe(201);
    const job = await waitForStatus((created.json() as { id: string }).id, ["ready", "failed"]);
    expect(job.status).toBe("failed");
    expect(job.errorClass).toBe("generator_unavailable");

    const estimate = await app.inject({
      method: "POST",
      url: "/api/governance/exports/estimate",
      headers: PA,
      payload: { dataset: "platform.learners", fields: [], filters: "" },
    });
    expect(estimate.statusCode).toBe(422);
    const audit = await app.inject({
      method: "POST",
      url: "/api/governance/exports/estimate",
      headers: PA,
      payload: { dataset: "platform.audit", fields: [], filters: "" },
    });
    expect(audit.json()).toEqual({ rows: 1 });
    await app.close();
  });
});

// ── Full buildApp wiring ────────────────────────────────────────────────────

describe("buildApp wiring", () => {
  it("registers both surfaces, exempts the download route from auth, and fails without a db honestly", async () => {
    const app = await buildApp({ db: null });
    await app.ready();
    const created = await app.inject({
      method: "POST",
      url: "/api/governance/org/exports",
      headers: DA,
      payload: { dataset: "org.staff", fields: [], filters: "", reason: "roster snapshot" },
    });
    expect(created.statusCode).toBe(201);
    const job = await waitForStatus((created.json() as { id: string }).id, ["ready", "failed"]);
    // No db ⇒ no honest source ⇒ failed, never an invented file.
    expect(job.status).toBe("failed");
    expect(job.errorClass).toBe("generator_unavailable");
    // scope summary falls back to the pinned tenant id — still honest.
    expect(job.scopeSummary).toBe(TENANT);

    // Auth-exempt download path reaches the handler (400, not 401).
    const dl = await app.inject({ method: "GET", url: "/api/governance/exports/download" });
    expect(dl.statusCode).toBe(400);
    // The authenticated surfaces still 401 without a session.
    expect((await app.inject({ method: "GET", url: "/api/governance/exports" })).statusCode).toBe(401);
    await app.close();
  });
});
