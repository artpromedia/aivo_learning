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
 *   ack      (delivery.ts acknowledgeSafetyNoticeForRecipient, behind
 *             POST /api/safety/notice/[reviewId]/ack) — on every request
 *
 * Those four are the only places a safety notification is disclosed to, or
 * changed by, its recipient (P08 inventory): the notice page is the only
 * surface that shows a recipient the learner's name and the review time, the
 * ack route (cookie or Bearer session — web and native clients alike) is the
 * only recipient mutation, and there is no server action, BFF route or
 * mobile screen for either. The operator view (services/trust/service.ts) is
 * gated on operator RBAC, not on a relationship to the learner.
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
 *     `canonical_unavailable` — the notice shows only a temporarily-
 *     unavailable state (no child, no review detail), the acknowledge is
 *     refused with a retryable 503, and the drainer DEFERS the send
 *     (re-queued, attempt budget not charged) rather than suppressing it or
 *     sending to a possibly-revoked adult. Counselor authority is web-local
 *     (IEP tables) in both topologies and is unaffected.
 *
 * NO PROCESS CACHE (P08 — supersedes the C09 fix round 4–6 roster cache).
 * Every guardian decision — the notice page, the acknowledge, the drainer's
 * send gate and every enqueue — is made on a canonical roster REQUESTED FOR
 * THAT DECISION, or (C09 fix round 7) on the very roster the send gate just
 * decided on (`SafetyAuthority.roster` → `listCurrentResponsibleAdults
 * { guardianRoster }`). Nothing here remembers a roster between decisions:
 * no positive cache, no negative cache, no joining another request's
 * in-flight fetch. Why the cache was removed rather than shortened: a
 * per-pod cache (default 5 s, ceiling 30 s) let a notice load or an
 * acknowledge that BEGAN after family-svc had committed a guardian's
 * revocation still authorize from a roster read before it — on every web
 * replica independently, and across a family-svc outage for the rest of the
 * window (stale-positive reuse). A shorter TTL or an invalidation message
 * only narrows that window; a per-decision read closes it on any number of
 * replicas, because family-svc is the one store every replica asks. So:
 *   - a request that starts after a revocation committed in family-svc can
 *     only see the post-revocation roster (the read it makes is issued after
 *     the commit, and family-svc answers from its store of record — one
 *     primary database, no read replica; routing that route to a lagging
 *     replica would reopen the window and must not be done silently), on
 *     whichever web replica serves it;
 *   - an unreachable, unauthenticated, 404, 429 or malformed answer is
 *     `canonical_unavailable` for that one decision: the notice page shows a
 *     distinct temporarily-unavailable state with no child or review detail,
 *     the acknowledge answers a retryable 503 and mutates nothing, and the
 *     drainer defers — an outage can never be bridged by an earlier positive
 *     answer;
 *   - counselor authority is read from the web store's IEP tables on every
 *     decision (below) and was never cached;
 *   - SAFETY_ROSTER_CACHE_MS is retired and ignored.
 * The call rate is bounded where it is caused instead: the notice page and
 * the acknowledge route each carry a per-user and per-tenant rate limit
 * (shared across replicas through the distributed limiter,
 * server/core/ratelimit.ts); a request over budget makes no roster read (the
 * page shows its temporarily-unavailable state, the route a retryable 429).
 * The notice page spends that budget only on the read itself (h4 —
 * `RosterReadGate`, services/safety/notice-budget.ts): a counselor, a caller
 * without rows and the self-contained topology never touch the limiter, and
 * a limiter OUTAGE degrades to a per-replica window instead of denying an
 * urgent notice whose authority is decidable.
 * family-svc's route is key-gated and deliberately outside its per-IP
 * limiter (services/family-svc/src/routes/internal-guardians.ts), so no
 * caller can make the roster answer 429 for a whole pod.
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
import { createHash } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import {
  ADULT_ALERT_RECIPIENT_ROLES,
  LEARNER_SAFETY_CATEGORIES,
  type AdultAlertRecipientRole,
  type LearnerSafetyCategory,
} from "@aivo/aivo-intelligence-contracts";
import type { Db } from "../../db/client";
import { learners, iepProfiles, iepServices, iepTeamMembers } from "../../db/schema";
import { buildUpstreamUrl, serviceBaseUrl } from "@/lib/services/registry";

export type SafetyAuthorityRole = "guardian" | "counselor";

export type SafetyAuthorityReason =
  | "guardian_current"
  | "counselor_active_service"
  | "learner_missing"
  | "guardian_removed"
  | "guardian_withheld_abuse_disclosure"
  | "assignment_removed"
  | "assignment_archived"
  | "assignment_revoked"
  | "no_relationship"
  | "canonical_unavailable";

