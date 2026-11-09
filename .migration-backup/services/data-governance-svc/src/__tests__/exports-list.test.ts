/**
 * Addendum C6 "Exports": cursor + status/dataset filters on the export list
 * (GET /api/governance/exports and the customer twin).
 *
 *  - `status` uses the WIRE vocabulary: "expired" includes a ready job past
 *    its expiry and "ready" excludes it — exactly what jobToWire shows;
 *  - keyset pages are disjoint and exhaustive, newest first, including rows
 *    that share a millisecond;
 *  - `jobs` is unchanged; `nextCursor`, `filters`, `readAt` are additive;
 *  - malformed input is 422; a store failure is 503, never an empty queue;
 *  - the Postgres store applies the same rules (DATABASE_URL suites only).
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import { registerEnterpriseAuthHook } from "@aivo/enterprise-core";
import { registerExportJobRoutes } from "../routes/export-jobs.js";
import {
  clearExportJobStoreForTest,
  exportJobStore,
  initExportJobStoreFromDb,
  type ExportJobRecord,
} from "../services/export-job-store.js";

const TENANT = "00000000-0000-4000-8000-0000000e0001";
const PA = { "x-actor-id": "op-1", "x-actor-role": "platform_admin", "x-tenant-id": TENANT };
const ROUTE = "/api/governance/exports";

async function makeApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  registerEnterpriseAuthHook(app, { sourceService: "data-governance-svc", skipPaths: ["/api/governance/exports/download"] });
  registerExportJobRoutes(app as any, {});
  await app.ready();
  return app;
}

const base = (dataset: string) => ({
  surface: "platform" as const,
  dataset,
  tenantId: null,
  requestedBy: "op-1",
  requestedByRole: "platform_admin",
  scopeSummary: "all tenants",
  fields: [],
  filters: "",
  reason: "ops review",
  reference: null,
});

/** Six jobs: two share a createdAt millisecond; one ready job is past expiry. */
async function seed(): Promise<ExportJobRecord[]> {
  const t0 = Date.parse("2026-11-01T10:00:00.000Z");
  const plan: Array<{ dataset: string; status: ExportJobRecord["status"]; at: number; expiresAt?: Date | null }> = [
    { dataset: "platform.tenants", status: "queued", at: t0 },
    { dataset: "platform.tenants", status: "ready", at: t0 + 1000, expiresAt: new Date(Date.now() + 3_600_000) },
    { dataset: "platform.audit", status: "ready", at: t0 + 2000, expiresAt: new Date(Date.now() - 3_600_000) },
    { dataset: "platform.audit", status: "expired", at: t0 + 3000 },
    { dataset: "platform.tenants", status: "awaiting_review", at: t0 + 4000 },
    { dataset: "platform.audit", status: "failed", at: t0 + 4000 },
  ];
  const out: ExportJobRecord[] = [];
  for (const p of plan) {
    const job = await exportJobStore.create({ ...base(p.dataset), status: p.status });
    const updated = await exportJobStore.update(job.id, { createdAt: new Date(p.at), expiresAt: p.expiresAt ?? null });
    out.push(updated!);
  }
  return out;
}

async function allPages(app: FastifyInstance, qs: string, limit: number) {
  const ids: string[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < 20; i += 1) {
    const res = await app.inject({
      method: "GET",
      url: `${ROUTE}?limit=${limit}${qs}${cursor ? `&cursor=${cursor}` : ""}`,
      headers: PA,
    });
    expect(res.statusCode, res.body).toBe(200);
    const body = res.json() as { jobs: { id: string }[]; nextCursor: string | null; readAt: string };
    expect(typeof body.readAt).toBe("string");
    ids.push(...body.jobs.map((j) => j.id));
    cursor = body.nextCursor;
    if (!cursor) break;
  }
  return ids;
}

