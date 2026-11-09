/**
 * SIS import idempotency + crash recovery (DB-backed).
 *
 * Proves the atomic, fail-closed enqueue:
 *   - two requests with the same derived key (identical export) resolve to the
 *     SAME job — no untracked duplicate that re-pushes every row;
 *   - an explicit Idempotency-Key dedups likewise;
 *   - recoverStuckSisJobs re-queues jobs whose heartbeat went stale (a runner
 *     that crashed mid-flight).
 *
 * Boots against AIVO_TEST_DATABASE_URL / DATABASE_URL; skips without a DB.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { createDb } from "@aivo/db";
import {
  enqueueSisImportJob,
  recoverStuckSisJobs,
  recoverAndRunStuckSisJobs,
  deriveSisIdempotencyKey,
  type SisImportJobInput,
} from "../src/services/sis-import-job.js";
import type { RosterWriter } from "../src/pipeline/apply.js";

import { dbSuiteDatabaseUrl } from "../src/__tests__/helpers/db-gate.js";
const URL = dbSuiteDatabaseUrl() ?? ""; // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const describeIf = URL ? describe : describe.skip;

const noopScheduler = () => {};

function baseInput(tenantId: string): SisImportJobInput {
  return {
    tenantId,
    vendor: "clever",
    schools: [{ externalId: "s1", name: "School 1" } as any],
    teachers: [],
    students: [{ externalId: "st1", givenName: "A", familyName: "B" } as any],
    classes: [],
    enrollments: [],
    actor: { id: "actor-1", role: "district_admin" },
  };
}

describeIf("SIS import idempotency (real Postgres)", () => {
  let db: ReturnType<typeof createDb>;
  let tenantId = "";

  beforeAll(() => {
    db = createDb(URL);
  });

  afterEach(async () => {
    if (tenantId) {
      await db.execute(sql`DELETE FROM enterprise_sis_import_jobs WHERE district_id = ${tenantId}`);
    }
  });

  afterAll(async () => {
    // createDb pools; let vitest exit.
  });

  it("dedups two identical exports to the same job", async () => {
    tenantId = crypto.randomUUID();
    const input = baseInput(tenantId);
    const first = await enqueueSisImportJob(input, { db, scheduler: noopScheduler });
    const second = await enqueueSisImportJob(input, { db, scheduler: noopScheduler });

    expect(first.deduplicated).toBe(false);
    expect(second.deduplicated).toBe(true);
    expect(second.jobId).toBe(first.jobId);

    const rows = (await db.execute(
      sql`SELECT count(*)::int AS count FROM enterprise_sis_import_jobs WHERE district_id = ${tenantId}`,
    )) as unknown as Array<{ count: number }>;
    expect(rows[0].count).toBe(1); // exactly one job, not a duplicate
  });

  it("dedups on an explicit idempotency key even when payloads differ", async () => {
    tenantId = crypto.randomUUID();
    const key = "req-abc-123";
    const a = await enqueueSisImportJob({ ...baseInput(tenantId), idempotencyKey: key }, { db, scheduler: noopScheduler });
    const b = await enqueueSisImportJob(
      { ...baseInput(tenantId), students: [], idempotencyKey: key },
      { db, scheduler: noopScheduler },
    );
    expect(b.deduplicated).toBe(true);
    expect(b.jobId).toBe(a.jobId);
  });

  it("different tenants with the same key get separate jobs", async () => {
    const t1 = crypto.randomUUID();
    const t2 = crypto.randomUUID();
    tenantId = t1; // cleanup will only clear t1; clear t2 explicitly below
    const key = "shared-key";
    const j1 = await enqueueSisImportJob({ ...baseInput(t1), idempotencyKey: key }, { db, scheduler: noopScheduler });
    const j2 = await enqueueSisImportJob({ ...baseInput(t2), idempotencyKey: key }, { db, scheduler: noopScheduler });
    expect(j2.deduplicated).toBe(false);
    expect(j2.jobId).not.toBe(j1.jobId);
    await db.execute(sql`DELETE FROM enterprise_sis_import_jobs WHERE district_id = ${t2}`);
  });

  it("derives a stable key from identical exports", () => {
    const t = crypto.randomUUID();
    expect(deriveSisIdempotencyKey(baseInput(t))).toBe(deriveSisIdempotencyKey(baseInput(t)));
  });

  it("recovers jobs stuck in running with a stale heartbeat", async () => {
    tenantId = crypto.randomUUID();
    const handle = await enqueueSisImportJob(baseInput(tenantId), { db, scheduler: noopScheduler });
    // Simulate a crashed runner: mark running with an old heartbeat.
    await db.execute(
      sql`UPDATE enterprise_sis_import_jobs SET status='running', heartbeat_at = now() - interval '30 minutes' WHERE id = ${handle.jobId}`,
    );
    const recovered = await recoverStuckSisJobs({ db, staleMs: 5 * 60 * 1000 });
    expect(recovered).toContain(handle.jobId);
    const rows = (await db.execute(
      sql`SELECT status FROM enterprise_sis_import_jobs WHERE id = ${handle.jobId}`,
    )) as unknown as Array<{ status: string }>;
    expect(rows[0].status).toBe("queued");
  });

  it("does NOT recover a freshly heartbeated running job", async () => {
    tenantId = crypto.randomUUID();
    const handle = await enqueueSisImportJob(baseInput(tenantId), { db, scheduler: noopScheduler });
    await db.execute(
      sql`UPDATE enterprise_sis_import_jobs SET status='running', heartbeat_at = now() WHERE id = ${handle.jobId}`,
    );
    const recovered = await recoverStuckSisJobs({ db, staleMs: 5 * 60 * 1000 });
    expect(recovered).not.toContain(handle.jobId);
  });

  it("re-runs a stuck job from its stored payload and marks it succeeded", async () => {
    tenantId = crypto.randomUUID();
    const handle = await enqueueSisImportJob(baseInput(tenantId), { db, scheduler: noopScheduler });
    // Simulate a crash: mark running with a stale heartbeat, still queued work.
    await db.execute(
      sql`UPDATE enterprise_sis_import_jobs SET status='running', heartbeat_at = now() - interval '30 minutes' WHERE id = ${handle.jobId}`,
    );
    // A capturing writer proves the re-run actually pushed rows (from payload).
    const upserts: string[] = [];
    const writer: RosterWriter = {
      async upsert(kind: string, rec: { sourcedId: string }) {
        upserts.push(`${kind}:${rec.sourcedId}`);
      },
    } as RosterWriter;
    const rerun = await recoverAndRunStuckSisJobs({ db, staleMs: 5 * 60 * 1000, writer });
    expect(rerun).toContain(handle.jobId);
    // The stored payload had 1 school + 1 student, so the re-run wrote them.
    expect(upserts.some((u) => u.startsWith("orgs:"))).toBe(true);
    expect(upserts.some((u) => u.startsWith("users:"))).toBe(true);
    const rows = (await db.execute(
      sql`SELECT status FROM enterprise_sis_import_jobs WHERE id = ${handle.jobId}`,
    )) as unknown as Array<{ status: string }>;
    expect(rows[0].status).toBe("succeeded");
  });
});