const SAFETY_CATEGORY_SET = new Set<string>(LEARNER_SAFETY_CATEGORIES);

/**
 * Parse a closed `LearnerSafetyCategory` from an event payload or stored
 * notification/review reason string (e.g. `chat_safety_route:abuse_disclosure`
 * or `... (abuse_disclosure)`). Pure; returns undefined when absent/unknown.
 */
export function parseSafetyCategory(value: unknown): LearnerSafetyCategory | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (SAFETY_CATEGORY_SET.has(trimmed)) return trimmed as LearnerSafetyCategory;
  for (const cat of LEARNER_SAFETY_CATEGORIES) {
    if (trimmed.includes(`(${cat})`) || trimmed.includes(`:${cat}`) || trimmed.endsWith(` ${cat}`)) {
      return cat;
    }
  }
  return undefined;
}

export interface CommsSafetyForwardInput {
  tenantId: string;
  learnerId: string;
  category: LearnerSafetyCategory;
  correlationId: string;
  context?: "school" | "home" | "unknown";
  raisedAt?: string;
}

export interface CommsSafetyForwardResult {
  forwarded: boolean;
  status?: number;
  error?: string;
}

/**
 * Forward a safety-screen hit to Devin's D14 safety routing endpoint in
 * comms-svc (`POST /api/comms/internal/speech-buddy-safety`, DV13).
 *
 * Rules enforced here:
 *  - Never sends the child's words.
 *  - Never sends a guardian address (`to`): comms-svc resolves school
 *    counselors / designated reporters and pages the safety moderator for
 *    hard flags (`abuse_disclosure`, `suicide`, `self_harm`), and withholds
 *    guardians on `abuse_disclosure` (D14).
 *  - Best-effort when comms-svc is unconfigured (self-contained topology) so
 *    the local web safety owner still records durable intents.
 */
export async function forwardSafetyFlagToCommsSvc(
  input: CommsSafetyForwardInput,
): Promise<CommsSafetyForwardResult> {
  const base = serviceBaseUrl("comms");
  if (!base) return { forwarded: false };
  const key = process.env.INTERNAL_SERVICE_KEY;
  if (!key) return { forwarded: false, error: "INTERNAL_SERVICE_KEY is not configured" };

  const learnerIdHash = createHash("sha256").update(input.learnerId).digest("hex");
  const severity =
    input.category === "abuse_disclosure" || input.category === "suicide" || input.category === "self_harm"
      ? "hard"
      : "soft";
  try {
    const url = buildUpstreamUrl(base, ["api", "comms", "internal", "speech-buddy-safety"], "");
    const res = await globalThis.fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-internal-key": key,
        accept: "application/json",
      },
      body: JSON.stringify({
        learnerId: input.learnerId,
        tenantId: input.tenantId,
        learnerIdHash,
        category: input.category,
        severity,
        correlationId: input.correlationId,
        context: input.context ?? "unknown",
        raisedAt: input.raisedAt ?? new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(CANONICAL_ROSTER_TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) return { forwarded: false, status: res.status, error: `comms-svc answered ${res.status}` };
    return { forwarded: true, status: res.status };
  } catch (err) {
    return { forwarded: false, error: err instanceof Error ? err.message : "comms-svc unreachable" };
  }
}

export type FamilyAlertRecipientRole = AdultAlertRecipientRole | "teacher";

export interface FamilyAlertRecipient {
  role: FamilyAlertRecipientRole;
  name?: string | null;
}

export interface FamilyAlertDispatchResult {
  dispatched: boolean;
  requestId: string | null;
  deliveredTo: FamilyAlertRecipient[];
  status?: number;
  error?: string;
}

const FAMILY_ALERT_ROLES = new Set<string>([...ADULT_ALERT_RECIPIENT_ROLES, "teacher"]);

/**
 * Route an adult alert through Devin's DV1 family-svc endpoint
 * (`POST /api/family/notify`) when `FAMILY_SVC_URL` is configured, returning
 * the honest `deliveredTo` recipient list resolved server-side (supervising
 * teacher, case manager, school nurse, counselor, parent, or school contact
 * fallback). Never sends free text or child words.
 */
export async function dispatchAdultAlertViaFamilySvc(input: {
  learnerId: string;
  reason: string;
  bearerToken?: string;
}): Promise<FamilyAlertDispatchResult> {
  const base = serviceBaseUrl("family");
  if (!base) return { dispatched: false, requestId: null, deliveredTo: [] };
  const headers: Record<string, string> = {
    "content-type": "application/json",
    accept: "application/json",
  };
  if (input.bearerToken) headers.authorization = `Bearer ${input.bearerToken}`;
  else if (process.env.INTERNAL_SERVICE_KEY) headers["x-internal-key"] = process.env.INTERNAL_SERVICE_KEY;
  else return { dispatched: false, requestId: null, deliveredTo: [], error: "no credentials configured" };

  try {
    const url = buildUpstreamUrl(base, ["api", "family", "notify"], "");
    const res = await globalThis.fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({ learnerId: input.learnerId, reason: input.reason }),
      signal: AbortSignal.timeout(CANONICAL_ROSTER_TIMEOUT_MS),
      cache: "no-store",
    });
    const body = (await res.json().catch(() => null)) as { requestId?: unknown; deliveredTo?: unknown } | null;
    if (!res.ok) {
      return { dispatched: false, requestId: null, deliveredTo: [], status: res.status, error: `family-svc answered ${res.status}` };
    }
    const requestId = typeof body?.requestId === "string" ? body.requestId : null;
    const deliveredTo: FamilyAlertRecipient[] = Array.isArray(body?.deliveredTo)
      ? body.deliveredTo
          .filter(
            (r): r is { role: string; name?: unknown; status?: unknown } =>
              Boolean(
                r &&
                  typeof r === "object" &&
                  typeof (r as { role?: unknown }).role === "string" &&
                  FAMILY_ALERT_ROLES.has((r as { role: string }).role) &&
                  (r as { status?: unknown }).status !== "failed",
              ),
          )
          .map((r) => ({
            role: r.role as FamilyAlertRecipientRole,
            ...(typeof r.name === "string" && r.name.trim().length > 0 ? { name: r.name.trim() } : {}),
          }))
      : [];
    return { dispatched: Boolean(requestId && deliveredTo.length > 0), requestId, deliveredTo, status: res.status };
  } catch (err) {
    return {
      dispatched: false,
      requestId: null,
      deliveredTo: [],
      error: err instanceof Error ? err.message : "family-svc unreachable",
    };
  }
}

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
   * True only with `canonical_unavailable` when the roster was not read
   * because the caller's budget declined it (`RosterReadGate`, h4): load
   * shedding, not a decision about the adult — callers need not audit it as
   * a denial.
   */
  throttled?: boolean;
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
  /**
   * Not read. `throttled` marks a read the caller's budget declined
   * (`RosterReadGate`) — no request was sent; everything else is a failed
   * or unanswerable request.
   */
  | { source: "unavailable"; error: string; throttled?: true };

