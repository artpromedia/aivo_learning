import type { FastifyInstance } from "fastify";
import {
  exportProjection,
  registerGovernanceSubscriber,
  type GovernanceSubjectRequest,
  type EraseResult,
  type ExportResult,
} from "@aivo/enterprise-core";
import {
  aacSyncState,
  aacVocabulary,
  aacVocabularyLocaleRepairs,
  externalLearnerAssignments,
  externalSubmissions,
  familySettings,
  integrationFamilyNotices,
  integrationOauthTransactions,
  learnerInstructionalQueue,
  lmsPassbackAttempts,
  lmsUserLinks,
  rosterEntityLinks,
  rosterGuardianContacts,
} from "@aivo/db";
import { and, eq, isNull, or } from "drizzle-orm";
import type { Database } from "@aivo/db";

/**
 * GL-F03: `familySettings.coughdropApiKeyEncrypted` is an INTEGRATION
 * CREDENTIAL for a third-party AAC vendor — the pre-fix select-all export
 * put it in the subject's downloadable bundle. Allowlists are explicit and
 * projected at the query, so it never leaves the database and a new column
 * is excluded until someone adds it here deliberately. The subject keeps
 * the vendor preference and account linkage that tell them WHAT is
 * connected, without the key that connects it.
 *
 * A06: Also include subject-linked `lmsUserLinks` (external LMS user identity
 * binding, matched by `aivoUserId` or `aivoLearnerId`), non-secret metadata
 * fields from `integrationOauthTransactions` (`initiatedBy`, excluding
 * `pkceVerifierEncrypted`, `stateHash`, `sessionBindingHash`), and the
 * subject-linked classroom-sync / passback / roster-entity tables
 * (`externalLearnerAssignments`, `externalSubmissions`,
 * `learnerInstructionalQueue`, `lmsPassbackAttempts`, `rosterEntityLinks`),
 * while leaving tenant-owned `integration_connections`, `lms_assignments`,
 * courses, and content alignments intact.
 */
const EXPORT_FIELDS = {
  aacVocabularyLocaleRepairs: ["id", "learnerId", "vocabularyId", "locale", "label", "symbolKey", "kind", "repairedAt"],
  familySettings: ["id", "userId", "coughdropUserId", "aacVendorPreference", "updatedAt"],
  aacSyncState: [
    "id",
    "learnerId",
    "vendor",
    "externalBoardId",
    "lastSyncAt",
    "syncStatus",
    "errorMessage",
    "createdAt",
    "updatedAt",
  ],
  aacVocabulary: [
    "id",
    "learnerId",
    "locale",
    "label",
    "symbolKey",
    "kind",
    "gridRow",
    "gridCol",
    "backgroundColor",
    "createdAt",
    "updatedAt",
  ],
  lmsUserLinks: [
    "id",
    "tenantId",
    "provider",
    "issuer",
    "externalUserId",
    "aivoUserId",
    "aivoLearnerId",
    "aivoRole",
    "matchedBy",
    "lastSeenAt",
    "createdAt",
    "updatedAt",
  ],
  integrationOauthTransactions: [
    "id",
    "tenantId",
    "connectorId",
    "initiatedBy",
    "redirectUri",
    "clientConnectionId",
    "expiresAt",
    "consumedAt",
    "createdAt",
  ],
  externalLearnerAssignments: [
    "id",
    "tenantId",
    "classworkItemId",
    "learnerId",
    "providerUserId",
    "sourceState",
    "assignedAt",
    "dueAt",
    "sourceUpdatedAt",
    "deletedAt",
    "createdAt",
    "updatedAt",
  ],
  externalSubmissions: [
    "id",
    "tenantId",
    "classworkItemId",
    "learnerId",
    "externalId",
    "sourceState",
    "late",
    "missing",
    "draftGrade",
    "assignedGrade",
    "submittedAt",
    "returnedAt",
    "sourceUpdatedAt",
    "attachments",
    "alternateUrl",
    "metadata",
    "deletedAt",
    "createdAt",
    "updatedAt",
  ],
  learnerInstructionalQueue: [
    "id",
    "tenantId",
    "learnerId",
    "sourceType",
    "itemKey",
    "classworkItemId",
    "alignmentId",
    "curriculumObjectiveId",
    "priority",
    "priorityReason",
    "availableAt",
    "dueAt",
    "state",
    "provenance",
    "selectedAt",
    "supersededAt",
    "createdAt",
    "updatedAt",
  ],
  lmsPassbackAttempts: [
    "id",
    "tenantId",
    "assignmentId",
    "learnerId",
    "sourceEventType",
    "sourceEventId",
    "idempotencyKey",
    "status",
    "attempts",
    "maxAttempts",
    "nextAttemptAt",
    "lastStatusCode",
    "lastError",
    "scoreBasis",
    "basisReason",
    "scoreGiven",
    "scoreMaximum",
    "activityProgress",
    "gradingProgress",
    "occurredAt",
    "postedAt",
    "createdAt",
    "updatedAt",
  ],
  rosterEntityLinks: [
    "id",
    "tenantId",
    "provider",
    "entityKind",
    "sourcedId",
    "schoolId",
    "classroomId",
    "enrollmentId",
    "userId",
    "attributes",
    "status",
    "deactivatedAt",
    "createdAt",
    "updatedAt",
  ],
  // D20 (0518). The guardian contact a district roster provider sent for this
  // learner, and the family notice that told the guardian about the provider.
  rosterGuardianContacts: [
    "id",
    "tenantId",
    "provider",
    "externalContactId",
    "externalStudentId",
    "learnerId",
    "fullName",
    "email",
    "phone",
    "relationship",
    "status",
    "lastSyncedAt",
    "createdAt",
    "updatedAt",
  ],
  integrationFamilyNotices: [
    "id",
    "tenantId",
    "connectionId",
    "learnerId",
    "guardianContactId",
    "recipientEmail",
    "providerDisplayName",
    "noticeKind",
    "deliveryStatus",
    "sentAt",
    "createdAt",
  ],
} as const;

