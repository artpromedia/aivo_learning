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
 *  - Single flight per parent (O35): parallel scope checks of one parent
 *    share ONE in-flight roster read instead of each being turned away by the
 *    per-parent floor; a check that joins the read gets its outcome.
 *  - Bounded: the read is abandoned after ROSTER_FETCH_TIMEOUT_MS and counts
 *    as a failure (fail closed: false, nothing written, nothing remembered).
 */
import { eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import { learners } from "../../db/schema";
import { isGuardianRosterEntry } from "@/lib/api/wire/family";

interface FamilyLearner {
  id: string;
  name: string | null;
  /**
   * D10: family-svc marks each roster entry. `"owner"` (or absent, from a
   * family-svc older than D10, whose roster held owned learners only) is the
   * learner's guardian; `"co_parent"` is a co-parent seat whose authority is
   * its own permission profile (`permissions`), never a full guardian's.
   */
  relationship?: string;
  permissions?: unknown;
}

/**
 * D10 (owner accepted the recommended default on 2026-11-15): the co-parent
 * seats the last answered roster read reported for each parent, limited to
 * each seat's own permission profile: parent id -> learner id -> the
 * profile's capability keys. A co-parent entry is NEVER written into the
 * local `guardianIds` (that list is full guardianship on every web surface);
 * this map is the whole web mirror of it, and an empty list (a profile that
 * grants nothing) mirrors nothing. Per instance, like the windows below.
 */
const coParentProfiles = new Map<string, Map<string, readonly string[]>>();

/**
 * D10: the mirrored permission profile of this parent's co-parent seat on
 * this learner, or null when the last answered roster read carried no such
 * seat. No web surface grants anything from it yet; a caller that does must
 * grant only the keys listed here.
 */
export function mirroredCoParentPermissions(actorId: string, learnerId: string): readonly string[] | null {
  return coParentProfiles.get(actorId)?.get(learnerId) ?? null;
}

function profileKeys(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((k): k is string => typeof k === "string" && k.length > 0))].sort();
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
 * (the recommendation inbox did until O37 scoped it to the parent's readable
 * learners). Without a floor such a read would cost one roster fetch per
 * unrelated learner; with it the whole burst costs one. It is also the only
 * limiter while family-svc is down or the roster is empty, because those
 * reads are not remembered: either costs one fetch per parent per floor, the
 * same bound teacher-scope-sync keeps with its FAILURE_BACKOFF_MS.
 *
 * What it costs: a scope check that arrives less than the floor after this
 * parent's previous fetch attempt FINISHED is answered from local state
 * without asking family-svc (one that arrives while the attempt is still in
 * flight waits for it instead, see InFlightRoster), so an invitation accepted
 * inside that window is recognised up to ACTOR_MIN_INTERVAL_MS late, unless
 * this instance proxied the acceptance (clearGuardianScopeSyncThrottle). Such
 * a check does NOT mark the learner as answered, so the first check at or
 * after the floor asks family-svc.
 */
const ACTOR_MIN_INTERVAL_MS = 5_000;
/** parent id -> when the last roster fetch for that parent was attempted. */
const lastActorFetchAt = new Map<string, number>();

/**
 * How long one roster read may take before it is abandoned (O35). A
 * family-svc that accepts the connection and never answers used to hold the
 * scope check, and every route behind it, for as long as the socket stayed
 * open. Past this bound the read is aborted and treated like any other
 * failure: the check answers from local state (fail closed) and nothing is
 * remembered. It is kept below ACTOR_MIN_INTERVAL_MS so a parent never has
 * more than one roster read in flight.
 */
export const ROSTER_FETCH_TIMEOUT_MS = 4_000;

/**
 * The outcome of one roster read, shared by every scope check of the same
 * parent that arrives while it is in flight (O35).
 *
 * Before, the first check stamped the per-parent floor and the parallel
 * checks behind it (a page that runs several guarded reads at once) returned
 * false straight away: they were answered from local state that the first
 * read was about to change, so a just-mirrored learner still read 403 on
 * half of the page. Now they await the same read, and when it mirrored a
 * roster they re-query local state like the first check does.
 *
 * `generation` is the parent's throttle generation when the read started:
 * a read that started before clearGuardianScopeSyncThrottle (an invitation
 * accepted while it was in flight) may carry the old roster, so its answer
 * is not remembered and later checks do not join it.
 */
