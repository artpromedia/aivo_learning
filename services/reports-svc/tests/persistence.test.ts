/**
 * DrizzleReportsRepository — real-Postgres persistence tests.
 *
 * Provisions a scratch database on the local Postgres (dropped afterwards),
 * applies migration 0158_reports_persistence.sql, and exercises:
 *   - restart survival (rows visible from a fresh repository/pool),
 *   - optimistic locking (second writer at a stale version → 409-style error),
 *   - atomic quota increments under concurrency across two "replicas",
 *   - result-cache expiry through the engine,
 *   - schedule round-trip across instances,
 *   - full API restart survival (run → new app over a fresh pool → download).
 *
 * Skips (loudly) when no Postgres is reachable at REPORTS_TEST_PG_URL /
 * postgres://postgres:testpw@127.0.0.1:5432/postgres.
 */
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, closeDb } from "@aivo/db";
import { buildApp } from "../src/index.js";
import { DrizzleReportsRepository } from "../src/db-repository.js";
import { OptimisticLockError } from "../src/repository.js";
import { runId, scheduleId, type ReportRun, type ReportSchedule } from "../src/domain.js";
import { executeRun, prepareRun } from "../src/runners/engine.js";
import { tenantGrowth } from "../src/registry/platform.reports.js";

const ADMIN_URL =
  process.env.REPORTS_TEST_PG_URL ?? "postgres://postgres:testpw@127.0.0.1:5432/postgres";
const SCRATCH_DB = `reports_svc_test_${process.pid}_${Math.floor(Math.random() * 1e6)}`;
const SCRATCH_URL = ADMIN_URL.replace(/\/[^/]*$/, `/${SCRATCH_DB}`);

type AnyDb = ReturnType<typeof createDb>;
const rawExec = (db: AnyDb, text: string) =>
  (db as unknown as { $client: { unsafe: (q: string) => Promise<unknown> } }).$client.unsafe(text);

async function pgAvailable(): Promise<boolean> {
  const db = createDb(ADMIN_URL);
  try {
    await rawExec(db, "select 1");
    return true;
  } catch {
    return false;
  } finally {
    await closeDb(db);
  }
}

const PG_UP = await pgAvailable();
if (!PG_UP) {
  // eslint-disable-next-line no-console
  console.warn(`[reports-svc persistence.test] Postgres not reachable at ${ADMIN_URL} — skipping`);
}

const MIGRATION = fileURLToPath(
  new URL("../../../packages/db/drizzle/0158_reports_persistence.sql", import.meta.url),
);
// 0376 adds the role-report export columns the drizzle schema now inserts
// (default values). Its privacy-fence trigger needs the fence function from
// the full migration chain, which this scratch database does not apply.
const EXPORT_COLUMNS_MIGRATION = fileURLToPath(
  new URL("../../../packages/db/drizzle/0376_role_report_exports.sql", import.meta.url),
);

function freshRun(overrides: Partial<ReportRun> = {}): ReportRun {
  return {
    id: runId(),
    reportId: "tenant-growth",
    tenantId: "tenant-springfield",
    format: "csv",
    params: { sinceDays: 30 },
    status: "running",
    rowCount: null,
    error: null,
    lineage: null,
    cacheKey: "k".repeat(64),
    cached: false,
    requestedBy: "admin-1",
    createdAt: new Date().toISOString(),
    completedAt: null,
    artifactRef: null,
    artifactChecksum: null,
    artifactContentType: null,
    artifactExtension: null,
    version: 1,
    ...overrides,
  };
}

