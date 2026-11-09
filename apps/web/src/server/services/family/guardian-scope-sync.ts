/**
 * Guardian roster mirror — populates missing web-local `learners` rows (and
 * the actor's guardianIds membership) from family-svc's canonical roster.
 *
 * WHY: the assessment/learner-profile guards run on the web-local DB
 * (server/core/scope.ts `assertCanReadLearner`), but a legacy-era learner may
 * exist ONLY in family-svc — created before the web-v2 store, or by a parent
 * whose sessions never ran the invite-handoff mirror in lib/auth/actions.ts
 * (the Clerk exchange path runs no mirror at all). Production incident: a
 * migrated parent opening their own child's baseline assessment got
 * 403 FORBIDDEN because the web store had no learners row. This mirrors
 * teacher-scope-sync for the guardian relationship: local tables stay the
 * fast path, family-svc stays the authority.
 *
 * Semantics:
 *  - No-op (returns false) when family-svc is unconfigured or within the TTL.
 *  - Fail-closed: any error leaves local state untouched.
 *  - Additive only: guardianship removal is a rare manual operation handled
 *    by support tooling, never inferred from a roster read.
 */
import { eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import { learners } from "../../db/schema";

interface FamilyLearner {
  id: string;
  name: string | null;
}

/**
 * Per-(parent, learner) sync rate limit so scope checks never hammer
 * family-svc. Keyed by the learner asked about, not just the parent: a guardian
 * who accepts an invitation seconds after any other scope miss must still get
 * the new learner mirrored instead of a 403 for the rest of the window.
 */
const SYNC_TTL_MS = 60_000;
const lastSyncAt = new Map<string, number>();
/**
 * Per-parent floor between roster fetches, so a loop of scope checks over many
 * unrelated learners (e.g. a tenant-wide recommendation inbox) costs one fetch,
 * not one per learner.
 */
const ACTOR_MIN_INTERVAL_MS = 5_000;
const lastActorFetchAt = new Map<string, number>();

/** Test hook: clear the TTL memory between cases. */
export function resetGuardianScopeSyncTtl(): void {
  lastSyncAt.clear();
  lastActorFetchAt.clear();
}

/**
 * Upsert the canonical family roster into the local learners table. Exported
 * for tests; production callers go through `syncGuardianLearnersFromFamilySvc`.
 */
export async function applyGuardianRoster(
  db: Db,
  actor: { id: string; tenantId: string },
  roster: FamilyLearner[],
): Promise<void> {
  for (const item of roster) {
    if (!item?.id) continue;
    const fullName = (item.name ?? "Learner").trim();
    const [firstName, ...rest] = fullName.split(/\s+/);
    await db
      .insert(learners)
      .values({
        id: item.id,
        tenantId: actor.tenantId,
        firstName: firstName || "Learner",
        lastName: rest.join(" "),
        guardianIds: [actor.id],
      })
      .onConflictDoNothing();

    const [row] = await db
      .select({ id: learners.id, guardianIds: learners.guardianIds })
      .from(learners)
      .where(eq(learners.id, item.id));
    if (row && !(row.guardianIds ?? []).includes(actor.id)) {
      await db
        .update(learners)
        .set({ guardianIds: [...(row.guardianIds ?? []), actor.id] })
        .where(eq(learners.id, item.id));
    }
  }
}

/**
 * Fetch this parent's canonical learner roster from family-svc and mirror it
 * locally. Returns true only when a sync actually ran — callers re-query
 * local state afterwards. Caregivers resolve to an empty roster here (their
 * access is grant-based, not parent-owned) and simply stay fail-closed.
 */
export async function syncGuardianLearnersFromFamilySvc(
  db: Db,
  actor: { id: string; tenantId: string },
  learnerId?: string,
): Promise<boolean> {
  try {
    const { serviceBaseUrl, buildUpstreamUrl } = await import("@/lib/services/registry");
    const base = serviceBaseUrl("family");
    if (!base) return false;

    const now = Date.now();
    const ttlKey = learnerId ? `${actor.id}:${learnerId}` : actor.id;
    const last = lastSyncAt.get(ttlKey);
    if (last && now - last < SYNC_TTL_MS) return false;
    const lastActor = lastActorFetchAt.get(actor.id);
    if (lastActor && now - lastActor < ACTOR_MIN_INTERVAL_MS) return false;
    lastSyncAt.set(ttlKey, now);
    lastActorFetchAt.set(actor.id, now);

    const { getSession } = await import("@/lib/auth/session");
    const session = await getSession();
    if (!session) return false;
    const { mintServiceToken } = await import("@/lib/services/auth");
    const token = session.accessToken ?? (await mintServiceToken(session));
    if (!token) return false;

    const res = await fetch(
      buildUpstreamUrl(base, ["api", "family", "activity-feed", actor.id], ""),
      { headers: { authorization: `Bearer ${token}`, accept: "application/json" } },
    );
    if (!res.ok) return false;
    const body = (await res.json()) as { learners?: FamilyLearner[] } | null;
    if (!Array.isArray(body?.learners) || body.learners.length === 0) return false;

    await applyGuardianRoster(db, actor, body.learners);
    return true;
  } catch {
    return false; // fail-closed: the local answer stands
  }
}
