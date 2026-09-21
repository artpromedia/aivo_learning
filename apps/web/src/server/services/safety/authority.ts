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
 *        live parent seats + live guardian grants); [] when the learner is
 *        unknown to family-svc or has none
 *   anything else                   — unavailable (fail closed)
 *
 * Only ids leave this process: no learner name, no crisis text.
 */
export type CanonicalGuardianRoster =
  | { source: "canonical"; guardianIds: string[] }
  /** family-svc is not configured: the web store is the store of record. */
  | { source: "mirror" }
  | { source: "unavailable"; error: string };

export const CANONICAL_ROSTER_TIMEOUT_MS = 5_000;

export async function canonicalGuardianRoster(tenantId: string, learnerId: string): Promise<CanonicalGuardianRoster> {
  const base = serviceBaseUrl("family");
  if (!base) return { source: "mirror" };
  const key = process.env.INTERNAL_SERVICE_KEY;
  if (!key) return { source: "unavailable", error: "INTERNAL_SERVICE_KEY is not configured" };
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
 */
export async function listCurrentResponsibleAdults(
  db: Db,
  tenantId: string,
  learnerId: string,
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

  const roster = await canonicalGuardianRoster(tenantId, learnerId);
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
 * membership. `expectedRole` (the row's recipient_role) only refines the
 * reason code when the answer is no.
 */
export async function resolveSafetyAuthority(
  db: Db,
  input: { tenantId: string; learnerId: string; personId: string; expectedRole?: string },
): Promise<SafetyAuthority> {
  if (!input.personId || !input.learnerId) return { authorized: false, role: null, reason: "no_relationship" };
  const [learner] = await db
    .select({ guardianIds: learners.guardianIds })
    .from(learners)
    .where(and(eq(learners.tenantId, input.tenantId), eq(learners.id, input.learnerId)));
  if (!learner) return { authorized: false, role: null, reason: "learner_missing" };

  // Guardianship: canonical roster when family-svc is configured (the web
  // mirror is additive-only and cannot prove a revocation), the web store
  // otherwise. An unavailable canonical roster grants nothing.
  const roster = await canonicalGuardianRoster(input.tenantId, input.learnerId);
  const mirrorMember = (learner.guardianIds ?? []).includes(input.personId);
  if (roster.source === "canonical" ? roster.guardianIds.includes(input.personId) : roster.source === "mirror" && mirrorMember) {
    return { authorized: true, role: "guardian", reason: "guardian_current" };
  }

  const mine = (await providerLines(db, input.tenantId, input.learnerId)).filter((l) => l.providerId === input.personId);
  const live = mine.filter((l) => !isEnded(l));
  if (live.length > 0) {
    const revoked = await revokedPairs(db, input.tenantId, [...new Set(live.map((l) => l.profileId))]);
    if (live.some((l) => !revoked.has(`${l.profileId}:${l.providerId}`))) {
      return { authorized: true, role: "counselor", reason: "counselor_active_service" };
    }
    return { authorized: false, role: null, reason: "assignment_revoked" };
  }
  if (mine.length > 0) return { authorized: false, role: null, reason: "assignment_archived" };
  // No counselor relationship. If the canonical roster could not be read,
  // a claimed/mirrored guardian is neither confirmed nor refuted: say so.
  if (roster.source === "unavailable" && (mirrorMember || input.expectedRole === "guardian")) {
    return { authorized: false, role: null, reason: "canonical_unavailable", transient: true };
  }
  if (input.expectedRole === "guardian") return { authorized: false, role: null, reason: "guardian_removed" };
  if (input.expectedRole === "counselor") return { authorized: false, role: null, reason: "assignment_removed" };
  return { authorized: false, role: null, reason: "no_relationship" };
}