describe("export list: filters and cursor (in-memory store)", () => {
  beforeEach(() => clearExportJobStoreForTest());

  it("filters by WIRE status: expired includes a stale ready job, ready excludes it", async () => {
    const jobs = await seed();
    const app = await makeApp();
    const ids = (qs: string) => app.inject({ method: "GET", url: `${ROUTE}?${qs}`, headers: PA }).then((r) => (r.json() as any).jobs.map((j: any) => j.id));
    expect(await ids("status=expired")).toEqual([jobs[3].id, jobs[2].id]);
    expect(await ids("status=ready")).toEqual([jobs[1].id]);
    expect(await ids("status=awaiting-review")).toEqual([jobs[4].id]);
    expect(await ids("status=queued,failed")).toEqual([jobs[5].id, jobs[0].id]);
    expect(await ids("dataset=platform.audit")).toEqual([jobs[5].id, jobs[3].id, jobs[2].id]);
    expect(await ids("dataset=platform.audit&status=expired")).toEqual([jobs[3].id, jobs[2].id]);
    const wire = (await app.inject({ method: "GET", url: `${ROUTE}?status=expired`, headers: PA })).json() as any;
    expect(wire.jobs.every((j: any) => j.status === "expired")).toBe(true);
    expect(wire.filters).toEqual({ status: ["expired"], dataset: null });
    await app.close();
  });

  it("cursor pages are disjoint and exhaustive, newest first, across a shared millisecond", async () => {
    const jobs = await seed();
    const app = await makeApp();
    const paged = await allPages(app, "", 2);
    const full = (await app.inject({ method: "GET", url: ROUTE, headers: PA })).json() as any;
    expect(paged).toEqual(full.jobs.map((j: any) => j.id));
    expect(new Set(paged).size).toBe(jobs.length);
    expect(full.nextCursor).toBeNull();
    await app.close();
  });

  it("validation is 422; a store failure is 503, never an empty queue", async () => {
    const app = await makeApp();
    for (const qs of ["limit=0", "limit=101", "limit=x", "cursor=%%%", "status=done", "status=,", "dataset=a%20b"]) {
      const res = await app.inject({ method: "GET", url: `${ROUTE}?${qs}`, headers: PA });
      expect(res.statusCode, qs).toBe(422);
    }
    const original = exportJobStore.list;
    exportJobStore.list = async () => {
      throw new Error("db down");
    };
    try {
      const res = await app.inject({ method: "GET", url: ROUTE, headers: PA });
      expect(res.statusCode).toBe(503);
      expect((res.json() as any).code).toBe("temporarily_unavailable");
      expect((res.json() as any).jobs).toBeUndefined();
    } finally {
      exportJobStore.list = original;
    }
    await app.close();
  });
});

const url = process.env.DATABASE_URL;

describe.skipIf(!url)("export list: the Postgres store applies the same rules", () => {
  const created: string[] = [];
  let db: any;

  afterAll(async () => {
    if (db && created.length) {
      const { exportJobs } = await import("@aivo/db");
      const { inArray } = await import("drizzle-orm");
      await db.delete(exportJobs).where(inArray(exportJobs.id, created));
    }
    clearExportJobStoreForTest();
  });

  it("wire-status filters, dataset filter and ms-precision keyset paging", async () => {
    const { createDb } = await import("@aivo/db");
    db = createDb(url!);
    initExportJobStoreFromDb(db);
    // A dataset unique to this run isolates it from other rows in the table.
    const run = `ws.${Date.now().toString(36)}`;
    const jobs: ExportJobRecord[] = [];
    for (const [status, expiresAt] of [
      ["queued", null],
      ["ready", new Date(Date.now() + 3_600_000)],
      ["ready", new Date(Date.now() - 3_600_000)],
      ["expired", null],
      ["awaiting_review", null],
    ] as const) {
      const job = await exportJobStore.create({ ...base(run), status });
      created.push(job.id);
      await exportJobStore.update(job.id, { expiresAt });
      jobs.push(job);
    }
    // Three rows share one millisecond but differ in microseconds — the case a
    // JS-Date cursor would skip or repeat without millisecond truncation.
    const { sql } = await import("drizzle-orm");
    await db.execute(sql`UPDATE export_jobs SET created_at = '2026-11-01 10:00:00.123456' WHERE id = ${jobs[0].id}`);
    await db.execute(sql`UPDATE export_jobs SET created_at = '2026-11-01 10:00:00.123789' WHERE id = ${jobs[1].id}`);
    await db.execute(sql`UPDATE export_jobs SET created_at = '2026-11-01 10:00:00.123001' WHERE id = ${jobs[2].id}`);

    const list = (f: Partial<Parameters<typeof exportJobStore.list>[0]>) =>
      exportJobStore.list({ surface: "platform", dataset: run, ...f }).then((r) => r.map((j) => j.id).sort());

    expect(await list({ statuses: ["expired"] })).toEqual([jobs[2].id, jobs[3].id].sort());
    expect(await list({ statuses: ["ready"] })).toEqual([jobs[1].id]);
    expect(await list({ statuses: ["awaiting-review"] })).toEqual([jobs[4].id]);
    expect(await list({})).toEqual(jobs.map((j) => j.id).sort());

    const app = await makeApp();
    const paged = await allPages(app, `&dataset=${run}`, 2);
    expect(new Set(paged).size).toBe(jobs.length);
    expect([...paged].sort()).toEqual(jobs.map((j) => j.id).sort());
    await app.close();
  });
});
