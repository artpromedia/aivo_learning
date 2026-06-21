import { sql } from "drizzle-orm";
import { ok, fail } from "@/server/core/http";
import { getMetrics } from "@/server/core/observability";
import { getCacheStats } from "@/server/core/cache";
import { getDb } from "@/server/db/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const startedAt = Date.now();

/**
 * Liveness + readiness probe (unauthenticated — synthetic monitors hit this). Verifies DB
 * connectivity (migrations applied on connect) and returns a metrics snapshot. No PII.
 */
export async function GET() {
  try {
    const db = await getDb();
    await db.execute(sql`select 1`);
    return ok({ status: "ok", db: "ok", uptimeMs: Date.now() - startedAt, metrics: getMetrics(), cache: getCacheStats(), time: new Date().toISOString() });
  } catch (err) {
    return fail("UNHEALTHY", err instanceof Error ? err.message : "db unreachable", 503);
  }
}
