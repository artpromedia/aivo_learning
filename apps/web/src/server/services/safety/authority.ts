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
 * The canonical relationships are the same ones core/scope.ts uses for every
 * learner read (F-15): a guardian is a member of `learners.guardianIds`; an
 * assigned counselor holds an IEP service line (`iep_services.provider_id`)
 * on a profile of the learner that is not archived/superseded, and whose
 * team-member relationship, when one is recorded, has not been revoked
 * (`iep_team_members.active = false`). An archived or superseded service line
 * cannot create a current safety duty. Former staff keep their tenant account
 * (people row) and lose child access the moment the relationship goes.
 *
 * Reason codes (also written to safety_notifications.suppressed_reason and
 * to the audit chain, never with learner text):
 *   guardian_current          authorized — current guardian of the learner
 *   counselor_active_service  authorized — provider on a live service line
 *   learner_missing           the learner row is gone from this tenant
 *   guardian_removed          the adult is no longer in guardianIds
 *   assignment_removed        no service line names this provider any more
 *   assignment_archived       only archived/superseded profiles name them
 *   assignment_revoked        the team-member relationship was revoked
 *   no_relationship           never had either relationship in this tenant
 */
import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "../../db/client";
import { learners, iepProfiles, iepServices, iepTeamMembers } from "../../db/schema";

export type SafetyAuthorityRole = "guardian" | "counselor";

export type SafetyAuthorityReason =
  | "guardian_current"
  | "counselor_active_service"
  | "learner_missing"
  | "guardian_removed"
  | "assignment_removed"
  | "assignment_archived"
  | "assignment_revoked"
  | "no_relationship";

export interface SafetyAuthority {
  authorized: boolean;
  /** The role the CURRENT relationship grants; null when unauthorized. */
  role: SafetyAuthorityRole | null;
  reason: SafetyAuthorityReason;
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
): Promise<{ learner: { firstName: string; lastName: string } | null; recipients: ResponsibleAdult[] }> {
  const [learner] = await db
    .select({ firstName: learners.firstName, lastName: learners.lastName, guardianIds: learners.guardianIds })
    .from(learners)
    .where(and(eq(learners.tenantId, tenantId), eq(learners.id, learnerId)));
  if (!learner) return { learner: null, recipients: [] };

  const lines = (await providerLines(db, tenantId, learnerId)).filter((l) => !isEnded(l) && l.providerId);
  const revoked = await revokedPairs(db, tenantId, [...new Set(lines.map((l) => l.profileId))]);

  const seen = new Set<string>();
  const recipients: ResponsibleAdult[] = [];
  for (const id of learner.guardianIds ?? []) {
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
  return { learner: { firstName: learner.firstName, lastName: learner.lastName }, recipients };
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

  if ((learner.guardianIds ?? []).includes(input.personId)) {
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
  if (input.expectedRole === "guardian") return { authorized: false, role: null, reason: "guardian_removed" };
  if (input.expectedRole === "counselor") return { authorized: false, role: null, reason: "assignment_removed" };
  return { authorized: false, role: null, reason: "no_relationship" };
}