/**
 * D20, counsel 2026-12-15: when a learner is erased, the provider's student id
 * and the guardian contact go at once; no row may keep the student id without
 * the learner. A contact row is one (guardian, student) pair, so a guardian
 * linked to another learner keeps that learner's row. The notices go first so
 * the contact delete has no notice to update (the erasure fence checks updates).
 * Rows of the same provider student whose learner link was already cleared
 * (`learner_id` is set null when a learner row is deleted) go too.
 */
export async function eraseGuardianRecords(db: Database, uid: string) {
  // One transaction: the unlinked rows are found by the provider student ids
  // on the linked rows, so if the unlinked delete fails the linked delete
  // rolls back with it and a retry still finds the ids.
  return db.transaction(async (tx) => eraseGuardianRecordsIn(tx, uid));
}

async function eraseGuardianRecordsIn(
  db: Pick<Database, "delete">,
  uid: string,
): Promise<{ notices: number; contacts: number }> {
  const notices = await db
    .delete(integrationFamilyNotices)
    .where(eq(integrationFamilyNotices.learnerId, uid))
    .returning({ id: integrationFamilyNotices.id });
  const contacts = await db
    .delete(rosterGuardianContacts)
    .where(eq(rosterGuardianContacts.learnerId, uid))
    .returning({
      id: rosterGuardianContacts.id,
      tenantId: rosterGuardianContacts.tenantId,
      provider: rosterGuardianContacts.provider,
      externalStudentId: rosterGuardianContacts.externalStudentId,
    });
  let unlinked = 0;
  const students = new Map(
    contacts.map((c) => [`${c.tenantId}\u0000${c.provider}\u0000${c.externalStudentId}`, c]),
  );
  for (const c of students.values()) {
    const removed = await db
      .delete(rosterGuardianContacts)
      .where(
        and(
          eq(rosterGuardianContacts.tenantId, c.tenantId),
          eq(rosterGuardianContacts.provider, c.provider),
          eq(rosterGuardianContacts.externalStudentId, c.externalStudentId),
          isNull(rosterGuardianContacts.learnerId),
        ),
      )
      .returning({ id: rosterGuardianContacts.id });
    unlinked += removed.length;
  }
  return { notices: notices.length, contacts: contacts.length + unlinked };
}

