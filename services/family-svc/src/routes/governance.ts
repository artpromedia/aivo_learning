import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { matchesInternalServiceToken } from "@aivo/security";
import {
  adultGuardianContactRequests,
  adultJourneyAudit,
  adultJourneyInvitations,
  adultJourneyMemberships,
  appendAudit,
  auditEvents,
  districtGuardianRosterContacts,
  facilitatorSessionCheckins,
  familyOnboardingRequests,
  householdOwnershipCases,
  learners,
  sponsorCohortLearners,
  verifiedParentMemberships,
} from "@aivo/db";
import { and, eq, inArray, or, sql } from "drizzle-orm";

const RECEIPT_VERSION = 1;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface GovernanceBody {
  subjectId?: string;
  subjectType?: string;
  tenantId?: string | null;
  dsarId?: string | null;
}

function checkInternalAuth(req: FastifyRequest, reply: FastifyReply): boolean {
  const token =
    (typeof req.headers["x-internal-key"] === "string" && req.headers["x-internal-key"]) ||
    (typeof req.headers.authorization === "string" &&
      req.headers.authorization.replace(/^Bearer\s+/i, "")) ||
    "";
  if (!matchesInternalServiceToken(token)) {
    reply.status(401).send({ error: "unauthorized" });
    return false;
  }
  return true;
}

async function resolveLearnerIds(
  db: any,
  subjectId: string,
  tenantId: string | null,
): Promise<string[]> {
  if (!UUID_RE.test(subjectId)) return [];
  const rows = await db
    .select({ id: learners.id })
    .from(learners)
    .where(
      and(
        or(eq(learners.id, subjectId), eq(learners.userId, subjectId)),
        tenantId && UUID_RE.test(tenantId) ? eq(learners.tenantId, tenantId) : undefined,
      ),
    );
  const ids = new Set<string>(rows.map((r: { id: string }) => r.id));
  ids.add(subjectId);
  return [...ids];
}

function pgUuidArraySql(ids: string[]) {
  return sql`ARRAY[${sql.join(
    ids.map((id) => sql`${id}::uuid`),
    sql`, `,
  )}]::uuid[]`;
}

/**
 * CMP8: Data-governance subscriber for family-svc covering all 8 migration-0430
 * adult-journey learner-scoped tables:
 *   - adult_guardian_contact_requests (export sanitized, erase hard-delete)
 *   - adult_journey_invitations (export sanitized, erase hard-delete)
 *   - adult_journey_memberships (export sanitized, erase hard-delete)
 *   - verified_parent_memberships (export sanitized, erase hard-delete)
 *   - district_guardian_roster_contacts (export sanitized, erase hard-delete)
 *   - family_onboarding_requests (export sanitized, erase hard-delete)
 *   - household_ownership_cases (export sanitized, erase scrubs learner_ids & deletes empty cases)
 *   - adult_journey_audit (export sanitized, erase anonymizes learner_id=NULL & metadata='{}')
 */
