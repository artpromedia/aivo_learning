/**
 * Current safety authority (C09).
 *
 * A stored safety_notifications row is PROVENANCE of an intent, not a
 * perpetual grant. Whether an adult may be sent a child-safety alert, open
 * the notice or acknowledge it is decided HERE, from the learner's CURRENT
 * relationships, at every one of those moments:
 *
 *   enqueue  (notify.ts)   — who is a current responsible adult right now
 *   send     (delivery.ts) — re-checked after the claim, before network I/O
 *   notice   (app/safety/notice/[reviewId]/load.ts) — on every page load
 *   ack      (delivery.ts acknowledgeSafetyNotificationsForRecipient)
 *
 * The relationships: an assigned counselor holds an IEP service line
 * (`iep_services.provider_id`) on a profile of the learner that is not
 * archived/superseded, and whose team-member relationship, when one is
 * recorded, has not been revoked (`iep_team_members.active = false`). An
 * archived or superseded service line cannot create a current safety duty.
 * Former staff keep their tenant account (people row) and lose child access
 * the moment the relationship goes.
 *
 * GUARDIANSHIP HAS TWO TOPOLOGIES (C09 fix round 1):
 *   - Self-contained (FAMILY_SVC_URL unset): the web store is the store of
 *     record and a guardian is a member of `learners.guardianIds` now — the
 *     same rule core/scope.ts uses for every learner read (F-15).
 *   - Microservices (FAMILY_SVC_URL set): family-svc owns the guardian
 *     roster and the web `guardianIds` column is only an ADDITIVE mirror
 *     (services/family/guardian-scope-sync.ts never prunes a removed
 *     guardian). Membership in the mirror therefore proves nothing about a
 *     revocation, so every guardian decision here consults the canonical
 *     roster (`canonicalGuardianRoster`) with the internal service key and
 *     FAILS CLOSED: an unreachable, unauthenticated or malformed answer is
 *     `canonical_unavailable` — the notice stays neutral, the acknowledge is
 *     refused, and the drainer DEFERS the send (re-queued, attempt budget not
 *     charged) rather than suppressing it or sending to a possibly-revoked
 *     adult. Counselor authority is web-local (IEP tables) in both
 *     topologies and is unaffected.
 *
 * ROSTER CACHE (C09 fix round 4). The canonical roster call is the ONLY
 * network round trip on the safety path, and the notice page makes one per
 * load. So that a hammered page (or a large incident: hundreds of guardians
 * opening notices while drain passes run) costs family-svc one call per
 * learner per short window instead of one per load, successful rosters are
 * kept in a small in-process cache for SAFETY_ROSTER_CACHE_MS (default
 * 5 000 ms, `0` disables, CEILING 30 000 ms = the drainer's first deferral
 * backoff, safetyBackoffMs(1) — a larger value is clamped and logged once)
 * and concurrent requests for the same learner share one in-flight fetch.
 * Consequences, stated plainly:
 *   - every roster the notice page and the acknowledge decide on comes from
 *     a roster REQUEST made ≤ SAFETY_ROSTER_CACHE_MS ago: an entry expires
 *     SAFETY_ROSTER_CACHE_MS after its request was STARTED (not after it
 *     completed), an answer that arrives already past that expiry is not
 *     stored, and a page load never joins an in-flight request older than
 *     that. So a revocation recorded in family-svc is honoured by the notice
 *     page and the acknowledge of every pod within ≤ 5 s by default and
 *     ≤ 30 s whatever the environment says — inside the drainer's 30 s
 *     deferral backoff;
 *   - NEWER WINS (C09 fix round 5): the cache is ordered by when a fetch was
 *     STARTED, never by when it completed. A fetch that started earlier can
 *     not overwrite the answer of one that started later, so a slow page
 *     fetch begun before a custody change can never re-authorize a guardian
 *     the send gate has since fetched fresh and suppressed. What this does
 *     and does not guarantee (C09 fix round 6): start-ordering bounds a
 *     stale entry to ≤ SAFETY_ROSTER_CACHE_MS after the revocation; it does
 *     NOT guarantee that the cache holds what the send gate saw. family-svc
 *     serves concurrent requests in its own order, so a page fetch this pod
 *     STARTED after the send gate's fetch may have been READ before the
 *     custody change; it then wins the cache and the send gate's answer is
 *     refused as "older". The cache is therefore a DISCLOSURE-side
 *     convenience (notice page, ack) with a stated bound, never a source
 *     of truth for anything the drainer writes;
 *   - nothing on the DRAINER'S path reads the cache: the send gate
 *     (`resolveSafetyAuthority`, `fresh: true`) decides the external send —
 *     the one irreversible action — on a roster fetched for that decision,
 *     and EVERY ENQUEUE (`listCurrentResponsibleAdults`, `fresh: true`,
 *     via notify.ts enqueueSafetyIntents) — the notifier's on a crisis
 *     event and the drainer's recipient recompute after a suppression or a
 *     reconciled takeover — decides who holds an intent on a roster fetched
 *     for it, or (C09 fix round 7) on the very roster the send gate just
 *     decided on: `resolveSafetyAuthority` returns the roster it consulted
 *     (`SafetyAuthority.roster`) and the recompute reuses a canonical one
 *     (`listCurrentResponsibleAdults { guardianRoster }`) instead of
 *     fetching again, so the suppression and the recompute are one
 *     decision on one roster — the recompute can neither see an older
 *     roster than the send gate (F-7) nor fail where the send gate's read
 *     succeeded (F-8). A guardian added within the window before the event
 *     still gets their row (the notifier fetches fresh). One round trip per
 *     crisis event and one per guardian send decision; page loads, which
 *     are not rare, stay cached;
 *   - an unavailable answer is NEVER cached (a transient failure costs one
 *     decision, not a window), and the cache is bounded in size.
 * family-svc's route is key-gated and deliberately outside its per-IP
 * limiter (services/family-svc/src/routes/internal-guardians.ts), so a burst
 * of page loads can no longer make the roster answer 429 for the whole pod.
 *
 * ORDER OF RESOLUTION (C09 fix round 2) — the same in `resolveSafetyAuthority`
 * and `listCurrentResponsibleAdults`, so the two can never disagree about an
 * adult while the roster is unreadable (a disagreement made the drainer
 * suppress a row the recompute immediately revived, in a loop):
 *   1. counselor lines first — web-local, no network: a live, unrevoked
 *      service line authorizes and the roster is NOT fetched (a hung
 *      family-svc costs a counselor decision nothing);
 *   2. then the guardian question, which is the only one that needs the
 *      roster: canonical membership (or mirror membership when the web store
 *      is the store of record) authorizes;
 *   3. an UNREADABLE roster answers `canonical_unavailable` (transient) for
 *      anyone the mirror lists or whose intent names them a guardian — BEFORE
 *      any definitive counselor reason code, because "no longer a guardian"
 *      cannot be known while the guardian authority is unreachable;
 *   4. only then the definitive denials, most specific to the intent first.
 *
 * Reason codes (also written to safety_notifications.suppressed_reason and
 * to the audit chain, never with learner text):
 *   guardian_current          authorized — current guardian of the learner
 *   counselor_active_service  authorized — provider on a live service line
 *   learner_missing           the learner row is gone from this tenant
 *   guardian_removed          the adult is no longer a current guardian
 *   assignment_removed        no service line names this provider any more
 *   assignment_archived       only archived/superseded profiles name them
 *   assignment_revoked        the team-member relationship was revoked
 *   no_relationship           never had either relationship in this tenant
 *   canonical_unavailable     TRANSIENT — family-svc is configured but its
 *                             guardian roster could not be read; nothing is
 *                             granted, nothing is suppressed
 */
