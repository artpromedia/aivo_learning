/**
 * Deployment device signal with provenance (addendum C6).
 *
 * Device enrollments are owned by apps/web (`devices`, apps/web migration
 * 0009 and later) in the web app's own database. admin-svc already reaches
 * that database read-only for Focus Ops (lib/web-focus-projections.ts,
 * WEB_DATABASE_URL). This reader counts the TENANT's devices there:
 *
 *   - scope is the tenant, never the campus — the web `devices` table has no
 *     school column, so a per-school number would be invented;
 *   - counts only (total, seen in the last 7 days, by status); no device
 *     names, serials or assignees cross this surface;
 *   - provenance names the source table, database handle and read time;
 *   - no web database configured, or no `devices` table there →
 *     `{ state: "not_configured", reason }`; a failed read throws (the route
 *     answers 503), never a zero.
 */
import { sql } from "drizzle-orm";
import { webFocusDb } from "../web-focus-projections.js";

export type DeviceSignal =
  | { state: "not_configured"; reason: string }
  | {
      state: "available";
      scope: "tenant";
      tenantId: string;
      total: number;
      seenLast7Days: number;
      byStatus: Record<string, number>;
      lastSeenAt: string | null;
      provenance: { source: string; database: "WEB_DATABASE_URL"; readAt: string; note: string };
    };

export type DeviceSignalReader = (tenantId: string) => Promise<DeviceSignal>;

const rowsOf = (r: unknown): Array<Record<string, unknown>> =>
  Array.isArray(r) ? (r as Array<Record<string, unknown>>) : ((r as { rows?: Array<Record<string, unknown>> })?.rows ?? []);

/** Count one tenant's devices in a web database handle (exported for tests). */
export async function readTenantDeviceSignal(webDb: any, tenantId: string, now = new Date()): Promise<DeviceSignal> {
  const [reg] = rowsOf(await webDb.execute(sql`SELECT to_regclass('devices') AS t`));
  if (!reg?.t) {
    return { state: "not_configured", reason: "The web database has no devices table (apps/web migration 0009 not applied)." };
  }
  const rows = rowsOf(
    await webDb.execute(sql`
      SELECT status, count(*)::int AS n,
             count(*) FILTER (WHERE last_seen_at >= ${new Date(now.getTime() - 7 * 86_400_000).toISOString()}::timestamptz)::int AS seen7,
             to_char(max(last_seen_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS last_seen
      FROM devices WHERE tenant_id = ${tenantId}
      GROUP BY status
    `),
  );
  const byStatus: Record<string, number> = {};
  let total = 0;
  let seen = 0;
  let lastSeenAt: string | null = null;
  for (const r of rows) {
    const n = Number(r.n ?? 0);
    byStatus[String(r.status)] = n;
    total += n;
    seen += Number(r.seen7 ?? 0);
    const ls = r.last_seen ? String(r.last_seen) : null;
    if (ls && (!lastSeenAt || ls > lastSeenAt)) lastSeenAt = ls;
  }
  return {
    state: "available",
    scope: "tenant",
    tenantId,
    total,
    seenLast7Days: seen,
    byStatus,
    lastSeenAt,
    provenance: {
      source: "apps/web devices (read-only)",
      database: "WEB_DATABASE_URL",
      readAt: now.toISOString(),
      note: "Tenant-wide: web device rows carry no school id, so this is not a per-campus count.",
    },
  };
}

/** Default reader over the shared Focus Ops web handle. */
export const defaultDeviceSignalReader: DeviceSignalReader = async (tenantId) => {
  const webDb = webFocusDb();
  if (!webDb) {
    return { state: "not_configured", reason: "WEB_DATABASE_URL is not configured for admin-svc; device enrollments are unreadable here." };
  }
  return readTenantDeviceSignal(webDb, tenantId);
};
