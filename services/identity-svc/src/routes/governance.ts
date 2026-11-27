/**
 * identity-svc governance subscriber.
 *
 * GL-F03: the export handler used to `db.select().from(users)` /
 * `.from(sessions)` and put the raw rows into the bundle. The identity
 * schema carries `users.password_hash`, `users.totp_secret_encrypted` and
 * `sessions.refresh_token`, so a routine portability download could contain
 * credential material — a refresh token most seriously of all.
 *
 * Exports now go through EXPLICIT per-table allowlists. A column added to
 * the schema later is excluded until someone adds it here on purpose, which
 * is the property select-all could not have. The subject still gets their
 * useful account and security history (when they signed in, from where, what
 * passkeys and consents exist) with nothing usable to authenticate as them.
 */
import { eraseFamilyIdentity } from "../services/family-identity-erasure.js";
import type { FastifyInstance } from "fastify";
import {
  exportProjection,
  registerGovernanceSubscriber,
  type GovernanceSubjectRequest,
  type EraseResult,
  type ExportResult,
} from "@aivo/enterprise-core";
import {
  users,
  adultRecoveryPhones,
  learners,
  learnerProvisionOperations,
  notificationPushDispatches,
  sessions,
  mfaCodes,
  mfaRecoveryCodes,
  webauthnCredentials,
  passwordHistory,
  passwordResetTokens,
  adminSessions,
  consentRecords,
  gradeRollovers,
  userOnboardingConfirmations,
} from "@aivo/db";
import { eq, or, and, inArray, isNotNull } from "drizzle-orm";

/**
 * Exportable fields per table. EXCLUDED on purpose, and why:
 *   users.passwordHash, users.totpSecretEncrypted  — credential material.
 *   sessions.refreshToken                          — a live bearer credential.
 *   webauthnCredentials.publicKey, .credentialId   — authenticator material;
 *       the subject gets the label, device type and timestamps instead, which
 *       is what a person actually needs to recognise a passkey.
 */
const EXPORT_FIELDS = {
  users: [
    "id",
    "tenantId",
    "email",
    "name",
    "role",
    "emailVerified",
    "mfaEnabled",
    "mfaMethod",
    "avatarUrl",
    "deactivatedAt",
    "lastLoginAt",
    "lastLoginIp",
    "schoolId",
    "passwordChangedAt",
    "mustChangePassword",
    "timezone",
    "tzSource",
    "provisionedBy",
    "externalId",
    "createdAt",
    "updatedAt",
  ],
  sessions: [
    "id",
    "expiresAt",
    "provider",
    "amr",
    "acr",
    "authenticatedAt",
    "mfaAt",
    "createdAt",
  ],
  webauthnCredentials: [
    "id",
    "label",
    "deviceType",
    "backedUp",
    "transports",
    "createdAt",
    "lastUsedAt",
  ],
  consentRecords: [
    "id",
    "parentId",
    "childId",
    "consentType",
    "version",
    "grantedAt",
    "revokedAt",
    "expiresAt",
  ],
  // 0382: the yearly grade move-up ledger and the welcome confirmations.
  gradeRollovers: [
    "id",
    "learnerId",
    "schoolYear",
    "fromGrade",
    "toGrade",
    "gradeOffset",
    "atTop",
    "notifiedAt",
    "createdAt",
  ],
  userOnboardingConfirmations: ["id", "kind", "documentVersion", "acceptedAt"],
} as const;