import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "../../db/client";
import { learners, iepProfiles, iepServices, iepTeamMembers } from "../../db/schema";
import { buildUpstreamUrl, serviceBaseUrl } from "@/lib/services/registry";

export type SafetyAuthorityRole = "guardian" | "counselor";

export type SafetyAuthorityReason =
  | "guardian_current"
  | "counselor_active_service"
  | "learner_missing"
  | "guardian_removed"
  | "assignment_removed"
  | "assignment_archived"
  | "assignment_revoked"
  | "no_relationship"
  | "canonical_unavailable";

export interface SafetyAuthority {
  authorized: boolean;
  /** The role the CURRENT relationship grants; null when unauthorized. */
  role: SafetyAuthorityRole | null;
  reason: SafetyAuthorityReason;
  /**
   * True only for `canonical_unavailable`: the answer is "unknown right now",
   * not "no". Callers that gate DISCLOSURE (notice, ack) treat it as a denial;
   * the drainer treats it as a deferral, never as a suppression.
   */
  transient?: boolean;
  /**
   * The guardian roster this decision consulted (C09 fix round 7), present
   * whenever the guardian question decided the answer — absent for an
   * authorized counselor (decided web-locally, no roster read) and for a
   * missing learner. The drainer hands a `canonical` roster to the recipient
   * recompute that follows a suppression or a reconciled takeover, so the
   * suppression and the recompute are ONE decision on ONE roster: the
   * recompute never fetches again and can neither disagree with the send
   * gate nor fail where the send gate succeeded. Ids only; never audited.
   */
  roster?: CanonicalGuardianRoster;
}

