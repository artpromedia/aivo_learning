/**
 * IX04 — learner → LMS identity for a passback (contract §A3/§F4).
 *
 * The gradebook is addressed by the LMS's own user id (LTI `sub`, Google /
 * Canvas / Schoology user id). That id comes ONLY from `lms_user_links`
 * (written by identity-svc on a verified launch, or here — see below), scoped
 * by (tenant, provider, issuer, learner). Never from an event body.
 *
 * F4: for API providers the classroom-sync roster already resolved provider
 * student ids to AIVO learners (`integration_roster_mappings`, externalType
 * 'student', per connection). When no link exists yet and the tenant has a
 * LIVE student-data consent basis, the passback records that resolution as a
 * `matched_by:'roster'` link. Without a live basis nothing is linked.
 */
import { and, eq, isNull } from "drizzle-orm";
import {
  integrationRosterMappings,
  learners,
  lmsUserLinks,
  tenantStudentDataConsent,
  type LmsProvider,
} from "@aivo/db";

export async function hasLiveConsentBasis(db: any, tenantId: string): Promise<boolean> {
  const [c] = await db
    .select({ basis: tenantStudentDataConsent.basis })
    .from(tenantStudentDataConsent)
    .where(and(eq(tenantStudentDataConsent.tenantId, tenantId), isNull(tenantStudentDataConsent.revokedAt)))
    .limit(1);
  return !!c;
}

export interface LinkScope {
  tenantId: string;
  provider: LmsProvider;
  issuer: string;
  learnerId: string;
  /** API providers: the connection whose roster mapping may seed a link. */
  connectionId?: string | null;
}

/** The learner's external user id for this LMS instance, or null. */
export async function findLearnerExternalUserId(db: any, scope: LinkScope): Promise<string | null> {
  const [link] = await db
    .select({ externalUserId: lmsUserLinks.externalUserId })
    .from(lmsUserLinks)
    .where(
      and(
        eq(lmsUserLinks.tenantId, scope.tenantId),
        eq(lmsUserLinks.provider, scope.provider),
        eq(lmsUserLinks.issuer, scope.issuer),
        eq(lmsUserLinks.aivoLearnerId, scope.learnerId),
        eq(lmsUserLinks.aivoRole, "LEARNER"),
      ),
    )
    .limit(1);
  if (link?.externalUserId) return String(link.externalUserId);
  if (scope.provider === "lti" || !scope.connectionId) return null;
  return seedRosterLink(db, scope);
}

async function seedRosterLink(db: any, scope: LinkScope): Promise<string | null> {
  const [learner] = await db
    .select({ id: learners.id, userId: learners.userId })
    .from(learners)
    // Round 2 / R: no new roster link (so no grade passback to the
    // district's LMS) for a learner released from the district.
    .where(
      and(eq(learners.id, scope.learnerId), eq(learners.tenantId, scope.tenantId), isNull(learners.districtReleasedAt)),
    )
    .limit(1);
  if (!learner?.userId) return null;
  const [mapping] = await db
    .select({ externalId: integrationRosterMappings.externalId })
    .from(integrationRosterMappings)
    .where(
      and(
        eq(integrationRosterMappings.connectionId, scope.connectionId!),
        eq(integrationRosterMappings.externalType, "student"),
        eq(integrationRosterMappings.aivoId, scope.learnerId),
      ),
    )
    .limit(1);
  const externalUserId = mapping?.externalId ? String(mapping.externalId) : "";
  if (!externalUserId || externalUserId.length > 255) return null;
  if (!(await hasLiveConsentBasis(db, scope.tenantId))) return null;
  await db
    .insert(lmsUserLinks)
    .values({
      tenantId: scope.tenantId,
      provider: scope.provider,
      issuer: scope.issuer,
      externalUserId,
      aivoUserId: learner.userId,
      aivoLearnerId: scope.learnerId,
      aivoRole: "LEARNER",
      matchedBy: "roster",
    })
    .onConflictDoNothing();
  // Re-read: a conflicting identity row (another learner already holds this
  // external id, or this learner already holds another) must win, not ours.
  const [link] = await db
    .select({ externalUserId: lmsUserLinks.externalUserId })
    .from(lmsUserLinks)
    .where(
      and(
        eq(lmsUserLinks.tenantId, scope.tenantId),
        eq(lmsUserLinks.provider, scope.provider),
        eq(lmsUserLinks.issuer, scope.issuer),
        eq(lmsUserLinks.aivoLearnerId, scope.learnerId),
      ),
    )
    .limit(1);
  return link?.externalUserId ? String(link.externalUserId) : null;
}
