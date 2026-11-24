import { sql, type SQL } from "drizzle-orm";

export interface DiscoveryRelease {
  managed: boolean;
  active_revision_id: string | null;
  active_profile_version: number | null;
  brain_id: string | null;
}

type DiscoveryReader = { execute(query: SQL): PromiseLike<unknown> };

export async function readDiscoveryRelease(db: DiscoveryReader, tenantId: string, learnerId: string): Promise<DiscoveryRelease> {
  const result = await db.execute(sql`SELECT * FROM discovery_brain_gate(${tenantId}::uuid,${learnerId}::uuid)`);
  const rows = Array.isArray(result) ? result :
    result && typeof result === "object" && "rows" in result && Array.isArray(result.rows) ? result.rows : [];
  const row: Partial<DiscoveryRelease> | undefined = rows[0];
  const nullableId = (value: unknown): value is string | null => value === null || typeof value === "string";
  if (!row || typeof row.managed !== "boolean" || !nullableId(row.active_revision_id) ||
      !nullableId(row.brain_id) || (row.active_profile_version !== null && !Number.isInteger(row.active_profile_version))) {
    throw new Error("Discovery release unavailable");
  }
  return row as DiscoveryRelease;
}

export function sessionMatchesRelease(release: DiscoveryRelease, row: { sessionData: unknown }): boolean {
  if (!release.managed) return true;
  const data = row.sessionData as { lessonShell?: { governingProfileRevisionId?: string } } | null;
  return release.active_revision_id !== null && data?.lessonShell?.governingProfileRevisionId === release.active_revision_id;
}