/**
 * The canonical guardian roster of a learner, from family-svc, when that
 * service is configured. Contract (served by family-svc, C01's ownership —
 * see the C09 report's contract notes):
 *
 *   GET {FAMILY_SVC_URL}/api/family/internal/learners/{learnerId}/guardians?tenantId={tenantId}
 *   headers: x-internal-key: {INTERNAL_SERVICE_KEY}   (family-svc's existing
 *            internal-route pattern, routes/speech-buddy-consent.ts)
 *   200 { guardianIds: string[] }   — the CURRENT guardians (parent owner +
 *        live parent seats + live guardian grants, each one decided by
 *        family-svc's canonical `resolveGuardianSeat`); [] when the learner
 *        has none
 *   404                             — the learner is unknown to family-svc in
 *        that tenant: NOT "no guardians" but "not my learner" — read as
 *        unavailable below (fail closed: deferred, visible as overdue)
 *   anything else                   — unavailable (fail closed)
 *
 * Served by services/family-svc/src/routes/internal-guardians.ts.
 *
 * Only ids leave this process: no learner name, no crisis text.
 */
export type CanonicalGuardianRoster =
  | { source: "canonical"; guardianIds: string[] }
  /** family-svc is not configured: the web store is the store of record. */
  | { source: "mirror" }
  | { source: "unavailable"; error: string };

export const CANONICAL_ROSTER_TIMEOUT_MS = 5_000;

/** Default lifetime of a cached canonical roster (see the header, ROSTER CACHE). */
export const CANONICAL_ROSTER_CACHE_MS_DEFAULT = 5_000;
/**
 * CEILING on SAFETY_ROSTER_CACHE_MS (C09 fix round 5). This is the one knob
 * in the slice that widens a security window (how long a removed guardian
 * can still open the notice / acknowledge on a pod), so the environment can
 * shorten it but never stretch it past the drainer's first deferral backoff
 * (delivery.ts safetyBackoffMs(1) = 30 s — kept as a literal here because
 * delivery.ts imports this module; c09-fix5 asserts the two agree).
 */
export const CANONICAL_ROSTER_CACHE_MS_MAX = 30_000;
/** Upper bound on cached learners per process; the oldest entry is evicted beyond it. */
export const CANONICAL_ROSTER_CACHE_MAX_ENTRIES = 5_000;

let cacheMsClampWarned = false;

/**
 * SAFETY_ROSTER_CACHE_MS: a non-negative integer number of ms; `0` disables
 * the cache; malformed → the default; above CANONICAL_ROSTER_CACHE_MS_MAX →
 * clamped to the ceiling (logged once per process).
 */
