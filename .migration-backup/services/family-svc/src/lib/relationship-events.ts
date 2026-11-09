/**
 * Cross-service fan-out for care-team relationship lifecycle changes.
 *
 * When a relationship is suspended, revoked, or reactivated, family-svc
 * publishes to the shared realtime bus (NATS in prod, in-process in dev/CI).
 * Other services (learning-svc, tutor-svc, comms-svc) subscribe to drop the
 * affected user's live channels / caches; the per-request relationship-status
 * gate (only ACCEPTED/ACTIVE rows authorize a read) remains the source of
 * truth, so suspension/revocation takes effect on the very next request even
 * if a subscriber misses the event.
 *
 * Subjects:
 *   learner_relationship.suspended | .revoked | .reactivated   — broadcast
 *   learner_relationship.user.<userId>                          — per-user
 */
import { getRealtimeBus } from "../realtime/bus.js";

export type RelationshipEventKind = "suspended" | "revoked" | "reactivated";

export const RELATIONSHIP_EVENT_PREFIX = "learner_relationship";

export interface RelationshipEvent {
  kind: RelationshipEventKind;
  learnerId: string;
  memberId: string;
  /** The affected user, when the relationship has been accepted by one. */
  userId: string | null;
  role: string;
  reason: string;
  tenantId: string | null;
  at: string;
}

/**
 * Publish a relationship lifecycle event. Best-effort: a bus failure must
 * never break the mutation (the DB status change already committed, and the
 * per-request status gate enforces access regardless).
 */
export async function publishRelationshipEvent(
  ev: Omit<RelationshipEvent, "at"> & { at?: string },
): Promise<void> {
  const payload: RelationshipEvent = { ...ev, at: ev.at ?? new Date().toISOString() };
  try {
    const bus = await getRealtimeBus();
    await bus.publish(`${RELATIONSHIP_EVENT_PREFIX}.${payload.kind}`, payload);
    if (payload.userId) {
      await bus.publish(`${RELATIONSHIP_EVENT_PREFIX}.user.${payload.userId}`, payload);
    }
  } catch {
    /* best-effort */
  }
}