export function registerGovernanceRoutes(app: FastifyInstance, db: Database | undefined): void {
  registerGovernanceSubscriber(app, {
    service: "integration-svc",

    async erase(req: GovernanceSubjectRequest): Promise<EraseResult> {
      if (!db) return { counts: {} };
      const uid = req.subjectId;

      // subjectId is a userId for familySettings/lms_user_links/oauth_tx/roster_entity_links;
      // for AAC, classroom-sync, passback, and lms_user_links.aivo_learner_id it may be a learnerId.
      const [
        famSettings,
        aacSync,
        aacVocab,
        lmsLinks,
        oauthTx,
        extAssignments,
        extSubmissions,
        instQueue,
        passbackAttempts,
        rosterLinks,
        aacRepairs,
      ] = await Promise.all([
        db
          .delete(familySettings)
          .where(eq(familySettings.userId, uid))
          .returning({ id: familySettings.id }),
        db
          .delete(aacSyncState)
          .where(eq(aacSyncState.learnerId, uid))
          .returning({ id: aacSyncState.id }),
        db
          .delete(aacVocabulary)
          .where(eq(aacVocabulary.learnerId, uid))
          .returning({ id: aacVocabulary.id }),
        db
          .delete(lmsUserLinks)
          .where(or(eq(lmsUserLinks.aivoUserId, uid), eq(lmsUserLinks.aivoLearnerId, uid)))
          .returning({ id: lmsUserLinks.id }),
        db
          .delete(integrationOauthTransactions)
          .where(eq(integrationOauthTransactions.initiatedBy, uid))
          .returning({ id: integrationOauthTransactions.id }),
        db
          .delete(externalLearnerAssignments)
          .where(eq(externalLearnerAssignments.learnerId, uid))
          .returning({ id: externalLearnerAssignments.id }),
        db
          .delete(externalSubmissions)
          .where(eq(externalSubmissions.learnerId, uid))
          .returning({ id: externalSubmissions.id }),
        db
          .delete(learnerInstructionalQueue)
          .where(eq(learnerInstructionalQueue.learnerId, uid))
          .returning({ id: learnerInstructionalQueue.id }),
        db
          .delete(lmsPassbackAttempts)
          .where(eq(lmsPassbackAttempts.learnerId, uid))
          .returning({ id: lmsPassbackAttempts.id }),
        db
          .delete(rosterEntityLinks)
          .where(eq(rosterEntityLinks.userId, uid))
          .returning({ id: rosterEntityLinks.id }),
        // 0479's backup of repaired AAC rows is the learner's data too.
        db
          .delete(aacVocabularyLocaleRepairs)
          .where(eq(aacVocabularyLocaleRepairs.learnerId, uid))
          .returning({ id: aacVocabularyLocaleRepairs.id }),
      ]);
      const guardian = await eraseGuardianRecords(db, uid);

      return {
        counts: {
          family_settings: famSettings.length,
          aac_sync_state: aacSync.length,
          aac_vocabulary: aacVocab.length,
          lms_user_links: lmsLinks.length,
          integration_oauth_transactions: oauthTx.length,
          external_learner_assignments: extAssignments.length,
          external_submissions: extSubmissions.length,
          learner_instructional_queue: instQueue.length,
          lms_passback_attempts: passbackAttempts.length,
          roster_entity_links: rosterLinks.length,
          aac_vocabulary_locale_repairs: aacRepairs.length,
          roster_guardian_contacts: guardian.contacts,
          integration_family_notices: guardian.notices,
        },
      };
    },

    async export(req: GovernanceSubjectRequest): Promise<ExportResult> {
      if (!db) return { counts: {}, bundle: {} };
      const uid = req.subjectId;

      const [
        famSettings,
        aacSync,
        aacVocab,
        lmsLinks,
        oauthTx,
        extAssignments,
        extSubmissions,
        instQueue,
        passbackAttempts,
        rosterLinks,
        aacRepairs,
        guardianContacts,
        familyNotices,
      ] = await Promise.all([
        db
          .select(exportProjection(familySettings, EXPORT_FIELDS.familySettings))
          .from(familySettings)
          .where(eq(familySettings.userId, uid)),
        db
          .select(exportProjection(aacSyncState, EXPORT_FIELDS.aacSyncState))
          .from(aacSyncState)
          .where(eq(aacSyncState.learnerId, uid)),
        db
          .select(exportProjection(aacVocabulary, EXPORT_FIELDS.aacVocabulary))
          .from(aacVocabulary)
          .where(eq(aacVocabulary.learnerId, uid)),
        db
          .select(exportProjection(lmsUserLinks, EXPORT_FIELDS.lmsUserLinks))
          .from(lmsUserLinks)
          .where(or(eq(lmsUserLinks.aivoUserId, uid), eq(lmsUserLinks.aivoLearnerId, uid))),
        db
          .select(
            exportProjection(
              integrationOauthTransactions,
              EXPORT_FIELDS.integrationOauthTransactions,
            ),
          )
          .from(integrationOauthTransactions)
          .where(eq(integrationOauthTransactions.initiatedBy, uid)),
        db
          .select(
            exportProjection(externalLearnerAssignments, EXPORT_FIELDS.externalLearnerAssignments),
          )
          .from(externalLearnerAssignments)
          .where(eq(externalLearnerAssignments.learnerId, uid)),
        db
          .select(exportProjection(externalSubmissions, EXPORT_FIELDS.externalSubmissions))
          .from(externalSubmissions)
          .where(eq(externalSubmissions.learnerId, uid)),
        db
          .select(
            exportProjection(learnerInstructionalQueue, EXPORT_FIELDS.learnerInstructionalQueue),
          )
          .from(learnerInstructionalQueue)
          .where(eq(learnerInstructionalQueue.learnerId, uid)),
        db
          .select(exportProjection(lmsPassbackAttempts, EXPORT_FIELDS.lmsPassbackAttempts))
          .from(lmsPassbackAttempts)
          .where(eq(lmsPassbackAttempts.learnerId, uid)),
        db
          .select(exportProjection(rosterEntityLinks, EXPORT_FIELDS.rosterEntityLinks))
          .from(rosterEntityLinks)
          .where(eq(rosterEntityLinks.userId, uid)),
        db
          .select(exportProjection(aacVocabularyLocaleRepairs, EXPORT_FIELDS.aacVocabularyLocaleRepairs))
          .from(aacVocabularyLocaleRepairs)
          .where(eq(aacVocabularyLocaleRepairs.learnerId, uid)),
        db
          .select(exportProjection(rosterGuardianContacts, EXPORT_FIELDS.rosterGuardianContacts))
          .from(rosterGuardianContacts)
          .where(eq(rosterGuardianContacts.learnerId, uid)),
        db
          .select(exportProjection(integrationFamilyNotices, EXPORT_FIELDS.integrationFamilyNotices))
          .from(integrationFamilyNotices)
          .where(eq(integrationFamilyNotices.learnerId, uid)),
      ]);

      return {
        counts: {
          family_settings: famSettings.length,
          aac_sync_state: aacSync.length,
          aac_vocabulary: aacVocab.length,
          lms_user_links: lmsLinks.length,
          integration_oauth_transactions: oauthTx.length,
          external_learner_assignments: extAssignments.length,
          external_submissions: extSubmissions.length,
          learner_instructional_queue: instQueue.length,
          lms_passback_attempts: passbackAttempts.length,
          roster_entity_links: rosterLinks.length,
          aac_vocabulary_locale_repairs: aacRepairs.length,
          roster_guardian_contacts: guardianContacts.length,
          integration_family_notices: familyNotices.length,
        },
        bundle: {
          family_settings: famSettings,
          aac_sync_state: aacSync,
          aac_vocabulary: aacVocab,
          lms_user_links: lmsLinks,
          integration_oauth_transactions: oauthTx,
          external_learner_assignments: extAssignments,
          external_submissions: extSubmissions,
          learner_instructional_queue: instQueue,
          lms_passback_attempts: passbackAttempts,
          roster_entity_links: rosterLinks,
          aac_vocabulary_locale_repairs: aacRepairs,
          roster_guardian_contacts: guardianContacts,
          integration_family_notices: familyNotices,
        },
      };
    },
  });
}