export async function registerFamilyGovernanceRoutes(app: FastifyInstance): Promise<void> {
  const db = (app as any).db;

  app.post(
    "/__governance/export",
    {
      schema: {
        hide: true,
        response: {
          200: { type: "object", additionalProperties: true },
          400: { type: "object", additionalProperties: true },
          401: { type: "object", additionalProperties: true },
        },
      },
    },
    async (req, reply) => {
    if (!checkInternalAuth(req, reply)) return;
    const body = (req.body ?? {}) as GovernanceBody;
    const subjectId = String(body.subjectId ?? "");
    const subjectType = String(body.subjectType ?? "learner");
    const tenantId = body.tenantId ?? null;
    const dsarId = body.dsarId ?? null;
    if (!subjectId) return reply.status(400).send({ error: "subjectId is required" });

    const learnerIds = await resolveLearnerIds(db, subjectId, tenantId);
    if (learnerIds.length === 0) {
      return reply.send({
        receiptVersion: RECEIPT_VERSION,
        ok: true,
        service: "family-svc",
        operation: "export",
        subjectId,
        subjectType,
        ...(tenantId !== null ? { tenantId } : {}),
        ...(dsarId !== null ? { dsarId } : {}),
        counts: {
          adult_guardian_contact_requests: 0,
          adult_journey_invitations: 0,
          adult_journey_memberships: 0,
          verified_parent_memberships: 0,
          district_guardian_roster_contacts: 0,
          family_onboarding_requests: 0,
          household_ownership_cases: 0,
          adult_journey_audit: 0,
        },
        anonymizedCounts: {},
        bundle: {
          adultGuardianContactRequests: [],
          adultJourneyInvitations: [],
          adultJourneyMemberships: [],
          verifiedParentMemberships: [],
          districtGuardianRosterContacts: [],
          familyOnboardingRequests: [],
          householdOwnershipCases: [],
          adultJourneyAudit: [],
        },
      });
    }

    const learnerArray = pgUuidArraySql(learnerIds);

    const contactRequests = await db
      .select({
        id: adultGuardianContactRequests.id,
        learnerId: adultGuardianContactRequests.learnerId,
        status: adultGuardianContactRequests.status,
        parentDecision: adultGuardianContactRequests.parentDecision,
        decidedAt: adultGuardianContactRequests.decidedAt,
      })
      .from(adultGuardianContactRequests)
      .where(inArray(adultGuardianContactRequests.learnerId, learnerIds));

    const invitations = await db
      .select({
        id: adultJourneyInvitations.id,
        learnerId: adultJourneyInvitations.learnerId,
        source: adultJourneyInvitations.source,
        flow: adultJourneyInvitations.flow,
        scopes: adultJourneyInvitations.scopes,
        durationId: adultJourneyInvitations.durationId,
        status: adultJourneyInvitations.status,
      })
      .from(adultJourneyInvitations)
      .where(inArray(adultJourneyInvitations.learnerId, learnerIds));

    const memberships = await db
      .select({
        id: adultJourneyMemberships.id,
        learnerId: adultJourneyMemberships.learnerId,
        source: adultJourneyMemberships.source,
        role: adultJourneyMemberships.role,
        originLabel: adultJourneyMemberships.originLabel,
        scopes: adultJourneyMemberships.scopes,
        durationId: adultJourneyMemberships.durationId,
        status: adultJourneyMemberships.status,
      })
      .from(adultJourneyMemberships)
      .where(inArray(adultJourneyMemberships.learnerId, learnerIds));

    const verifiedParents = await db
      .select({
        id: verifiedParentMemberships.id,
        learnerId: verifiedParentMemberships.learnerId,
        source: verifiedParentMemberships.source,
        authorityBasis: verifiedParentMemberships.authorityBasis,
        status: verifiedParentMemberships.status,
        verifiedAt: verifiedParentMemberships.verifiedAt,
      })
      .from(verifiedParentMemberships)
      .where(inArray(verifiedParentMemberships.learnerId, learnerIds));

    const rosterContacts = await db
      .select({
        id: districtGuardianRosterContacts.id,
        learnerId: districtGuardianRosterContacts.learnerId,
        standing: districtGuardianRosterContacts.standing,
        sourceSystem: districtGuardianRosterContacts.sourceSystem,
        issuedAt: districtGuardianRosterContacts.issuedAt,
        validUntil: districtGuardianRosterContacts.validUntil,
      })
      .from(districtGuardianRosterContacts)
      .where(inArray(districtGuardianRosterContacts.learnerId, learnerIds));

    const onboardingRequests = await db
      .select({
        id: familyOnboardingRequests.id,
        learnerId: familyOnboardingRequests.learnerId,
        learnerName: familyOnboardingRequests.learnerName,
        status: familyOnboardingRequests.status,
        createdAt: familyOnboardingRequests.createdAt,
      })
      .from(familyOnboardingRequests)
      .where(inArray(familyOnboardingRequests.learnerId, learnerIds));

    const ownershipCases = await db
      .select({
        id: householdOwnershipCases.id,
        kind: householdOwnershipCases.kind,
        status: householdOwnershipCases.status,
        decidedAt: householdOwnershipCases.decidedAt,
        createdAt: householdOwnershipCases.createdAt,
      })
      .from(householdOwnershipCases)
      .where(sql`${householdOwnershipCases.affectedLearnerIds} && ${learnerArray}`);

    const auditRows = await db
      .select({
        id: adultJourneyAudit.id,
        learnerId: adultJourneyAudit.learnerId,
        targetType: adultJourneyAudit.targetType,
        operation: adultJourneyAudit.operation,
        createdAt: adultJourneyAudit.createdAt,
      })
      .from(adultJourneyAudit)
      .where(inArray(adultJourneyAudit.learnerId, learnerIds));

    const cohortMemberships = await db
      .select({
        id: sponsorCohortLearners.id,
        cohortId: sponsorCohortLearners.cohortId,
        learnerId: sponsorCohortLearners.learnerId,
        approvedSupportCue: sponsorCohortLearners.approvedSupportCue,
        status: sponsorCohortLearners.status,
        createdAt: sponsorCohortLearners.createdAt,
      })
      .from(sponsorCohortLearners)
      .where(inArray(sponsorCohortLearners.learnerId, learnerIds));

    const facilitatorCheckins = await db
      .select({
        id: facilitatorSessionCheckins.id,
        cohortId: facilitatorSessionCheckins.cohortId,
        learnerId: facilitatorSessionCheckins.learnerId,
        mode: facilitatorSessionCheckins.mode,
        note: facilitatorSessionCheckins.note,
        needsCalmSupport: facilitatorSessionCheckins.needsCalmSupport,
        createdAt: facilitatorSessionCheckins.createdAt,
      })
      .from(facilitatorSessionCheckins)
      .where(inArray(facilitatorSessionCheckins.learnerId, learnerIds));

    const exportCounts = {
      adult_guardian_contact_requests: contactRequests.length,
      adult_journey_invitations: invitations.length,
      adult_journey_memberships: memberships.length,
      verified_parent_memberships: verifiedParents.length,
      district_guardian_roster_contacts: rosterContacts.length,
      family_onboarding_requests: onboardingRequests.length,
      household_ownership_cases: ownershipCases.length,
      adult_journey_audit: auditRows.length,
      sponsor_cohort_learners: cohortMemberships.length,
      facilitator_session_checkins: facilitatorCheckins.length,
    };

    const [exportTenantRow] =
      tenantId && UUID_RE.test(tenantId)
        ? [{ tenantId }]
        : await db
            .select({ tenantId: learners.tenantId })
            .from(learners)
            .where(inArray(learners.id, learnerIds))
            .limit(1);
    if (exportTenantRow?.tenantId) {
      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: exportTenantRow.tenantId,
        userId: null,
        onBehalfOfId: null,
        eventType: "GOVERNANCE_FAMILY_DSAR_EXPORT",
        resourceType: "dsar_subject",
        resourceId: dsarId ?? subjectId,
        details: { subjectType, dsarId, counts: exportCounts },
      });
    }

    return reply.send({
      receiptVersion: RECEIPT_VERSION,
      ok: true,
      service: "family-svc",
      operation: "export",
      subjectId,
      subjectType,
      ...(tenantId !== null ? { tenantId } : {}),
      ...(dsarId !== null ? { dsarId } : {}),
      counts: exportCounts,
      anonymizedCounts: {},
      bundle: {
        adultGuardianContactRequests: contactRequests,
        adultJourneyInvitations: invitations,
        adultJourneyMemberships: memberships,
        verifiedParentMemberships: verifiedParents,
        districtGuardianRosterContacts: rosterContacts,
        familyOnboardingRequests: onboardingRequests,
        householdOwnershipCases: ownershipCases,
        adultJourneyAudit: auditRows,
        sponsorCohortLearners: cohortMemberships,
        facilitatorSessionCheckins: facilitatorCheckins,
      },
    });
  });

  app.post(
    "/__governance/erase",
    {
      schema: {
        hide: true,
        response: {
          200: { type: "object", additionalProperties: true },
          400: { type: "object", additionalProperties: true },
          401: { type: "object", additionalProperties: true },
        },
      },
    },
    async (req, reply) => {
    if (!checkInternalAuth(req, reply)) return;
    const body = (req.body ?? {}) as GovernanceBody;
    const subjectId = String(body.subjectId ?? "");
    const subjectType = String(body.subjectType ?? "learner");
    const tenantId = body.tenantId ?? null;
    const dsarId = body.dsarId ?? null;
    if (!subjectId) return reply.status(400).send({ error: "subjectId is required" });

    const learnerIds = await resolveLearnerIds(db, subjectId, tenantId);
    if (learnerIds.length === 0) {
      return reply.send({
        receiptVersion: RECEIPT_VERSION,
        ok: true,
        service: "family-svc",
        operation: "erase",
        subjectId,
        subjectType,
        ...(tenantId !== null ? { tenantId } : {}),
        ...(dsarId !== null ? { dsarId } : {}),
        counts: {
          adult_guardian_contact_requests: 0,
          adult_journey_invitations: 0,
          adult_journey_memberships: 0,
          verified_parent_memberships: 0,
          district_guardian_roster_contacts: 0,
          family_onboarding_requests: 0,
          household_ownership_cases: 0,
        },
        anonymizedCounts: {
          household_ownership_cases: 0,
          adult_journey_audit: 0,
        },
      });
    }

    const learnerArray = pgUuidArraySql(learnerIds);

    // Delete child FK holders before parent memberships.
    const delRequests = await db
      .delete(adultGuardianContactRequests)
      .where(inArray(adultGuardianContactRequests.learnerId, learnerIds))
      .returning({ id: adultGuardianContactRequests.id });

    const delInvites = await db
      .delete(adultJourneyInvitations)
      .where(inArray(adultJourneyInvitations.learnerId, learnerIds))
      .returning({ id: adultJourneyInvitations.id });

    const delMemberships = await db
      .delete(adultJourneyMemberships)
      .where(inArray(adultJourneyMemberships.learnerId, learnerIds))
      .returning({ id: adultJourneyMemberships.id });

    const delVerifiedParents = await db
      .delete(verifiedParentMemberships)
      .where(inArray(verifiedParentMemberships.learnerId, learnerIds))
      .returning({ id: verifiedParentMemberships.id });

    const delRosterContacts = await db
      .delete(districtGuardianRosterContacts)
      .where(inArray(districtGuardianRosterContacts.learnerId, learnerIds))
      .returning({ id: districtGuardianRosterContacts.id });

    const delOnboardingRequests = await db
      .delete(familyOnboardingRequests)
      .where(inArray(familyOnboardingRequests.learnerId, learnerIds))
      .returning({ id: familyOnboardingRequests.id });

    // Scrub erased learner IDs from household_ownership_cases; delete any case left empty.
    const scrubbedCases = await db
      .update(householdOwnershipCases)
      .set({
        affectedLearnerIds: sql`ARRAY(SELECT x FROM unnest(${householdOwnershipCases.affectedLearnerIds}) AS x WHERE NOT (x = ANY(${learnerArray})))`,
      })
      .where(sql`${householdOwnershipCases.affectedLearnerIds} && ${learnerArray}`)
      .returning({
        id: householdOwnershipCases.id,
        affectedLearnerIds: householdOwnershipCases.affectedLearnerIds,
      });

    const emptyCaseIds = scrubbedCases
      .filter((c: { affectedLearnerIds: string[] }) => c.affectedLearnerIds.length === 0)
      .map((c: { id: string }) => c.id);

    const delEmptyCases =
      emptyCaseIds.length > 0
        ? await db
            .delete(householdOwnershipCases)
            .where(inArray(householdOwnershipCases.id, emptyCaseIds))
            .returning({ id: householdOwnershipCases.id })
        : [];

    const trimmedCaseCount = scrubbedCases.length - delEmptyCases.length;

    // Anonymize audit trail in place (retain compliance event history, scrub learner link & metadata).
    const anonAudit = await db
      .update(adultJourneyAudit)
      .set({ learnerId: null, metadata: sql`'{}'::jsonb` })
      .where(inArray(adultJourneyAudit.learnerId, learnerIds))
      .returning({ id: adultJourneyAudit.id });

    const delFacilitatorCheckins = await db
      .delete(facilitatorSessionCheckins)
      .where(inArray(facilitatorSessionCheckins.learnerId, learnerIds))
      .returning({ id: facilitatorSessionCheckins.id });

    const delCohortLearners = await db
      .delete(sponsorCohortLearners)
      .where(inArray(sponsorCohortLearners.learnerId, learnerIds))
      .returning({ id: sponsorCohortLearners.id });

    const eraseCounts = {
      adult_guardian_contact_requests: delRequests.length,
      adult_journey_invitations: delInvites.length,
      adult_journey_memberships: delMemberships.length,
      verified_parent_memberships: delVerifiedParents.length,
      district_guardian_roster_contacts: delRosterContacts.length,
      family_onboarding_requests: delOnboardingRequests.length,
      household_ownership_cases: delEmptyCases.length,
      sponsor_cohort_learners: delCohortLearners.length,
      facilitator_session_checkins: delFacilitatorCheckins.length,
    };

    const [eraseTenantRow] =
      tenantId && UUID_RE.test(tenantId)
        ? [{ tenantId }]
        : await db
            .select({ tenantId: learners.tenantId })
            .from(learners)
            .where(inArray(learners.id, learnerIds))
            .limit(1);
    if (eraseTenantRow?.tenantId) {
      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: eraseTenantRow.tenantId,
        userId: null,
        onBehalfOfId: null,
        eventType: "GOVERNANCE_FAMILY_DSAR_ERASE",
        resourceType: "dsar_subject",
        resourceId: dsarId ?? subjectId,
        details: {
          subjectType,
          dsarId,
          counts: eraseCounts,
          anonymizedCounts: {
            household_ownership_cases: trimmedCaseCount,
            adult_journey_audit: anonAudit.length,
          },
        },
      });
    }

    return reply.send({
      receiptVersion: RECEIPT_VERSION,
      ok: true,
      service: "family-svc",
      operation: "erase",
      subjectId,
      subjectType,
      ...(tenantId !== null ? { tenantId } : {}),
      ...(dsarId !== null ? { dsarId } : {}),
      counts: eraseCounts,
      anonymizedCounts: {
        household_ownership_cases: trimmedCaseCount,
        adult_journey_audit: anonAudit.length,
      },
    });
  });
}