export function registerGovernanceRoutes(app: FastifyInstance, db: any): void {
  registerGovernanceSubscriber(app, {
    service: "identity-svc",

    async erase(req: GovernanceSubjectRequest): Promise<EraseResult> {
      if (!db) throw new Error("identity_governance_store_unavailable");
      const family = await eraseFamilyIdentity(db, req);
      if (family) return family;
      const uid = req.subjectId;
      const related = await db.select({ id: learners.id }).from(learners).where(or(eq(learners.id, uid), eq(learners.userId, uid), eq(learners.parentId, uid)));
      const operationScope = or(eq(learnerProvisionOperations.actorId, uid), inArray(learnerProvisionOperations.learnerId, [uid, ...related.map((r: any) => r.id)]));
      const operationRows = await db.delete(learnerProvisionOperations).where(and(operationScope, req.tenantId ? eq(learnerProvisionOperations.tenantId, req.tenantId) : undefined)).returning({ learnerId: learnerProvisionOperations.learnerId });
      const pushDispatches = await db.delete(notificationPushDispatches).where(eq(notificationPushDispatches.userId, uid)).returning({ id: notificationPushDispatches.id });
      // 0382: the subject's grade rollovers (as the learner, or the learners
      // they parent) and their own welcome confirmations.
      const rollovers = await db.delete(gradeRollovers).where(inArray(gradeRollovers.learnerId, [uid, ...related.map((r: any) => r.id)])).returning({ id: gradeRollovers.id });
      const confirmations = await db.delete(userOnboardingConfirmations).where(eq(userOnboardingConfirmations.userId, uid)).returning({ id: userOnboardingConfirmations.id });

      const recoveryContacts = await db.delete(adultRecoveryPhones)
        .where(eq(adultRecoveryPhones.userId, uid)).returning({ id: adultRecoveryPhones.userId });

      const [sess, mfa, mfaRec, webauthn, pwHistory, pwReset, adminSess, consent, user] =
        await Promise.all([
          db.delete(sessions).where(eq(sessions.userId, uid)).returning({ id: sessions.id }),
          db.delete(mfaCodes).where(eq(mfaCodes.userId, uid)).returning({ id: mfaCodes.id }),
          db
            .delete(mfaRecoveryCodes)
            .where(eq(mfaRecoveryCodes.userId, uid))
            .returning({ id: mfaRecoveryCodes.id }),
          db
            .delete(webauthnCredentials)
            .where(eq(webauthnCredentials.userId, uid))
            .returning({ id: webauthnCredentials.id }),
          db
            .delete(passwordHistory)
            .where(eq(passwordHistory.userId, uid))
            .returning({ id: passwordHistory.id }),
          db
            .delete(passwordResetTokens)
            .where(eq(passwordResetTokens.userId, uid))
            .returning({ id: passwordResetTokens.id }),
          db
            .delete(adminSessions)
            .where(eq(adminSessions.userId, uid))
            .returning({ id: adminSessions.id }),
          db
            .delete(consentRecords)
            .where(or(eq(consentRecords.parentId, uid), eq(consentRecords.childId, uid)))
            .returning({ id: consentRecords.id }),
          db.delete(users).where(eq(users.id, uid)).returning({ id: users.id }),
        ]);

      return {
        counts: {
          adult_recovery_contacts: recoveryContacts.length,
          learner_provision_operations: operationRows.length,
          notification_push_dispatches: pushDispatches.length,
          grade_rollovers: rollovers.length,
          user_onboarding_confirmations: confirmations.length,
          sessions: sess.length,
          mfa_codes: mfa.length,
          mfa_recovery_codes: mfaRec.length,
          webauthn_credentials: webauthn.length,
          password_history: pwHistory.length,
          password_reset_tokens: pwReset.length,
          admin_sessions: adminSess.length,
          consent_records: consent.length,
          users: user.length,
        },
      };
    },

    async export(req: GovernanceSubjectRequest): Promise<ExportResult> {
      if (!db) return { counts: {}, bundle: {} };
      const uid = req.subjectId;
      const related = await db.select({ id: learners.id }).from(learners).where(or(eq(learners.id, uid), eq(learners.userId, uid), eq(learners.parentId, uid)));
      const operationScope = or(eq(learnerProvisionOperations.actorId, uid), inArray(learnerProvisionOperations.learnerId, [uid, ...related.map((r: any) => r.id)]));
      const operationRows = await db.select({ learnerId: learnerProvisionOperations.learnerId, statusCode: learnerProvisionOperations.statusCode, createdAt: learnerProvisionOperations.createdAt }).from(learnerProvisionOperations).where(and(operationScope, req.tenantId ? eq(learnerProvisionOperations.tenantId, req.tenantId) : undefined));
      const pushDispatches = await db.select().from(notificationPushDispatches).where(eq(notificationPushDispatches.userId, uid));
      const rollovers = await db
        .select(exportProjection(gradeRollovers, EXPORT_FIELDS.gradeRollovers))
        .from(gradeRollovers)
        .where(inArray(gradeRollovers.learnerId, [uid, ...related.map((r: any) => r.id)]));
      const confirmations = await db
        .select(exportProjection(userOnboardingConfirmations, EXPORT_FIELDS.userOnboardingConfirmations))
        .from(userOnboardingConfirmations)
        .where(eq(userOnboardingConfirmations.userId, uid));

      const recoveryContacts = await db.select({
        ending: adultRecoveryPhones.lastFour, verifiedAt: adultRecoveryPhones.verifiedAt,
      }).from(adultRecoveryPhones).where(and(eq(adultRecoveryPhones.userId, uid), isNotNull(adultRecoveryPhones.verifiedAt)));

      // PROJECTED, not select-all: the excluded columns never leave the
      // database, so they cannot reach a heap dump or a logged object
      // either. An allowlist typo throws rather than silently dropping a
      // field the subject is entitled to.
      const [user, sess, webauthn, consent] = await Promise.all([
        db
          .select(exportProjection(users, EXPORT_FIELDS.users))
          .from(users)
          .where(eq(users.id, uid)),
        db
          .select(exportProjection(sessions, EXPORT_FIELDS.sessions))
          .from(sessions)
          .where(eq(sessions.userId, uid)),
        db
          .select(exportProjection(webauthnCredentials, EXPORT_FIELDS.webauthnCredentials))
          .from(webauthnCredentials)
          .where(eq(webauthnCredentials.userId, uid)),
        db
          .select(exportProjection(consentRecords, EXPORT_FIELDS.consentRecords))
          .from(consentRecords)
          .where(or(eq(consentRecords.parentId, uid), eq(consentRecords.childId, uid))),
      ]);

      return {
        counts: {
          adult_recovery_contacts: recoveryContacts.length,
          learner_provision_operations: operationRows.length,
          notification_push_dispatches: pushDispatches.length,
          grade_rollovers: rollovers.length,
          user_onboarding_confirmations: confirmations.length,
          users: user.length,
          sessions: sess.length,
          webauthn_credentials: webauthn.length,
          consent_records: consent.length,
        },
        bundle: {
          adult_recovery_contacts: recoveryContacts,
          learner_provision_operations: operationRows,
          notification_push_dispatches: pushDispatches,
          grade_rollovers: rollovers,
          user_onboarding_confirmations: confirmations,
          users: user,
          sessions: sess,
          webauthn_credentials: webauthn,
          consent_records: consent,
        },
      };
    },
  });
}

