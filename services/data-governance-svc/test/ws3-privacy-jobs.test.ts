/**
 * C6 (WS3) — GET /api/governance/execution/jobs as a permission-scoped
 * GLOBAL cursor list:
 *
 *   - without tenantId an active PLATFORM_ADMIN pages every tenant's jobs;
 *     pages are disjoint and exhaustive and a job created mid-paging never
 *     appears (snapshot pin); each read writes one audit row;
 *   - with tenantId the read stays tenant-scoped;
 *   - non-platform roles get a typed 403; malformed params typed 400s;
 *   - a connection on which row security would hide other tenants' rows
 *     refuses the global read (503) instead of answering an empty list
 *     (scripted-db test; runs without a database).
 *
 * Skipped without DATABASE_URL.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import Fastify from "fastify";
import { sql } from "drizzle-orm";
import { createDb, tenants, users } from "@aivo/db";
import { initKeys, signJWT } from "@aivo/security";
import { registerEnterpriseAuthHook } from "@aivo/enterprise-core";
import { registerPrivacyExecutionRoutes } from "../src/routes/privacy-execution.js";

const db = process.env.DATABASE_URL ? createDb(process.env.DATABASE_URL) : null;
after(async () => {
  await (db as any)?.$client?.end?.();
});

function capture(name: string, status: number, body: unknown) {
  const dir = process.env.WS3_FIXTURE_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/${name}.json`, JSON.stringify({ status, body }, null, 2));
}
const rows = (r: any): any[] => (Array.isArray(r) ? r : r.rows);

test("WS3: global privacy-job list — scoped, paged, audited, fail-closed", { skip: !db }, async () => {
  await initKeys();
  const [t1, t2] = await db!
    .insert(tenants)
    .values([
      { name: "WS3 jobs A", type: "B2C_FAMILY" },
      { name: "WS3 jobs B", type: "B2C_FAMILY" },
    ])
    .returning();
  const [op, reviewer, teacher] = await db!
    .insert(users)
    .values([
      { tenantId: t1.id, name: "WS3 Op", role: "PLATFORM_ADMIN" },
      { tenantId: t1.id, name: "WS3 Reviewer", role: "PLATFORM_ADMIN" },
      { tenantId: t1.id, name: "WS3 Teacher", role: "TEACHER" },
    ])
    .returning();
  const [policy] = rows(
    await db!.execute(
      sql`INSERT INTO privacy_execution_policies(version,manifest_json,manifest_hash,proposed_by,approved_by,approved_at) VALUES(${randomUUID()},'{"classes":[],"externalOwners":[]}'::jsonb,${"0".repeat(64)},${op.id}::uuid,${reviewer.id}::uuid,now()) RETURNING id`,
    ),
  );
  const mine: string[] = [];
  const insertJob = async (tenantId: string, i: number) => {
    const [row] = rows(
      await db!.execute(
        sql`INSERT INTO privacy_execution_jobs(tenant_id,subject_id,operation,policy_id,requested_by,operation_hash,request_hash,status,plan_json,created_at) VALUES(${tenantId}::uuid,${randomUUID()}::uuid,'erase',${policy.id}::uuid,${op.id}::uuid,${randomUUID().replace(/-/g, "")},${"r".repeat(64)},'planned','{}'::jsonb,now() - (${i} * interval '1 millisecond')) RETURNING id`,
      ),
    );
    return row.id as string;
  };
  for (let i = 0; i < 7; i++) mine.push(await insertJob(i % 2 === 0 ? t1.id : t2.id, 60_000 + i));

  const sid = randomUUID();
  const auth = async (user: any) => ({
    authorization: `Bearer ${await signJWT({ sub: user.id, role: user.role, tenantId: t1.id, sid })}`,
  });
  const app = Fastify();
  registerEnterpriseAuthHook(app, { sourceService: "data-governance-svc" });
  registerPrivacyExecutionRoutes(app, db);
  const auditCount = async () =>
    Number(rows(await db!.execute(sql`SELECT count(*)::int AS n FROM audit_events WHERE event_type='privacy.execution.jobs.read' AND user_id=${op.id}::uuid`))[0].n);
  try {
    const h = await auth(op);
    // ── global pages ──────────────────────────────────────────────────────
    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    const auditsBefore = await auditCount();
    let lateId: string | null = null;
    do {
      const res = await app.inject({
        url: `/api/governance/execution/jobs?limit=5${cursor ? `&cursor=${cursor}` : ""}`,
        headers: h,
      });
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json();
      if (pages === 0) {
        capture("privacy-jobs-global.200", res.statusCode, { ...body, jobs: body.jobs.slice(0, 2) });
        assert.deepEqual(body.scope, { kind: "global" });
        lateId = await insertJob(t2.id, -5_000); // created after the snapshot
      }
      assert.ok(body.readAt);
      seen.push(...body.jobs.map((j: any) => j.id));
      cursor = body.nextCursor;
      pages += 1;
    } while (cursor && pages < 1000);
    assert.equal(new Set(seen).size, seen.length, "pages are disjoint");
    for (const id of mine) assert.ok(seen.includes(id), `job ${id} listed exactly once`);
    assert.ok(!seen.includes(lateId!), "a job created mid-paging never shifts into the run");
    const tenantsSeen = new Set<string>();
    const all = await app.inject({ url: `/api/governance/execution/jobs?limit=100`, headers: h });
    for (const j of all.json().jobs) tenantsSeen.add(j.tenantId);
    assert.ok(tenantsSeen.has(t1.id) && tenantsSeen.has(t2.id), "global spans tenants");
    assert.equal(await auditCount(), auditsBefore + pages + 1, "every read is audited");

    // ── tenant-scoped read is unchanged ───────────────────────────────────
    const scoped = await app.inject({ url: `/api/governance/execution/jobs?tenantId=${t2.id}`, headers: h });
    assert.equal(scoped.statusCode, 200);
    assert.deepEqual(scoped.json().scope, { kind: "tenant", tenantId: t2.id });
    assert.ok(scoped.json().jobs.every((j: any) => j.tenantId === t2.id));
    // 3 seeded for t2; the "late" job is dated 5 s ahead, past this snapshot too.
    assert.equal(scoped.json().jobs.length, 3);

    // ── typed denials / validation ────────────────────────────────────────
    const denied = await app.inject({ url: "/api/governance/execution/jobs", headers: await auth(teacher) });
    assert.equal(denied.statusCode, 403);
    assert.equal(denied.json().code, "platform_admin_required");
    capture("privacy-jobs-global.403", denied.statusCode, denied.json());
    for (const [q, code] of [
      ["?tenantId=nope", "invalid_tenant_id"],
      ["?status=bogus", "invalid_status"],
      ["?limit=0", "invalid_limit"],
      ["?cursor=%25%25", "invalid_cursor"],
    ] as const) {
      const r = await app.inject({ url: `/api/governance/execution/jobs${q}`, headers: h });
      assert.equal(r.statusCode, 400, q);
      assert.equal(r.json().code, code, q);
    }
  } finally {
    await app.close();
  }
});

/**
 * Row-security guard, driven by a scripted db: the operator check passes,
 * then row_security_active() reports that this connection is scoped by RLS.
 * A real RLS runtime role is not usable here because users is itself
 * row-secured (the operator check would 403 first), so the guard is
 * exercised directly. Runs without DATABASE_URL.
 */
