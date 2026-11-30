import { sql } from "drizzle-orm";
import { ok, fail } from "@/server/core/http";
import { getMetrics, getMarketingCollectorMetrics, getSafetyEscalationHandoffMetrics } from "@/server/core/observability";
import { getIepMetrics } from "@/server/services/iep/metrics";
import { getCacheStats } from "@/server/core/cache";
import { getDb } from "@/server/db/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const startedAt = Date.now();

/** Running build's commit (apps/web/Dockerfile runner: ARG GIT_COMMIT → ENV GIT_SHA).
 *  `null` outside image builds (local dev) — consumers must treat null as
 *  "identity unknown", never as a match. */
const gitSha = process.env.GIT_SHA || null;

/**
 * Liveness + readiness probe (unauthenticated — synthetic monitors hit this). Verifies DB
 * connectivity (migrations applied on connect) and returns a metrics snapshot. No PII.
 * `sha` binds the response to the exact deployed commit so the staging journey-evidence
 * gate can prove it exercised the digest it certified.
 */
export async function GET() {
  try {
    const db = await getDb();
    await db.execute(sql`select 1`);
    return ok({ status: "ok", db: "ok", sha: gitSha, uptimeMs: Date.now() - startedAt, metrics: getMetrics(), marketingCollector: getMarketingCollectorMetrics(), safetyEscalationHandoff: getSafetyEscalationHandoffMetrics(), iep: getIepMetrics(), cache: getCacheStats(), time: new Date().toISOString() });
  } catch (err) {
    // Probes only surface the status code, not the body — without this log a
    // 503ing pod gives operators zero signal about WHY (e.g. which migration
    // failed during the on-connect run).
    console.error("[health] UNHEALTHY:", err instanceof Error ? (err.stack ?? err.message) : err);
    return fail("UNHEALTHY", err instanceof Error ? err.message : "db unreachable", 503);
  }
}
