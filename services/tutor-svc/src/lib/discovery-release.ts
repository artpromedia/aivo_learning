/**
 * The discovery release gate for tutor-svc's learner learning surfaces.
 *
 * Owner decision: a learner has no access to learning until discovery is
 * complete, and the Homework Helper (and the K lessons) stay behind
 * discovery exactly like learning-svc's lesson shell and lesson studio.
 *
 * The gate is the SQL function `discovery_brain_gate(tenant, learner)`
 * (packages/db/drizzle/0433_discovery_brain_release.sql), read the same way
 * learning-svc reads it (services/learning-svc/src/services/discovery-release.ts):
 *
 *   managed  — the learner has a discovery_brain_registry row (a learner
 *              going through discovery), or is not a learner of the tenant;
 *   active_revision_id — non-null only for a parent-approved discovery
 *              profile with an approved brain and current consent.
 *
 * A managed learner without an active revision is answered
 * 409 { error: "discovery_review_required", state: "missing_brain" } — the
 * same body learning-svc sends — before any model call, recognition,
 * persistence, meter charge, XP/progress write or idempotent replay. A
 * learner with no registry row (an existing learner) is not managed and is
 * never held here.
 *
 * Fail closed: a gate that cannot be read (database error, a malformed row)
 * serves nothing and answers the typed, retryable 503
 * `discovery_release_unavailable`. tutor-svc has no safe error handler, so
 * a thrown driver error would otherwise reach the client as a 500 with the
 * failed statement in its message.
 */
import { eq, sql, type SQL } from "drizzle-orm";
import type { FastifyReply } from "fastify";
import { learners } from "@aivo/db";
import { createLogger } from "@aivo/observability";

const log = createLogger("tutor-svc.discovery-release");
const LEARNER_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface DiscoveryRelease {
  managed: boolean;
  active_revision_id: string | null;
  active_profile_version: number | null;
  brain_id: string | null;
}

type DiscoveryReader = { execute(query: SQL): PromiseLike<unknown> };

/** One read of `discovery_brain_gate`; throws when the row is missing or malformed. */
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

/** The body every held learning surface answers (learning-svc's, verbatim). */
export const DISCOVERY_REVIEW_REQUIRED = { error: "discovery_review_required", state: "missing_brain" } as const;

/** The fail-closed body when the gate cannot be read. */
export const DISCOVERY_RELEASE_UNAVAILABLE = {
  error: "Learning could not be opened right now. Please try again.",
  code: "discovery_release_unavailable",
  retryable: true,
} as const;

export type DiscoveryHold =
  | { status: 409; body: typeof DISCOVERY_REVIEW_REQUIRED }
  | { status: 503; body: typeof DISCOVERY_RELEASE_UNAVAILABLE };

/**
 * The hold for this learner, or null when learning may be served. The
 * tenant is the learner row's own (as every homework route resolves it)
 * when the caller has not already read it.
 */
export async function discoveryHoldFor(db: any, learnerId: string, tenantId?: string | null): Promise<DiscoveryHold | null> {
  // A learner id that is not a uuid names no learner row and no registry row
  // (both key on uuid): a service caller planning for an opaque or synthetic
  // id is not a learner in discovery.
  if (typeof learnerId !== "string" || !LEARNER_UUID_RE.test(learnerId)) return null;
  try {
    let tenant = tenantId ?? null;
    if (!tenant) {
      const [row] = await db.select({ tenantId: learners.tenantId }).from(learners).where(eq(learners.id, learnerId)).limit(1);
      tenant = (row?.tenantId as string | undefined) ?? null;
    }
    if (!tenant) {
      // No learner row to read the tenant from. The learner is in discovery
      // only if a registry row names them (the registry references learners
      // ON DELETE CASCADE; the lesson_sessions release trigger asks the same
      // question). A registry row whose learner cannot be read is held.
      const result = await db.execute(sql`SELECT 1 AS registered FROM discovery_brain_registry WHERE learner_id = ${learnerId}::uuid LIMIT 1`);
      const rows = Array.isArray(result) ? result :
        result && typeof result === "object" && "rows" in result && Array.isArray(result.rows) ? result.rows : null;
      if (!rows) throw new Error("Discovery registry unavailable");
      return rows.length > 0 ? { status: 409, body: DISCOVERY_REVIEW_REQUIRED } : null;
    }
    const release = await readDiscoveryRelease(db, tenant, learnerId);
    return release.managed && !release.active_revision_id ? { status: 409, body: DISCOVERY_REVIEW_REQUIRED } : null;
  } catch (err) {
    // Codes only: a driver error's message carries the bound learner/tenant ids.
    log.error("discovery release gate unavailable", {
      err_name: (err as { name?: unknown })?.name,
      err_code: (err as { code?: unknown })?.code,
    });
    return { status: 503, body: DISCOVERY_RELEASE_UNAVAILABLE };
  }
}

/**
 * Sends the hold and returns true when this learner may not be served
 * learning; returns false (nothing sent) when the route may go on.
 */
export async function holdUntilDiscoveryReleased(db: any, reply: FastifyReply, learnerId: string, tenantId?: string | null): Promise<boolean> {
  const hold = await discoveryHoldFor(db, learnerId, tenantId);
  if (!hold) return false;
  reply.code(hold.status).send(hold.body);
  return true;
}
