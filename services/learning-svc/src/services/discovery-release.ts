import { sql, type SQL } from "drizzle-orm";
import type { FastifyReply } from "fastify";
import { learningRouteLog } from "../lib/route-log.js";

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

export function sessionMatchesRelease(release: DiscoveryRelease, row: { sessionData: unknown; profileRevisionId?: string | null }): boolean {
  if (!release.managed) return true;
  const data = row.sessionData as { format?: string; studio?: unknown; lessonShell?: { governingProfileRevisionId?: string } } | null;
  const revision = data?.format === "LESSON_STUDIO_V1" && data.studio
    ? row.profileRevisionId
    : data?.lessonShell?.governingProfileRevisionId;
  return release.active_revision_id !== null && revision === release.active_revision_id;
}

/* ------------------------- Learner surface hold ------------------------- */
//
// Owner decision: a learner has no access to learning until discovery is
// complete. The lesson shell and the lesson studio read the release above
// themselves; every other learner learning surface (the math surface, the
// item bank serve, holiday items, projects, offline packages, the scratch
// pad, classroom join, entry checks, enrichment, the learning path and the
// lesson-shell satellites) asks `holdUntilDiscoveryReleased` right after
// authorization and before anything is generated, scored, replayed or
// written. A managed learner (a discovery_brain_registry row) without an
// approved revision is answered the lesson shell's body; a learner with no
// registry row is never held here.

/** The body every held learning surface answers (the lesson shell's, verbatim). */
export const DISCOVERY_REVIEW_REQUIRED_BODY = { error: "discovery_review_required", state: "missing_brain" } as const;

/** The fail-closed body when the gate cannot be read (tutor-svc's, verbatim). */
export const DISCOVERY_RELEASE_UNAVAILABLE_BODY = {
  error: "Learning could not be opened right now. Please try again.",
  code: "discovery_release_unavailable",
  retryable: true,
} as const;

export type DiscoveryHold =
  | { status: 409; body: typeof DISCOVERY_REVIEW_REQUIRED_BODY }
  | { status: 503; body: typeof DISCOVERY_RELEASE_UNAVAILABLE_BODY };

/**
 * The hold for this learner in this tenant, or null when learning may be
 * served. Fails closed: a gate that cannot be read (database error, a
 * malformed row) is the typed, retryable 503 — never a 500 carrying the
 * failed statement, never a served surface.
 */
export async function discoveryHoldFor(db: DiscoveryReader, tenantId: string, learnerId: string): Promise<DiscoveryHold | null> {
  try {
    const release = await readDiscoveryRelease(db, tenantId, learnerId);
    return release.managed && !release.active_revision_id ? { status: 409, body: DISCOVERY_REVIEW_REQUIRED_BODY } : null;
  } catch (err) {
    // Codes only: a driver error's message carries the bound learner/tenant ids.
    learningRouteLog.logger.error(
      {
        event: "learning.discovery_release_unavailable",
        err_name: (err as { name?: unknown })?.name,
        err_code: (err as { code?: unknown })?.code,
      },
      "discovery release gate unavailable",
    );
    return { status: 503, body: DISCOVERY_RELEASE_UNAVAILABLE_BODY };
  }
}

/**
 * Sends the hold and returns true when this learner may not be served
 * learning; returns false (nothing sent) when the route may go on.
 */
export async function holdUntilDiscoveryReleased(db: DiscoveryReader, reply: FastifyReply, tenantId: string, learnerId: string): Promise<boolean> {
  const hold = await discoveryHoldFor(db, tenantId, learnerId);
  if (!hold) return false;
  reply.code(hold.status).send(hold.body);
  return true;
}
