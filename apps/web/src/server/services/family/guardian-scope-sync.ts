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
 *  - No-op (returns false) when family-svc is unconfigured, when it already
 *    answered for this (parent, learner) within the TTL, or when this parent's
 *    roster was asked for less than the per-parent floor ago.
 *  - Fail-closed: any error leaves local state untouched and returns false.
 *    A read family-svc did not answer with a roster (an error, or an empty
 *    roster) is not remembered, so the next scope check at or after the
 *    per-parent floor asks again.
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
 * How long an ANSWERED roster read stands for the learner it was asked about.
 *
 * Keyed by (parent, learner), not by the parent alone: a guardian who accepts
 * an invitation seconds after any other scope miss must still get the new
 * learner mirrored, instead of a 403 for the rest of a per-parent window.
 * Only a read family-svc answered with a roster (HTTP 2xx carrying at least
 * one learner) is remembered. An outage, a missing session or token, a
 * non-2xx or a malformed body is not an answer about the learner, so it must
 * not close the learner's window: it stays retriable after the floor below.
 *
 * An EMPTY roster is not remembered either. family-svc's roster endpoint
 * (GET /api/family/activity-feed/:parentId) used to answer HTTP 200 with
 * `learners: []` when its own roster query threw; it now answers a typed 503
 * (D10), but a deployed family-svc older than that, or a replica lagging an
 * acceptance, can still send an empty roster that is not an answer about
 * this learner. Remembering it would lock a just-accepted guardian out for
 * the whole TTL. The per-parent floor below still bounds what a truly empty
 * roster costs.
 */
const SYNC_TTL_MS = 60_000;
/** parent id -> learner id -> when family-svc last answered a read made for that learner. */
const lastAnsweredAt = new Map<string, Map<string, number>>();

/**
 * Per-parent floor between roster fetch ATTEMPTS, whatever their outcome.
 *
 * Why it exists: with the TTL keyed per learner, every learner a parent misses
 * on is a fresh key, and list surfaces run the scope guard once per row
 * (`listRecommendations` walks the tenant-wide recommendation inbox). Without
 * a floor a single inbox read would cost one roster fetch per unrelated
 * learner; with it the whole burst costs one. It is also the only limiter
 * while family-svc is down or the roster is empty, because those reads are
 * not remembered: either costs one fetch per parent per floor, the same bound
 * teacher-scope-sync keeps with its FAILURE_BACKOFF_MS.
 *
 * What it costs: a scope check that arrives less than the floor after this
 * parent's previous fetch attempt is answered from local state without asking
 * family-svc, so an invitation accepted inside that window is recognised up
 * to ACTOR_MIN_INTERVAL_MS late (it was up to SYNC_TTL_MS late before). Such a
 * check does NOT mark the learner as answered, so the first check at or after
 * the floor asks family-svc.
 */
const ACTOR_MIN_INTERVAL_MS = 5_000;
/** parent id -> when the last roster fetch for that parent was attempted. */
const lastActorFetchAt = new Map<string, number>();

/** Test hook: clear the TTL and floor memory between cases. */
export function resetGuardianScopeSyncTtl(): void {
  lastAnsweredAt.clear();
  lastActorFetchAt.clear();
}

function answeredWithinTtl(actorId: string, learnerId: string, now: number): boolean {
  const at = lastAnsweredAt.get(actorId)?.get(learnerId);
  return at !== undefined && now - at < SYNC_TTL_MS;
}

function rememberAnswer(actorId: string, learnerId: string, now: number): void {
  let perLearner = lastAnsweredAt.get(actorId);
  if (!perLearner) {
    perLearner = new Map();
    lastAnsweredAt.set(actorId, perLearner);
  }
  // Drop this parent's expired entries: with the floor, a parent then holds
  // at most SYNC_TTL_MS / ACTOR_MIN_INTERVAL_MS live entries, however many
  // learners their list surfaces walk.
  for (const [id, at] of perLearner) {
    if (now - at >= SYNC_TTL_MS) perLearner.delete(id);
  }
  perLearner.set(learnerId, now);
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
 * locally, on behalf of a scope check that missed on `learnerId`. Returns true
 * only when a sync actually ran and mirrored a roster: callers re-query local
 * state afterwards, and only that outcome is remembered for the learner.
 * Returns false, leaving local state untouched, when family-svc is
 * unconfigured, throttled (see SYNC_TTL_MS and ACTOR_MIN_INTERVAL_MS),
 * unavailable, or answered with an empty roster.
 * Caregivers resolve to an empty roster here (their access is grant-based,
 * not parent-owned) and simply stay fail-closed.
 *
 * `learnerId` is required: a caller that omitted it would fall back to a
 * per-parent window and lock a just-accepted guardian out of the new learner.
 */
export async function syncGuardianLearnersFromFamilySvc(
  db: Db,
  actor: { id: string; tenantId: string },
  learnerId: string,
): Promise<boolean> {
  try {
    const { serviceBaseUrl, buildUpstreamUrl } = await import("@/lib/services/registry");
    const base = serviceBaseUrl("family");
    if (!base) return false;

    const now = Date.now();
    // family-svc already answered for this learner inside the TTL: that answer stands.
    if (answeredWithinTtl(actor.id, learnerId, now)) return false;
    // This parent's roster was asked for less than the floor ago: do not ask
    // again yet. The learner is deliberately not marked as answered here.
    const lastFetch = lastActorFetchAt.get(actor.id);
    if (lastFetch !== undefined && now - lastFetch < ACTOR_MIN_INTERVAL_MS) return false;
    // Stamped before the attempt, so a failing or slow family-svc is probed
    // at most once per floor per parent.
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
    // An empty roster is not an answer about this learner (see SYNC_TTL_MS),
    // so nothing is remembered.
    if (!Array.isArray(body?.learners) || body.learners.length === 0) return false;

    await applyGuardianRoster(db, actor, body.learners);
    // family-svc answered with a roster and the mirror landed: only now does
    // the learner's window close. Every earlier return leaves it open.
    rememberAnswer(actor.id, learnerId, now);
    return true;
  } catch {
    return false; // fail-closed: the local answer stands
  }
}