export function canonicalRosterCacheMs(): number {
  const raw = process.env.SAFETY_ROSTER_CACHE_MS;
  if (raw === undefined || raw.trim() === "") return CANONICAL_ROSTER_CACHE_MS_DEFAULT;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return CANONICAL_ROSTER_CACHE_MS_DEFAULT;
  const wanted = Math.floor(n);
  if (wanted <= CANONICAL_ROSTER_CACHE_MS_MAX) return wanted;
  if (!cacheMsClampWarned) {
    cacheMsClampWarned = true;
    console.warn(
      `[safety-authority] SAFETY_ROSTER_CACHE_MS=${raw.trim()} exceeds the ceiling of ${CANONICAL_ROSTER_CACHE_MS_MAX} ms; ` +
        `using ${CANONICAL_ROSTER_CACHE_MS_MAX} ms (the notice/ack currency window cannot be widened past the drainer's deferral backoff)`,
    );
  }
  return CANONICAL_ROSTER_CACHE_MS_MAX;
}

type CanonicalRoster = Extract<CanonicalGuardianRoster, { source: "canonical" }>;
interface RosterCacheEntry {
  roster: CanonicalRoster;
  /** Monotonic per-process order in which the fetch that produced this entry was STARTED. */
  seq: number;
  /** Wall clock at which that fetch was started; the entry expires `ttl` after it. */
  startedAt: number;
  expiresAt: number;
}
interface RosterInFlight {
  seq: number;
  startedAt: number;
  promise: Promise<CanonicalGuardianRoster>;
}

// Process-local. Keyed by service base URL + tenant + learner, so a
// reconfiguration can never serve another service's answer.
const rosterCache = new Map<string, RosterCacheEntry>();
const rosterInFlight = new Map<string, RosterInFlight>();
let rosterFetchSeq = 0;

/** Drops every cached roster and forgets in-flight coalescing (tests; a config change). */
export function resetCanonicalRosterCache(): void {
  rosterCache.clear();
  rosterInFlight.clear();
  cacheMsClampWarned = false;
}

/** Observability/tests: how many learners' rosters are cached right now. */
export function canonicalRosterCacheSize(): number {
  return rosterCache.size;
}

/**
 * Store a successful roster. Returns false when the answer was NOT stored:
 * the cache is off, the answer is already past its own expiry (the fetch
 * took longer than the window), or the entry present came from a fetch that
 * STARTED later (newer wins — completion order never decides).
 */
function rememberRoster(
  cacheKey: string,
  roster: CanonicalRoster,
  ttlMs: number,
  started: { seq: number; startedAt: number },
  now: number,
): boolean {
  if (ttlMs <= 0) return false;
  const expiresAt = started.startedAt + ttlMs;
  if (expiresAt <= now) return false;
  const existing = rosterCache.get(cacheKey);
  if (existing && existing.seq > started.seq) return false;
  if (!existing && rosterCache.size >= CANONICAL_ROSTER_CACHE_MAX_ENTRIES) {
    const oldest = rosterCache.keys().next().value;
    if (oldest !== undefined) rosterCache.delete(oldest);
  }
  // Re-insert so Map iteration order stays "oldest first" for eviction.
  rosterCache.delete(cacheKey);
  rosterCache.set(cacheKey, {
    roster: { source: "canonical", guardianIds: [...roster.guardianIds] },
    seq: started.seq,
    startedAt: started.startedAt,
    expiresAt,
  });
  return true;
}

/**
 * The canonical roster for (tenant, learner). `fresh: true` (the drainer's
 * send gate) never reads the cache and never joins an in-flight request:
 * the answer is fetched for THIS decision. Every successful answer, fresh or
 * not, refreshes the cache — subject to "newer wins" (ordered by fetch
 * START, see rememberRoster); an unavailable answer never enters it. A
 * non-fresh caller joins an in-flight request only while that request is
 * younger than the window, so every answer the page/ack uses comes from a
 * request made ≤ SAFETY_ROSTER_CACHE_MS ago.
 */
