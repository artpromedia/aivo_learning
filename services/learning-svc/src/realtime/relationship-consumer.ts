/**
 * Consumer side of the care-team revocation fan-out.
 *
 * family-svc publishes `learner_relationship.{suspended,revoked}` to the shared
 * realtime bus when a caregiver / teacher / therapist / co-parent loses access
 * to a learner. This service subscribes and immediately drops that user's live
 * channels for the affected learner (here: the parent/care-team co-view SSE
 * stream), so a revoked member's real-time access ends at once rather than only
 * on their next HTTP request (the per-request status gate remains the backstop).
 *
 * The registry maps userId → live channels (each tagged with its learnerId so a
 * per-learner revocation only drops the matching stream, not the member's other
 * learners). Reactivation needs no action — the next request re-authorizes.
 */
import type { RealtimeBus, Unsubscribe } from "./bus.js";

interface LiveChannel {
  learnerId: string | null;
  drop: () => void;
}

const registry = new Map<string, Set<LiveChannel>>();

/** Subjects that revoke live access (suspend retains the seat but blocks access). */
export const REVOCATION_SUBJECTS = [
  "learner_relationship.suspended",
  "learner_relationship.revoked",
] as const;

/**
 * Register a live channel for `userId` (optionally scoped to `learnerId`).
 * Returns an unregister function to call when the channel closes normally.
 */
export function registerLiveChannel(
  userId: string | null | undefined,
  learnerId: string | null,
  drop: () => void,
): () => void {
  if (!userId) return () => {};
  let set = registry.get(userId);
  if (!set) {
    set = new Set();
    registry.set(userId, set);
  }
  const channel: LiveChannel = { learnerId, drop };
  set.add(channel);
  return () => {
    const s = registry.get(userId);
    if (!s) return;
    s.delete(channel);
    if (s.size === 0) registry.delete(userId);
  };
}

/**
 * Drop all live channels for `userId`. When `learnerId` is provided, only
 * channels for that learner (or learner-agnostic channels) are dropped.
 * Returns the number of channels dropped.
 */
export function dropLiveChannelsForUser(userId: string, learnerId?: string | null): number {
  const set = registry.get(userId);
  if (!set) return 0;
  let dropped = 0;
  for (const channel of Array.from(set)) {
    if (learnerId && channel.learnerId && channel.learnerId !== learnerId) continue;
    try {
      channel.drop();
    } catch {
      /* best-effort */
    }
    set.delete(channel);
    dropped += 1;
  }
  if (set.size === 0) registry.delete(userId);
  return dropped;
}

/**
 * Subscribe to revocation events and drop the affected user's live channels.
 * Returns a single unsubscribe for all subjects. Best-effort.
 */
export async function subscribeRelationshipRevocations(
  bus: RealtimeBus,
  log?: { info?: (obj: unknown, msg: string) => void },
): Promise<Unsubscribe> {
  const offs: Unsubscribe[] = [];
  for (const subject of REVOCATION_SUBJECTS) {
    const off = await bus.subscribe(subject, (payload) => {
      const ev = payload as { userId?: string | null; learnerId?: string; kind?: string };
      if (!ev?.userId) return;
      const dropped = dropLiveChannelsForUser(ev.userId, ev.learnerId ?? null);
      if (dropped > 0) {
        log?.info?.(
          { userId: ev.userId, learnerId: ev.learnerId, kind: ev.kind, dropped },
          "dropped live channels on care-team revocation",
        );
      }
    });
    offs.push(off);
  }
  return async () => {
    for (const off of offs) {
      try {
        await off();
      } catch {
        /* ignore */
      }
    }
  };
}

export function _resetRelationshipRegistryForTest(): void {
  registry.clear();
}
