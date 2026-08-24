/**
 * District overview benchmark (perf workstream).
 *
 * Runs the REAL route (auth wall + reader + envelope assembly + serializer)
 * against the ministry-scale fixture seeded by seed-district-scale.mts and
 * reports:
 *   - p50/p95/p99 end-to-end latency over N sequential requests with the
 *     coalescer's fresh window DISABLED (every request pays the full eight
 *     statements — the honest worst case);
 *   - the same with the production fresh window (coalesced steady state);
 *   - SQL statements per request (counted at the pool);
 *   - reconciliation of the response against direct SQL controls;
 *   - EXPLAIN ANALYZE plans for the two heaviest aggregates (learners,
 *     SPED roll-up), written to docs/perf/.
 *
 * Usage: DATABASE_URL=... npx tsx scripts/perf/bench-district-overview.mts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import Fastify from "fastify";
import { createDb, closeDb } from "@aivo/db";
import { sql } from "drizzle-orm";
import { signJWT } from "@aivo/security";
import { createLogger } from "@aivo/observability";
import { registerDistrictOverviewRoutes } from "../../src/routes/district-overview.js";
import { requireEnterpriseActor } from "../../src/lib/namespace-guards.js";
import { createDistrictOverviewReader } from "../../src/lib/district-overview-read.js";
import { createDistrictOverviewSnapshotStore } from "../../src/lib/district-overview-snapshots.js";
import { PERF_TENANT_PREFIX } from "./seed-district-scale.mts";

const RUNS = Number(process.env.BENCH_RUNS || 60);

function percentile(sorted: number[], p: number): number {
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

async function main() {
  const url = process.env.DATABASE_URL!;
  const db = createDb(url);
  // Production-shaped bounded pool: small max + server-side statement cap.
  const boundedPool = createDb(url, { max: 4, connection: { statement_timeout: 4000 } });
  let statementCount = 0;
  const countingPool = {
    execute: (q: any) => {
      statementCount += 1;
      return boundedPool.execute(q);
    },
  };

  // Newest perf tenant (the seed timestamps names; fresh tenant per run).
  const t: any = await db.execute(
    sql`SELECT id FROM tenants WHERE name LIKE ${PERF_TENANT_PREFIX + "%"} ORDER BY name DESC LIMIT 1`,
  );
  const tenantId: string | undefined = (t.rows ?? t)[0]?.id;
  if (!tenantId) throw new Error("perf tenant missing — run seed-district-scale.mts first");

  const log = createLogger("bench");
  const uncoalesced = createDistrictOverviewReader({
    db: countingPool,
    log,
    snapshots: createDistrictOverviewSnapshotStore({ db, log }),
    freshWindowMs: 0,
  });
  const app = Fastify();
  await app.register(async (ent: any) => {
    ent.addHook("preHandler", requireEnterpriseActor);
    registerDistrictOverviewRoutes(ent, db, { reader: uncoalesced });
  });
  await app.ready();

  const token = await signJWT({
    sub: "00000000-0000-4000-8000-00000000b3nc".replace("b3nc", "0001"),
    role: "DISTRICT_ADMIN",
    email: "bench@perf.local",
    tenantId,
  } as any);
  const headers = { authorization: `Bearer ${token}` };
  const target = `/admin/districts/${tenantId}/overview?period=90d`;

  // Warm-up (plan caches, pool connections).
  for (let i = 0; i < 3; i++) await app.inject({ method: "GET", url: target, headers });

  // ── Uncoalesced: every request pays the full read ────────────────────────
  statementCount = 0;
  const latencies: number[] = [];
  let lastBody: any = null;
  for (let i = 0; i < RUNS; i++) {
    const started = process.hrtime.bigint();
    const res = await app.inject({ method: "GET", url: target, headers });
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    if (res.statusCode !== 200) throw new Error(`bench request failed: ${res.statusCode} ${res.body.slice(0, 300)}`);
    latencies.push(ms);
    lastBody = res.json();
  }
  const perRequest = statementCount / RUNS;
  latencies.sort((a, b) => a - b);

  // ── Coalesced steady state (production fresh window) ─────────────────────
  const coalesced = createDistrictOverviewReader({
    db: boundedPool,
    log,
    snapshots: createDistrictOverviewSnapshotStore({ db, log }),
    freshWindowMs: 15000,
  });
  const app2 = Fastify();
  await app2.register(async (ent: any) => {
    ent.addHook("preHandler", requireEnterpriseActor);
    registerDistrictOverviewRoutes(ent, db, { reader: coalesced });
  });
  await app2.ready();
  await app2.inject({ method: "GET", url: target, headers });
  const coalescedLat: number[] = [];
  for (let i = 0; i < RUNS; i++) {
    const started = process.hrtime.bigint();
    const res = await app2.inject({ method: "GET", url: target, headers });
    if (res.statusCode !== 200) throw new Error(`coalesced bench failed: ${res.statusCode}`);
    coalescedLat.push(Number(process.hrtime.bigint() - started) / 1e6);
  }
  coalescedLat.sort((a, b) => a - b);

  // ── Reconciliation against direct SQL controls ───────────────────────────
  const controls: any = await db.execute(sql`
    SELECT
      (SELECT count(*)::int FROM learners WHERE tenant_id = ${tenantId}) AS learners,
      (SELECT count(*)::int FROM schools WHERE tenant_id = ${tenantId}) AS schools,
      (SELECT count(*)::int FROM iep_goals g JOIN learners l ON l.id = g.learner_id
        WHERE l.tenant_id = ${tenantId} AND g.status = 'active') AS active_goals`);
  const c = (controls.rows ?? controls)[0];
  const mismatches: string[] = [];
  if (lastBody.learners.total !== Number(c.learners)) mismatches.push(`learners ${lastBody.learners.total} != ${c.learners}`);
  if (lastBody.schools.total !== Number(c.schools)) mismatches.push(`schools ${lastBody.schools.total} != ${c.schools}`);
  if (lastBody.spedSummary.activeIepGoals !== Number(c.active_goals)) mismatches.push(`goals ${lastBody.spedSummary.activeIepGoals} != ${c.active_goals}`);
  const slicesSum =
    lastBody.learnersBySchool.slices.reduce((a: number, s: any) => a + s.learners, 0);
  if (slicesSum !== lastBody.learnersBySchool.total) mismatches.push(`bySchool slices ${slicesSum} != ${lastBody.learnersBySchool.total}`);

  // ── Query plans for the two heaviest aggregates ──────────────────────────
  const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000).toISOString();
  const planLearners: any = await db.execute(sql`
    EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
    WITH per_school AS (
      SELECT school_id, count(*)::int AS learners,
             count(*) FILTER (WHERE created_at >= ${thirtyDaysAgo}::timestamp)::int AS delta30
      FROM learners WHERE tenant_id = ${tenantId} GROUP BY school_id
    ),
    ranked AS (
      SELECT school_id, learners, row_number() OVER (ORDER BY learners DESC, school_id ASC) AS rn
      FROM per_school WHERE school_id IS NOT NULL
    )
    SELECT
      (SELECT coalesce(sum(learners),0)::int FROM per_school),
      (SELECT coalesce(sum(delta30),0)::int FROM per_school),
      (SELECT count(*)::int FROM ranked WHERE rn > 5)`);
  const planSped: any = await db.execute(sql`
    EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
    WITH tl AS (SELECT id, school_id FROM learners WHERE tenant_id = ${tenantId})
    SELECT tl.school_id, grouping(tl.school_id) AS is_total, count(*)::int
    FROM iep_goals g JOIN tl ON tl.id = g.learner_id
    WHERE g.status = 'active'
    GROUP BY GROUPING SETS ((tl.school_id), ())`);
  const planText = (rows: any) =>
    ((rows.rows ?? rows) as any[]).map((r) => r["QUERY PLAN"] ?? Object.values(r)[0]).join("\n");

  const report = `# District overview benchmark — ${new Date().toISOString()}

## Environment (measure before you believe)
- Dataset: ${c.schools} schools, ${c.learners} learners, 365d trend, 39k IEP profiles,
  26k goals (active subset ${c.active_goals}), 8k caseload, 6k interventions, 600 activity rows.
- Runner: this repository's dev container (shared-CPU sandbox, local
  PostgreSQL ${(await pgVersion(db))}, default config, same-host client).
  This is NOT a production-equivalent database profile — treat the numbers
  as an upper-bound sanity check of the architecture (index-only scans,
  bounded rows, ≤8 statements), not as a production SLO claim.
- Requests: ${RUNS} sequential app.inject() calls through the REAL route
  (auth + eight aggregates + serializer), coalescing disabled, then ${RUNS}
  with the production 15s fresh window.

## Latency — full read every request (fresh window disabled)
| percentile | ms |
| --- | --- |
| p50 | ${percentile(latencies, 50).toFixed(1)} |
| p95 | ${percentile(latencies, 95).toFixed(1)} |
| p99 | ${percentile(latencies, 99).toFixed(1)} |
| max | ${latencies[latencies.length - 1].toFixed(1)} |

## Latency — coalesced steady state (15s fresh window)
| percentile | ms |
| --- | --- |
| p50 | ${percentile(coalescedLat, 50).toFixed(1)} |
| p95 | ${percentile(coalescedLat, 95).toFixed(1)} |
| p99 | ${percentile(coalescedLat, 99).toFixed(1)} |

## Statement budget
- SQL statements per uncoalesced request: **${perRequest.toFixed(2)}** (target ≤ 8)

## Reconciliation vs direct SQL controls
${mismatches.length === 0 ? "- ALL COUNTS RECONCILE (learners total, schools total, active IEP goals, by-school slice sum)." : mismatches.map((m) => `- MISMATCH: ${m}`).join("\n")}

## Query plan — learners aggregate (R2 core)
\`\`\`
${planText(planLearners)}
\`\`\`

## Query plan — SPED goals GROUPING SETS (R7 core)
\`\`\`
${planText(planSped)}
\`\`\`
`;

  const outDir = path.resolve(process.cwd(), "../../docs/perf");
  mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, "district-overview-benchmark.md");
  writeFileSync(outPath, report);
  console.log(report);
  console.log(`[bench] written to ${outPath}`);
  if (mismatches.length > 0) process.exitCode = 1;

  await app.close();
  await app2.close();
  await closeDb(db);
  await closeDb(boundedPool);
}

async function pgVersion(db: any): Promise<string> {
  const v: any = await db.execute(sql`SHOW server_version`);
  return String((v.rows ?? v)[0]?.server_version ?? "unknown");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