describe.runIf(PG_UP)("DrizzleReportsRepository (real Postgres)", () => {
  let dbA: AnyDb;
  let dbB: AnyDb;
  let repoA: DrizzleReportsRepository;
  let repoB: DrizzleReportsRepository;

  beforeAll(async () => {
    const admin = createDb(ADMIN_URL);
    await rawExec(admin, `DROP DATABASE IF EXISTS ${SCRATCH_DB} WITH (FORCE)`);
    await rawExec(admin, `CREATE DATABASE ${SCRATCH_DB}`);
    await closeDb(admin);

    dbA = createDb(SCRATCH_URL);
    for (const stmt of [MIGRATION, EXPORT_COLUMNS_MIGRATION]
      .flatMap((file) => fs.readFileSync(file, "utf8").split("--> statement-breakpoint"))
      .map((s) => s.trim())
      .filter((s) => Boolean(s) && !s.includes("aivo_privacy_erasure_fence"))) {
      await rawExec(dbA, stmt);
    }
    // Two pools over the same database ≈ two service replicas.
    dbB = createDb(SCRATCH_URL);
    repoA = new DrizzleReportsRepository(dbA);
    repoB = new DrizzleReportsRepository(dbB);
  }, 30_000);

  afterAll(async () => {
    await closeDb(dbA);
    await closeDb(dbB);
    const admin = createDb(ADMIN_URL);
    await rawExec(admin, `DROP DATABASE IF EXISTS ${SCRATCH_DB} WITH (FORCE)`);
    await closeDb(admin);
  }, 30_000);

  it("survives a restart: a run created by one repository is visible from a fresh one", async () => {
    const run = freshRun();
    await repoA.createRun(run);
    const seen = await repoB.getRun(run.id);
    expect(seen).not.toBeNull();
    expect(seen).toMatchObject({
      id: run.id,
      reportId: run.reportId,
      tenantId: run.tenantId,
      status: "running",
      params: { sinceDays: 30 },
      version: 1,
    });
    const listed = await repoB.listRuns("tenant-springfield");
    expect(listed.map((r) => r.id)).toContain(run.id);
  });

  it("optimistic locking: a stale-version update loses with a 409-style error", async () => {
    const run = freshRun();
    await repoA.createRun(run);

    const winner = await repoA.updateRun(run.id, 1, { status: "succeeded", rowCount: 5 });
    expect(winner.version).toBe(2);

    // Replica B still believes version 1 → must conflict, not overwrite.
    await expect(
      repoB.updateRun(run.id, 1, { status: "failed", error: "stale write" }),
    ).rejects.toBeInstanceOf(OptimisticLockError);
    await expect(repoB.updateRun(run.id, 1, { status: "failed" })).rejects.toMatchObject({
      statusCode: 409,
    });

    // The winner's write is intact.
    const finalRun = await repoB.getRun(run.id);
    expect(finalRun?.status).toBe("succeeded");
    expect(finalRun?.rowCount).toBe(5);
  });

  it("quota: concurrent increments across two replicas never exceed the limit", async () => {
    const day = "2026-07-13";
    const tenant = "tenant-quota-race";
    const limit = 20;
    const attempts = 35;
    const results = await Promise.all(
      Array.from({ length: attempts }, (_, i) =>
        (i % 2 === 0 ? repoA : repoB).incrementQuota(tenant, day, limit),
      ),
    );
    const allowed = results.filter((r) => r.ok);
    expect(allowed.length).toBe(limit);
    // Every allowed increment observed a distinct post-increment count ≤ limit.
    const counts = allowed.map((r) => r.count).sort((a, b) => a - b);
    expect(counts).toEqual(Array.from({ length: limit }, (_, i) => i + 1));
    const usage = await repoB.quotaUsage(tenant, day, limit);
    expect(usage.used).toBe(limit);
    // Denied attempts report the limit as current usage.
    const denied = results.find((r) => !r.ok);
    expect(denied?.count).toBe(limit);
  });

  it("platform (tenant-less) quota rows use the _platform key", async () => {
    const day = "2026-07-14";
    const first = await repoA.incrementQuota(null, day, 10);
    expect(first).toMatchObject({ ok: true, count: 1 });
    const usage = await repoB.quotaUsage(null, day, 10);
    expect(usage.used).toBe(1);
  });

  it("result cache: expired entries are re-run, fresh entries serve cached runs", async () => {
    const t0 = Date.now();
    const input = {
      def: tenantGrowth,
      rawParams: {},
      tenantId: null,
      allowedTenantIds: ["tenant-springfield"],
      callerScope: "platform" as const,
      requestedBy: "p1",
      repo: repoA,
      now: () => t0,
    };
    const prepared = prepareRun(input);
    if (!prepared.ok) throw new Error("prepare failed");

    const first = await executeRun(input, prepared);
    expect(first.status).toBe("succeeded");
    expect(first.cached).toBe(false);

    // Within TTL — served from cache (even from the other replica).
    const withinTtl = { ...input, repo: repoB, now: () => t0 + 1000 };
    const second = await executeRun(withinTtl, prepared);
    expect(second.cached).toBe(true);
    expect(second.rowCount).toBe(first.rowCount);

    // Past TTL — the cache entry has expired; a fresh run executes.
    const pastTtl = { ...input, repo: repoB, now: () => t0 + tenantGrowth.cacheTtl * 1000 + 1 };
    const third = await executeRun(pastTtl, prepared);
    expect(third.cached).toBe(false);
    expect(third.id).not.toBe(first.id);
  });

  it("schedules: upserted by one instance, listed and deleted by another", async () => {
    const schedule: ReportSchedule = {
      id: scheduleId(),
      reportId: "tenant-growth",
      tenantId: "tenant-springfield",
      params: {},
      cron: "0 7 * * 1",
      recipients: ["admin@tenant-springfield.example"],
      format: "csv",
      createdBy: "admin-1",
      createdAt: new Date().toISOString(),
      lastRunAt: null,
    };
    await repoA.upsertSchedule(schedule);
    const listed = await repoB.listSchedules();
    expect(listed.map((s) => s.id)).toContain(schedule.id);

    // Upsert (same id) updates in place instead of duplicating.
    await repoB.upsertSchedule({ ...schedule, cron: "0 8 * * 1" });
    const updated = await repoA.getSchedule(schedule.id);
    expect(updated?.cron).toBe("0 8 * * 1");
    expect((await repoA.listSchedules()).filter((s) => s.id === schedule.id)).toHaveLength(1);

    expect(await repoB.deleteSchedule(schedule.id)).toBe(true);
    expect(await repoA.getSchedule(schedule.id)).toBeNull();
    expect(await repoB.deleteSchedule(schedule.id)).toBe(false);
  });

  it("full API restart survival: run via app A, poll + download via app B (fresh pool)", async () => {
    const hdr = {
      "x-actor-id": "admin-1",
      "x-actor-role": "district_admin",
      "x-tenant-id": "tenant-springfield",
    };
    const appA = await buildApp({ db: dbA });
    const run = await appA.inject({
      method: "POST",
      url: "/api/reports/enrollment-by-school/run",
      headers: hdr,
      payload: { params: { tenantId: "tenant-springfield" }, format: "csv" },
    });
    expect(run.statusCode).toBe(202);
    const { runId: id } = run.json();
    await appA.close();

    // "Restarted" service: a different app instance over a different pool.
    const appB = await buildApp({ db: dbB });
    const status = await appB.inject({
      method: "GET",
      url: `/api/reports/runs/${id}`,
      headers: hdr,
    });
    expect(status.statusCode).toBe(200);
    expect(status.json().status).toBe("succeeded");
    expect(status.json().downloadUrl).toBe(`/api/reports/runs/${id}/download`);

    const dl = await appB.inject({
      method: "GET",
      url: `/api/reports/runs/${id}/download`,
      headers: hdr,
    });
    expect(dl.statusCode).toBe(200);
    expect(dl.headers["content-type"]).toContain("text/csv");
    expect(dl.body).toContain("Springfield Elementary");
    await appB.close();
  });
});