interface InFlightRoster {
  /** The tenant the read mirrors into; a check in another tenant never joins it. */
  tenantId: string;
  generation: number;
  done: Promise<boolean>;
}
/** parent id -> the roster read in flight for that parent. */
const inFlight = new Map<string, InFlightRoster>();
/** parent id -> bumped by clearGuardianScopeSyncThrottle. */
const throttleGeneration = new Map<string, number>();

const generationOf = (actorId: string) => throttleGeneration.get(actorId) ?? 0;

/** Test hook: clear the TTL and floor memory between cases. */
export function resetGuardianScopeSyncTtl(): void {
  coParentProfiles.clear();
  lastAnsweredAt.clear();
  lastActorFetchAt.clear();
  inFlight.clear();
  throttleGeneration.clear();
}

/**
 * Forget everything this instance remembers about a parent's roster reads
 * (O36): the per-parent floor, every per-learner answer, and any read in
 * flight. Called by the BFF proxy when family-svc confirms that this parent
 * accepted an invitation, so the very next scope check asks family-svc
 * again instead of waiting out the 5 s floor or a 60 s per-learner window
 * that an answer from before the acceptance closed.
 *
 * Per instance only: the memory lives in this process. On a deployment with
 * several web replicas, a replica that did not proxy the acceptance keeps
 * its windows, so a check that lands there is still recognised up to
 * ACTOR_MIN_INTERVAL_MS late, or SYNC_TTL_MS late for a learner that replica
 * already asked about. Never throws.
 */
export function clearGuardianScopeSyncThrottle(actorId: string): void {
  if (!actorId) return;
  lastActorFetchAt.delete(actorId);
  lastAnsweredAt.delete(actorId);
  throttleGeneration.set(actorId, generationOf(actorId) + 1);
  inFlight.delete(actorId);
}