export async function canonicalGuardianRoster(
  tenantId: string,
  learnerId: string,
  opts: { fresh?: boolean } = {},
): Promise<CanonicalGuardianRoster> {
  const base = serviceBaseUrl("family");
  if (!base) return { source: "mirror" };
  const key = process.env.INTERNAL_SERVICE_KEY;
  if (!key) return { source: "unavailable", error: "INTERNAL_SERVICE_KEY is not configured" };

  const ttlMs = canonicalRosterCacheMs();
  const cacheKey = `${base}|${tenantId}|${learnerId}`;
  const now = Date.now();
  if (!opts.fresh && ttlMs > 0) {
    const hit = rosterCache.get(cacheKey);
    if (hit && hit.expiresAt > now) return { source: "canonical", guardianIds: [...hit.roster.guardianIds] };
    if (hit) rosterCache.delete(cacheKey);
    const joined = rosterInFlight.get(cacheKey);
    if (joined && joined.startedAt + ttlMs > now) return joined.promise;
  }

  // Ordering is fixed at the START of the fetch: whatever the answer's
  // completion order, a later-started fetch always wins in the cache.
  const started = { seq: ++rosterFetchSeq, startedAt: now };
  const request = fetchCanonicalGuardianRoster(base, key, tenantId, learnerId).then((roster) => {
    if (roster.source === "canonical") rememberRoster(cacheKey, roster, ttlMs, started, Date.now());
    return roster;
  });
  if (!opts.fresh && ttlMs > 0) {
    const inFlight: RosterInFlight = { ...started, promise: request };
    rosterInFlight.set(cacheKey, inFlight);
    request.finally(() => {
      if (rosterInFlight.get(cacheKey) === inFlight) rosterInFlight.delete(cacheKey);
    });
  }
  return request;
}

async function fetchCanonicalGuardianRoster(
  base: string,
  key: string,
  tenantId: string,
  learnerId: string,
): Promise<CanonicalGuardianRoster> {
  try {
    const url = buildUpstreamUrl(
      base,
      ["api", "family", "internal", "learners", learnerId, "guardians"],
      `?tenantId=${encodeURIComponent(tenantId)}`,
    );
    const res = await globalThis.fetch(url, {
      headers: { "x-internal-key": key, accept: "application/json" },
      signal: AbortSignal.timeout(CANONICAL_ROSTER_TIMEOUT_MS),
    });
    if (!res.ok) return { source: "unavailable", error: `family-svc answered ${res.status}` };
    const body = (await res.json().catch(() => null)) as { guardianIds?: unknown } | null;
    if (!body || !Array.isArray(body.guardianIds) || !body.guardianIds.every((id) => typeof id === "string")) {
      return { source: "unavailable", error: "family-svc answered without a guardian roster" };
    }
    return { source: "canonical", guardianIds: (body.guardianIds as string[]).filter((id) => id.length > 0) };
  } catch (err) {
    return { source: "unavailable", error: err instanceof Error ? err.message : "family-svc unreachable" };
  }
}

export type ResponsibleAdult = { id: string; role: SafetyAuthorityRole };

/** Profile lifecycle states that end a service line's currency (services/iep/lifecycle.ts). */
const ENDED_LIFECYCLE = ["archived", "superseded"] as const;

interface ProviderLine {
  providerId: string;
  profileId: string;
  lifecycleState: string;
  status: string;
}

async function providerLines(db: Db, tenantId: string, learnerId: string): Promise<ProviderLine[]> {
  return db
    .select({
      providerId: iepServices.providerId,
      profileId: iepProfiles.id,
      lifecycleState: iepProfiles.lifecycleState,
      status: iepProfiles.status,
    })
    .from(iepServices)
    .innerJoin(iepProfiles, eq(iepServices.profileId, iepProfiles.id))
    .where(and(eq(iepServices.tenantId, tenantId), eq(iepProfiles.tenantId, tenantId), eq(iepProfiles.learnerId, learnerId)));
}

