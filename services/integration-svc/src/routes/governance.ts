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
  familySettings,
  integrationOauthTransactions,
  lmsUserLinks,
} from "@aivo/db";
import { eq, or } from "drizzle-orm";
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
 * binding, matched by `aivoUserId` or `aivoLearnerId`) and non-secret metadata
 * fields from `integrationOauthTransactions` (`initiatedBy`), while excluding
 * `pkceVerifierEncrypted`, `stateHash`, `sessionBindingHash`, and leaving
 * tenant-owned `integration_connections` / classes intact.
 */
const EXPORT_FIELDS = {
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
} as const;

export function registerGovernanceRoutes(app: FastifyInstance, db: Database | undefined): void {
  registerGovernanceSubscriber(app, {
    service: "integration-svc",

    async erase(req: GovernanceSubjectRequest): Promise<EraseResult> {
      if (!db) return { counts: {} };
      const uid = req.subjectId;

      // subjectId is a userId for familySettings/lms_user_links/oauth_tx;
      // for AAC tables (and lms_user_links.aivo_learner_id) it may be a learnerId.
      const [famSettings, aacSync, aacVocab, lmsLinks, oauthTx] = await Promise.all([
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
      ]);

      return {
        counts: {
          family_settings: famSettings.length,
          aac_sync_state: aacSync.length,
          aac_vocabulary: aacVocab.length,
          lms_user_links: lmsLinks.length,
          integration_oauth_transactions: oauthTx.length,
        },
      };
    },

    async export(req: GovernanceSubjectRequest): Promise<ExportResult> {
      if (!db) return { counts: {}, bundle: {} };
      const uid = req.subjectId;

      const [famSettings, aacSync, aacVocab, lmsLinks, oauthTx] = await Promise.all([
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
      ]);

      return {
        counts: {
          family_settings: famSettings.length,
          aac_sync_state: aacSync.length,
          aac_vocabulary: aacVocab.length,
          lms_user_links: lmsLinks.length,
          integration_oauth_transactions: oauthTx.length,
        },
        bundle: {
          family_settings: famSettings,
          aac_sync_state: aacSync,
          aac_vocabulary: aacVocab,
          lms_user_links: lmsLinks,
          integration_oauth_transactions: oauthTx,
        },
      };
    },
  });
}