const decodeJson = (buf: ArrayBuffer | null | undefined): Record<string, unknown> | null => {
  if (!buf || buf.byteLength === 0) return null;
  try {
    const parsed = JSON.parse(Buffer.from(buf).toString("utf8")) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

/**
 * Whether a request the BFF proxy forwarded to family-svc, and the 2xx
 * family-svc answered, is an invitation the signed-in user accepted (O36).
 * Pure; never throws. The three acceptance routes the proxy allows:
 *
 *   - POST /api/family/collaboration/accept-invite: only when the answer
 *     lists at least one accepted invitation (`accepted: []` means nothing
 *     was pending, so nothing changed);
 *   - POST /api/family/collaboration/invite/:token/respond: only when the
 *     request said `accept: true` (a decline changes no roster);
 *   - POST /api/access/invitations/:id/accept.
 *
 * Anything else is false, so an unrelated write never clears the throttle.
 */
export function isAcceptedInvitation(
  svc: string,
  method: string,
  segments: readonly string[],
  status: number,
  requestBody: ArrayBuffer | null | undefined,
  responseBody: ArrayBuffer | null | undefined,
): boolean {
  if (svc !== "family" || method !== "POST" || status < 200 || status >= 300) return false;
  const path = segments.join("/");
  if (path === "api/family/collaboration/accept-invite") {
    const accepted = decodeJson(responseBody)?.accepted;
    return Array.isArray(accepted) && accepted.length > 0;
  }
  if (segments.length === 6 && path.startsWith("api/family/collaboration/invite/") && segments[5] === "respond") {
    return decodeJson(requestBody)?.accept === true;
  }
  return segments.length === 5 && path.startsWith("api/access/invitations/") && segments[4] === "accept";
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
  // D10: co-parent seats are mirrored limited to their own profile, never as
  // guardians. The answered roster replaces this parent's previous profiles.
  const profiles = new Map<string, readonly string[]>();
  for (const item of roster) {
    if (!item?.id || isGuardianRosterEntry(item)) continue;
    if (item.relationship === "co_parent") profiles.set(item.id, profileKeys(item.permissions));
  }
  if (profiles.size > 0) coParentProfiles.set(actor.id, profiles);
  else coParentProfiles.delete(actor.id);

  for (const item of roster) {
    if (!item?.id) continue;
    // Anything but a guardian entry (a co-parent seat, or a relationship this
    // build does not know) never reaches guardianIds.
    if (!isGuardianRosterEntry(item)) continue;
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
 * unavailable, slower than ROSTER_FETCH_TIMEOUT_MS, or answered with an
 * empty roster. A check that arrives while this parent's roster read is in
 * flight waits for that read and returns its outcome (single flight, O35).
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

    // A roster read for this parent is already in flight: wait for it and
    // take its outcome instead of being turned away by the floor (O35).
    const joined = inFlight.get(actor.id);
    if (joined && joined.tenantId === actor.tenantId && joined.generation === generationOf(actor.id)) {
      const mirrored = await joined.done;
      // The roster that read brought back answers for this learner too,
      // unless an acceptance cleared the throttle while it was in flight.
      if (mirrored && joined.generation === generationOf(actor.id)) rememberAnswer(actor.id, learnerId, now);
      return mirrored;
    }

    // This parent's roster was asked for less than the floor ago: do not ask
    // again yet. The learner is deliberately not marked as answered here.
    const lastFetch = lastActorFetchAt.get(actor.id);
    if (lastFetch !== undefined && now - lastFetch < ACTOR_MIN_INTERVAL_MS) return false;
    // Stamped before the attempt, so a failing or slow family-svc is probed
    // at most once per floor per parent.
    lastActorFetchAt.set(actor.id, now);

    const generation = generationOf(actor.id);
    const flight: InFlightRoster = {
      tenantId: actor.tenantId,
      generation,
      done: readAndMirrorRoster(db, actor, base, buildUpstreamUrl),
    };
    inFlight.set(actor.id, flight);
    let mirrored: boolean;
    try {
      mirrored = await flight.done;
    } finally {
      if (inFlight.get(actor.id) === flight) inFlight.delete(actor.id);
    }
    // family-svc answered with a roster and the mirror landed: only now does
    // the learner's window close. Every other outcome leaves it open, and so
    // does a read that an acceptance overtook (see clearGuardianScopeSyncThrottle).
    if (mirrored && generation === generationOf(actor.id)) rememberAnswer(actor.id, learnerId, now);
    return mirrored;
  } catch {
    return false; // fail-closed: the local answer stands
  }
}

/**
 * One roster read and mirror for a parent. True only when family-svc
 * answered with a non-empty roster within ROSTER_FETCH_TIMEOUT_MS and it was
 * mirrored. Never throws: every failure, the timeout included, is false.
 */
async function readAndMirrorRoster(
  db: Db,
  actor: { id: string; tenantId: string },
  base: string,
  buildUpstreamUrl: (base: string, segments: string[], search: string) => string,
): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ROSTER_FETCH_TIMEOUT_MS);
  try {
    const { getSession } = await import("@/lib/auth/session");
    const session = await getSession();
    if (!session) return false;
    const { mintServiceToken } = await import("@/lib/services/auth");
    const token = session.accessToken ?? (await mintServiceToken(session));
    if (!token) return false;

    const res = await fetch(
      buildUpstreamUrl(base, ["api", "family", "activity-feed", actor.id], ""),
      {
        headers: { authorization: `Bearer ${token}`, accept: "application/json" },
        signal: controller.signal,
      },
    );
    if (!res.ok) return false;
    const body = (await res.json()) as { learners?: FamilyLearner[] } | null;
    // An empty roster is not an answer about this learner (see SYNC_TTL_MS),
    // so nothing is remembered.
    if (!Array.isArray(body?.learners) || body.learners.length === 0) return false;
    // A read that ran past the bound is a failure even if its body arrived.
    if (controller.signal.aborted) return false;

    await applyGuardianRoster(db, actor, body.learners);
    return true;
  } catch {
    return false; // timeout, network or parse failure: fail closed
  } finally {
    clearTimeout(timer);
  }
}