const isEnded = (line: ProviderLine): boolean =>
  (ENDED_LIFECYCLE as readonly string[]).includes(line.lifecycleState) || line.status === "archived";

/** (profileId, personId) pairs whose recorded team relationship was revoked. */
async function revokedPairs(db: Db, tenantId: string, profileIds: string[]): Promise<Set<string>> {
  if (profileIds.length === 0) return new Set();
  const rows = await db
    .select({ profileId: iepTeamMembers.profileId, personId: iepTeamMembers.personId })
    .from(iepTeamMembers)
    .where(and(eq(iepTeamMembers.tenantId, tenantId), inArray(iepTeamMembers.profileId, profileIds), eq(iepTeamMembers.active, false)));
  return new Set(rows.map((r) => `${r.profileId}:${r.personId}`));
}

/**
 * Every CURRENT responsible adult of the learner: guardians first, then the
 * providers of live service lines, de-duplicated, in a stable order. Used by
 * the notifier at enqueue and by the drainer to recompute recipients after a
 * suppression. `learner` is null when the learner row is gone (nobody is
 * responsible through this tenant any more).
 *
 * `fresh: true` fetches the guardian roster for THIS decision — never the
 * cache, never an in-flight page request (see the header, ROSTER CACHE:
 * the cache can hold a roster older-in-fact than one fetched later). Every
 * caller that WRITES intents from the answer passes it (notify.ts).
 * `guardianRoster` (C09 fix round 7) is a canonical roster the caller has
 * ALREADY decided on — the drainer's send gate answer (`SafetyAuthority.
 * roster`) — and is used in its place: no fetch at all, so the recipient
 * recompute after a suppression cannot see a different roster than the
 * suppression did, and cannot fail where the send gate's read succeeded.
 */
export async function listCurrentResponsibleAdults(
  db: Db,
  tenantId: string,
  learnerId: string,
  opts: { fresh?: boolean; guardianRoster?: readonly string[] } = {},
): Promise<{
  learner: { firstName: string; lastName: string } | null;
  recipients: ResponsibleAdult[];
  /**
   * Where the guardian ids came from: the canonical roster, the web store
   * (self-contained topology), or the mirror as a FALLBACK because the
   * canonical roster was unavailable — intents are provenance, and the
   * drainer re-resolves (fail-closed) before any send.
   */
  guardianSource: "canonical" | "mirror" | "mirror_fallback";
}> {
  const [learner] = await db
    .select({ firstName: learners.firstName, lastName: learners.lastName, guardianIds: learners.guardianIds })
    .from(learners)
    .where(and(eq(learners.tenantId, tenantId), eq(learners.id, learnerId)));
  if (!learner) return { learner: null, recipients: [], guardianSource: "mirror" };

  // A roster the caller already decided on (the send gate's) is the roster of
  // THIS decision too; otherwise fetch — fresh when the answer will be written.
  const roster: CanonicalGuardianRoster = opts.guardianRoster
    ? { source: "canonical", guardianIds: [...opts.guardianRoster] }
    : await canonicalGuardianRoster(tenantId, learnerId, { fresh: opts.fresh === true });
  const guardianIds = roster.source === "canonical" ? roster.guardianIds : (learner.guardianIds ?? []);
  const guardianSource = roster.source === "canonical" ? "canonical" : roster.source === "mirror" ? "mirror" : "mirror_fallback";

  const lines = (await providerLines(db, tenantId, learnerId)).filter((l) => !isEnded(l) && l.providerId);
  const revoked = await revokedPairs(db, tenantId, [...new Set(lines.map((l) => l.profileId))]);

  const seen = new Set<string>();
  const recipients: ResponsibleAdult[] = [];
  for (const id of guardianIds) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    recipients.push({ id, role: "guardian" });
  }
  for (const line of lines) {
    if (seen.has(line.providerId) || revoked.has(`${line.profileId}:${line.providerId}`)) continue;
    // A provider revoked on one profile but live on another still counts on the live one.
    seen.add(line.providerId);
    recipients.push({ id: line.providerId, role: "counselor" });
  }
  return { learner: { firstName: learner.firstName, lastName: learner.lastName }, recipients, guardianSource };
}