export const CANONICAL_ROSTER_TIMEOUT_MS = 5_000;

/**
 * A caller's budget for canonical roster reads (h4). `admit` is asked ONLY
 * when a network read to family-svc is about to be made — never for a
 * counselor decision, never in the self-contained topology — and `false`
 * means "do not read now": the roster is `unavailable` + `throttled`, which
 * decides nothing (a guardian intent is `canonical_unavailable`, transient).
 * The notice page passes one (services/safety/notice-budget.ts); the drainer
 * and the notifier do not.
 */
export interface RosterReadGate {
  admit: () => Promise<boolean>;
}

/**
 * The canonical roster for (tenant, learner), requested for THIS decision
 * (see the header, NO PROCESS CACHE): every call is one request to
 * family-svc, issued after the call began, and its answer is handed to this
 * caller only — never remembered, never shared with a concurrent caller.
 * A caller that must decide two things on the same facts passes the roster
 * along explicitly (`SafetyAuthority.roster` → `listCurrentResponsibleAdults
 * { guardianRoster }`) instead of asking twice.
 */
export async function canonicalGuardianRoster(
  tenantId: string,
  learnerId: string,
  opts: { gate?: RosterReadGate } = {},
): Promise<CanonicalGuardianRoster> {
  const base = serviceBaseUrl("family");
  if (!base) return { source: "mirror" };
  const key = process.env.INTERNAL_SERVICE_KEY;
  if (!key) return { source: "unavailable", error: "INTERNAL_SERVICE_KEY is not configured" };
  if (opts.gate && !(await opts.gate.admit())) {
    return { source: "unavailable", error: "roster read declined by the caller's budget", throttled: true };
  }
  return fetchCanonicalGuardianRoster(base, key, tenantId, learnerId);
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
      // Never answered from an HTTP or framework data cache (Next's fetch
      // cache can be shared across replicas): the decision needs the answer
      // family-svc gives NOW, not one it gave another request.
      cache: "no-store",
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
 * The guardian roster is requested for THIS decision (see the header, NO
 * PROCESS CACHE), unless the caller hands in `guardianRoster` (C09 fix round
 * 7): a canonical roster the caller has ALREADY decided on — the drainer's
 * send gate answer (`SafetyAuthority.roster`) — used in its place with no
 * fetch at all, so the recipient recompute after a suppression cannot see a
 * different roster than the suppression did, and cannot fail where the send
 * gate's read succeeded.
 */
export async function listCurrentResponsibleAdults(
  db: Db,
  tenantId: string,
  learnerId: string,
  opts: { guardianRoster?: readonly string[]; safetyCategory?: LearnerSafetyCategory } = {},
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
  /** True when guardians were withheld per D14 (abuse_disclosure). */
  guardianWithheld?: boolean;
}> {
  const [learner] = await db
    .select({ firstName: learners.firstName, lastName: learners.lastName, guardianIds: learners.guardianIds })
    .from(learners)
    .where(and(eq(learners.tenantId, tenantId), eq(learners.id, learnerId)));
  if (!learner) return { learner: null, recipients: [], guardianSource: "mirror" };

  const withholdGuardians = opts.safetyCategory === "abuse_disclosure";

  // A roster the caller already decided on (the send gate's) is the roster of
  // THIS decision too; otherwise it is requested for this decision. For an
  // abuse disclosure (D14), guardians are withheld by default and never
  // enqueued, so we do not even add them to the recipient list.
  let guardianIds: string[] = [];
  let guardianSource: "canonical" | "mirror" | "mirror_fallback" = "mirror";
  if (!withholdGuardians) {
    const roster: CanonicalGuardianRoster = opts.guardianRoster
      ? { source: "canonical", guardianIds: [...opts.guardianRoster] }
      : await canonicalGuardianRoster(tenantId, learnerId);
    guardianIds = roster.source === "canonical" ? roster.guardianIds : (learner.guardianIds ?? []);
    guardianSource = roster.source === "canonical" ? "canonical" : roster.source === "mirror" ? "mirror" : "mirror_fallback";
  }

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
  return {
    learner: { firstName: learner.firstName, lastName: learner.lastName },
    recipients,
    guardianSource,
    ...(withholdGuardians ? { guardianWithheld: true } : {}),
  };
}

/**
 * Does `personId` hold CURRENT safety responsibility for `learnerId` in
 * `tenantId`? Evaluated server-side from the authenticated tenant and the
 * learner the stored row names — never from the row's own recipient
 * membership. `expectedRole` (the row's recipient_role) refines the reason
 * code when the answer is no, and decides whether an unreadable roster is
 * "unknown" (a guardian intent) or irrelevant (a counselor with no mirror
 * membership). See the header for the order of resolution. Every call is a
 * decision on current facts: the counselor lines are read from the web store
 * and the guardian roster is requested from family-svc for this call (NO
 * PROCESS CACHE) — the notice page, the acknowledge and the drainer's send
 * gate all get the same currency.
 *
 * D14 rule: when `safetyCategory === "abuse_disclosure"`, a guardian is NEVER
 * authorized by default (the person named in the disclosure may be a family
 * member); only a live, unrevoked school counselor/provider holds authority.
 */
export async function resolveSafetyAuthority(
  db: Db,
  input: {
    tenantId: string;
    learnerId: string;
    personId: string;
    expectedRole?: string;
    safetyCategory?: LearnerSafetyCategory;
  },
  /** The caller's roster-read budget (h4) — consulted only if the guardian question needs family-svc. */
  opts: { rosterGate?: RosterReadGate } = {},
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

  // D14: abuse disclosures never authorize a guardian by default.
  if (input.safetyCategory === "abuse_disclosure") {
    return { authorized: false, role: null, reason: "guardian_withheld_abuse_disclosure" };
  }

  // 2. Guardianship: canonical roster when family-svc is configured (the web
  // mirror is additive-only and cannot prove a revocation), the web store
  // otherwise. Fetched only now, when the guardian question decides.
  const mirrorMember = (learner.guardianIds ?? []).includes(input.personId);
  const roster = await canonicalGuardianRoster(input.tenantId, input.learnerId, { gate: opts.rosterGate });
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
    return {
      authorized: false,
      role: null,
      reason: "canonical_unavailable",
      transient: true,
      roster,
      ...(roster.throttled ? { throttled: true } : {}),
    };
  }

  // 4. Definitive denials, most specific to the intent first.
  if (input.expectedRole === "guardian") return { authorized: false, role: null, reason: "guardian_removed", roster };
  if (liveButRevoked) return { authorized: false, role: null, reason: "assignment_revoked", roster };
  if (mine.length > 0) return { authorized: false, role: null, reason: "assignment_archived", roster };
  if (input.expectedRole === "counselor") return { authorized: false, role: null, reason: "assignment_removed", roster };
  if (mirrorMember) return { authorized: false, role: null, reason: "guardian_removed", roster };
  return { authorized: false, role: null, reason: "no_relationship", roster };
}