test("WS3: a row-security-scoped connection refuses the global list (503)", async () => {
  await initKeys();
  const operatorId = randomUUID();
  const executed: string[] = [];
  const text = (q: any) => JSON.stringify(q?.queryChunks ?? q);
  const fakeDb = {
    async execute(q: any) {
      executed.push(text(q));
      return [{ "?column?": 1 }]; // the active-operator check
    },
    async transaction(fn: (tx: any) => Promise<unknown>) {
      return fn({
        async execute(q: any) {
          const t = text(q);
          executed.push(t);
          if (t.includes("row_security_active")) return [{ active: true }];
          throw new Error(`unexpected query in a refused global read: ${t}`);
        },
      });
    },
  };
  const app = Fastify();
  registerEnterpriseAuthHook(app, { sourceService: "data-governance-svc" });
  registerPrivacyExecutionRoutes(app, fakeDb);
  try {
    const res = await app.inject({
      url: "/api/governance/execution/jobs",
      headers: {
        authorization: `Bearer ${await signJWT({ sub: operatorId, role: "PLATFORM_ADMIN", tenantId: randomUUID(), sid: randomUUID() })}`,
      },
    });
    assert.equal(res.statusCode, 503, res.body);
    assert.equal(res.json().code, "temporarily_unavailable");
    assert.equal(res.json().reason, "global_read_not_permitted_on_connection");
    assert.equal(res.json().jobs, undefined, "never an empty list");
    assert.ok(!executed.some((q) => q.includes("FROM privacy_execution_jobs")), "no job rows were read");
    capture("privacy-jobs-global.503", res.statusCode, res.json());
  } finally {
    await app.close();
  }
});