/**
 * Does `personId` hold CURRENT safety responsibility for `learnerId` in
 * `tenantId`? Evaluated server-side from the authenticated tenant and the
 * learner the stored row names — never from the row's own recipient
 * membership. `expectedRole` (the row's recipient_role) refines the reason
 * code when the answer is no, and decides whether an unreadable roster is
 * "unknown" (a guardian intent) or irrelevant (a counselor with no mirror
 * membership). See the header for the order of resolution and, for
 * `fresh`, the roster cache.
 */
export async function resolveSafetyAuthority(
  db: Db,
  input: {
    tenantId: string;
    learnerId: string;
    personId: string;
    expectedRole?: string;
    /** Bypass the roster cache: the drainer's send gate (see the header, ROSTER CACHE). */
    fresh?: boolean;
  },
): Promise<SafetyAuthority> {
  if (!input.personId || !input.learnerId) return { authorized: false, role: null, reason: "no_relationship" };
  const [learner] = await db
    .select({ guardianIds: learners.guardianIds })
    .from(learners)
    .where(and(eq(learners.tenantId, input.tenantId), eq(learners.id, input.learnerId)));
  if (!learner) return { authorized: false, role: null, reason: "learner_missing" };

  // 1. Counselor lines — web-local, decided before any network round trip.
  const mine = (await providerLines(db, input.tenantId, input.learnerId)).filter((l) => l.providerId === input.personId);
  const live = mine.filter((l) => !isEnded(l));
  let liveButRevoked = false;
  if (live.length > 0) {
    const revoked = await revokedPairs(db, input.tenantId, [...new Set(live.map((l) => l.profileId))]);
    if (live.some((l) => !revoked.has(`${l.profileId}:${l.providerId}`))) {
      return { authorized: true, role: "counselor", reason: "counselor_active_service" };
    }
    liveButRevoked = true;
  }

  // 2. Guardianship: canonical roster when family-svc is configured (the web
  // mirror is additive-only and cannot prove a revocation), the web store
  // otherwise. Fetched only now, when the guardian question decides.
  const mirrorMember = (learner.guardianIds ?? []).includes(input.personId);
  const roster = await canonicalGuardianRoster(input.tenantId, input.learnerId, { fresh: input.fresh === true });
  // From here on every answer carries the roster it was decided on
  // (`SafetyAuthority.roster`), so a caller that must decide something ELSE
  // on the same facts — the drainer's recipient recompute — need not fetch
  // again (C09 fix round 7).
  if (roster.source === "canonical" ? roster.guardianIds.includes(input.personId) : roster.source === "mirror" && mirrorMember) {
    return { authorized: true, role: "guardian", reason: "guardian_current", roster };
  }

  // 3. An unreadable roster neither confirms nor refutes a mirrored/claimed
  // guardian: say "unknown" — before any definitive counselor code, so the
  // drainer defers instead of suppressing an adult the recompute would keep.
  if (roster.source === "unavailable" && (mirrorMember || input.expectedRole === "guardian")) {
    return { authorized: false, role: null, reason: "canonical_unavailable", transient: true, roster };
  }

  // 4. Definitive denials, most specific to the intent first.
  if (input.expectedRole === "guardian") return { authorized: false, role: null, reason: "guardian_removed", roster };
  if (liveButRevoked) return { authorized: false, role: null, reason: "assignment_revoked", roster };
  if (mine.length > 0) return { authorized: false, role: null, reason: "assignment_archived", roster };
  if (input.expectedRole === "counselor") return { authorized: false, role: null, reason: "assignment_removed", roster };
  if (mirrorMember) return { authorized: false, role: null, reason: "guardian_removed", roster };
  return { authorized: false, role: null, reason: "no_relationship", roster };
}
